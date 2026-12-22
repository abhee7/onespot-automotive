import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const store = vi.hoisted(() => ({ configured: true, downloads: [] as string[], uploads: [] as string[] }));
vi.mock("@/services/admin/storage", () => ({
  cloudinaryConfigured: () => store.configured,
  downloadRemoteImage: async (url: string) => {
    store.downloads.push(url);
    if (url.includes("broken")) throw new Error("Image download failed: HTTP 404");
    return { buf: Buffer.from("x"), mime: "image/jpeg", contentHash: url.includes("copy") ? "same-file" : `hash:${url}` };
  },
  storeRemoteImage: async (_b: Buffer, _m: string, folder: string) => {
    store.uploads.push(folder);
    return { url: `https://res.cloudinary.com/demo/${store.uploads.length}.jpg`, publicId: `onespot/${folder}/${store.uploads.length}`, provider: "cloudinary", width: 10, height: 10, bytes: 1, format: "jpg", contentHash: "same-file" };
  },
}));

import { uploadAuthorizedImages } from "@/services/admin/catalogue/images";

type Row = { id: string; productId: string; sourceUrl: string; permission: string; publicId: string | null; contentHash?: string | null; url: string; authorised: boolean; line?: string };

/** Just enough of Prisma for this service. */
function fakeDb(rows: Row[]) {
  const pick = (w: Record<string, unknown>) => rows.filter((r) => (!w.permission || r.permission === w.permission) && (!w.sourceUrl || r.sourceUrl === w.sourceUrl) && (!w.contentHash || r.contentHash === w.contentHash) && (!w.publicId || r.publicId !== null));
  return {
    productImage: {
      findMany: async ({ where }: { where: { permission: string } }) =>
        pick({ permission: where.permission }).map((r) => ({
          ...r,
          product: { id: r.productId, slug: r.productId, powertronicListing: r.line ? { productLine: r.line } : null, sourceRecord: { id: `s-${r.id}`, source: { imagesAuthorized: r.authorised } } },
        })),
      count: async () => rows.filter((r) => r.permission === "AWAITING_PERMISSION").length,
      findFirst: async ({ where }: { where: Record<string, unknown> }) => pick(where)[0] ?? null,
      updateMany: async ({ where, data }: { where: { id: { in: string[] }; permission: string }; data: Partial<Row> }) => {
        for (const r of rows) if (where.id.in.includes(r.id) && r.permission === where.permission) Object.assign(r, data);
      },
    },
    importBatch: { create: async () => ({ id: "b" }), update: async () => ({}) },
    importLog: { create: async () => ({}), createMany: async () => ({}) },
  } as never;
}
const row = (id: string, o: Partial<Row> = {}): Row => ({ id, productId: `p-${id}`, sourceUrl: "https://powertronicecu.com/a.jpg", permission: "AUTHORIZED", publicId: null, url: "src", authorised: true, line: "FUELX_LITE", ...o });

beforeEach(() => {
  store.configured = true;
  store.downloads = [];
  store.uploads = [];
});

describe("uploadAuthorizedImages", () => {
  it("uploads a photo shared by many listings once, into the product line's folder", async () => {
    const rows = [row("1"), row("2"), row("3")];
    const r = await uploadAuthorizedImages(fakeDb(rows), "all");
    expect(r).toMatchObject({ ok: true, uploaded: 3, reused: 2, failed: 0 });
    expect(store.uploads).toEqual(["fuelx/lite"]);
    expect(new Set(rows.map((x) => x.publicId)).size).toBe(1);
    expect(rows.every((x) => x.permission === "UPLOADED")).toBe(true);
  });
  it("never uploads photos that wait for permission", async () => {
    const rows = [row("1", { permission: "AWAITING_PERMISSION" })];
    expect(await uploadAuthorizedImages(fakeDb(rows), "all")).toMatchObject({ ok: true, uploaded: 0, pendingPermission: 1 });
    expect(store.downloads).toEqual([]);
    expect(rows[0].permission).toBe("AWAITING_PERMISSION");
  });
  it("refuses an authorised row whose source is no longer authorised", async () => {
    expect(await uploadAuthorizedImages(fakeDb([row("1", { authorised: false })]), ["p-1"])).toMatchObject({ uploaded: 0, failed: 1 });
    expect(store.downloads).toEqual([]);
  });
  it("reuses an existing copy of the same address without downloading", async () => {
    const rows = [row("old", { permission: "UPLOADED", publicId: "onespot/x", contentHash: "h" }), row("new")];
    expect(await uploadAuthorizedImages(fakeDb(rows), "all")).toMatchObject({ uploaded: 1, reused: 1 });
    expect(store.downloads).toEqual([]);
    expect(rows[1].publicId).toBe("onespot/x");
  });
  it("reuses an existing copy with the same content under another address", async () => {
    const rows = [row("old", { permission: "UPLOADED", publicId: "onespot/x", contentHash: "same-file", sourceUrl: "https://powertronicecu.com/z.jpg" }), row("new", { sourceUrl: "https://powertronicecu.com/copy.jpg" })];
    expect(await uploadAuthorizedImages(fakeDb(rows), "all")).toMatchObject({ uploaded: 1, reused: 1 });
    expect(store.uploads).toEqual([]);
  });
  it("reports a failed photo and carries on", async () => {
    const r = await uploadAuthorizedImages(fakeDb([row("1", { sourceUrl: "https://powertronicecu.com/broken.jpg" }), row("2")]), "all");
    expect(r).toMatchObject({ uploaded: 1, failed: 1, errors: [{ imageId: "1" }] });
  });
  it("says so when Cloudinary is not configured", async () => {
    store.configured = false;
    expect(await uploadAuthorizedImages(fakeDb([row("1")]), "all")).toMatchObject({ ok: false });
  });
});