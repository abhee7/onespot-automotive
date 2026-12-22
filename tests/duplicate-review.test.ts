import { describe, expect, it } from "vitest";
import { findDuplicateCandidateFitmentIds, findOpenDuplicatePairs } from "@/services/admin/powertronic-gate";
import { DUPLICATE_REVIEW_FIELD, duplicateReviewValue } from "@/validations/fuelx";

type Review = { fitmentId: string; field: string; newValue: string; createdAt: Date };
const fit = (id: string) => ({ id, manufacturerId: "honda", modelName: "CB 350", variant: null, years: [2025], yearLabel: "2025" });
const review = (from: string, to: string, kept: boolean, day: number): Review => ({ fitmentId: from, field: DUPLICATE_REVIEW_FIELD, newValue: duplicateReviewValue(to, kept), createdAt: new Date(2026, 0, day) });
const fakeDb = (ids: string[], reviews: Review[]) =>
  ({
    performanceFitment: { findMany: async () => ids.map(fit) },
    performanceFitmentChange: {
      findMany: async ({ where }: { where: { field: string; fitmentId: { in: string[] } } }) => reviews.filter((r) => r.field === where.field && where.fitmentId.in.includes(r.fitmentId)),
    },
  }) as never;

describe("duplicate review", () => {
  it("an unreviewed pair blocks both records", async () => {
    expect(await findDuplicateCandidateFitmentIds(fakeDb(["a", "b"], []), "p")).toEqual(new Set(["a", "b"]));
  });
  it("a pair that was reviewed and kept no longer blocks", async () => {
    expect(await findDuplicateCandidateFitmentIds(fakeDb(["a", "b"], [review("a", "b", true, 1)]), "p")).toEqual(new Set());
  });
  it("a reopened pair blocks again", async () => {
    expect((await findDuplicateCandidateFitmentIds(fakeDb(["a", "b"], [review("a", "b", true, 1), review("b", "a", false, 2)]), "p")).size).toBe(2);
  });
  it("keeping one pair does not clear a third record", async () => {
    const pairs = await findOpenDuplicatePairs(fakeDb(["a", "b", "c"], [review("a", "b", true, 1)]), "p");
    expect(pairs.map((p) => [...p.ids].sort().join())).toEqual(expect.arrayContaining(["a,c", "b,c"]));
    expect(pairs).toHaveLength(2);
  });
});