// Order problem reports: the 48-hour rule never rejects, the order lookup reveals nothing, the passes are bound to their
// purpose, the admin permissions, and the policy text keeps consumer rights.
import { describe, expect, it, vi } from "vitest";
import { DAMAGE_REPORT_HOURS, CONSUMER_RIGHTS_STATEMENT, NO_RETURNS_PATH, noReturnsPolicy } from "@/content/policies";
import { can } from "@/lib/auth/permissions";
import {
  DECIDABLE_STATUSES,
  MANUAL_STATUSES,
  MAX_OPEN_PER_ORDER,
  STATUS_TRANSITIONS,
  complaintReference,
  deliveredAtChange,
  hoursAfterDelivery,
  normaliseOrderNumber,
  timingFlags,
} from "@/lib/complaints/rules";
import { ORDER_PASS_MAX_SECONDS, readOrderPass, readUploadPass, signOrderPass, signUploadPass } from "@/lib/complaints/token";
import { ComplaintError, createComplaint, findOrderForSupport, toSupportView, type SupportOrder } from "@/services/complaints/customer";
import { complaintDecisionSchema, complaintSchema, complaintStatusSchema, orderLookupSchema } from "@/validations/complaints";

const H = 60 * 60 * 1000;
const NOW = new Date("2026-12-20T10:00:00Z");

describe("48-hour reporting window", () => {
  it("counts whole hours from delivery", () => {
    expect(hoursAfterDelivery(new Date(NOW.getTime() - 5.9 * H), NOW)).toBe(5);
    expect(hoursAfterDelivery(null, NOW)).toBeNull();
  });

  it("flags a late report for a person to review, never rejects it", () => {
    const late = timingFlags({ deliveredAt: new Date(NOW.getTime() - (DAMAGE_REPORT_HOURS + 1) * H), status: "DELIVERED" }, NOW);
    expect(late).toEqual({ reportedLate: true, needsManualReview: true });
    const onTime = timingFlags({ deliveredAt: new Date(NOW.getTime() - 3 * H), status: "DELIVERED" }, NOW);
    expect(onTime).toEqual({ reportedLate: false, needsManualReview: false });
  });

  it("sends reports on orders without a recorded delivery to manual review", () => {
    expect(timingFlags({ deliveredAt: null, status: "SHIPPED" }, NOW)).toEqual({ reportedLate: false, needsManualReview: true });
    expect(timingFlags({ deliveredAt: null, status: "PENDING" }, NOW).needsManualReview).toBe(true);
  });
});

describe("recorded delivery time", () => {
  const at = new Date("2026-12-01T00:00:00Z");
  it("is set on the first delivery and kept after that", () => {
    expect(deliveredAtChange({ status: "SHIPPED", deliveredAt: null }, "DELIVERED", NOW)).toEqual({ deliveredAt: NOW });
    expect(deliveredAtChange({ status: "SHIPPED", deliveredAt: at }, "DELIVERED", NOW)).toEqual({});
  });
  it("is cleared when a mistaken Delivered is undone, and untouched otherwise", () => {
    expect(deliveredAtChange({ status: "DELIVERED", deliveredAt: at }, "SHIPPED", NOW)).toEqual({ deliveredAt: null });
    expect(deliveredAtChange({ status: "DELIVERED", deliveredAt: at }, "RETURNED", NOW)).toEqual({});
    expect(deliveredAtChange({ status: "PENDING", deliveredAt: null }, "CONFIRMED", NOW)).toEqual({});
  });
  it("counts exactly 48 hours as on time and 49 as late", () => {
    const d = (h: number) => ({ deliveredAt: new Date(NOW.getTime() - h * H), status: "DELIVERED" });
    expect(timingFlags(d(48), NOW).reportedLate).toBe(false);
    expect(timingFlags(d(49), NOW).reportedLate).toBe(true);
  });
});

describe("references and order numbers", () => {
  it("makes readable references without 0/O or 1/I", () => {
    for (let i = 0; i < 200; i++) expect(complaintReference(NOW)).toMatch(/^OSC-2026-[2-9A-HJ-NP-Z]{6}$/);
  });
  it("accepts order numbers as customers type them", () => {
    expect(normaliseOrderNumber("  osa-2026-000123 ")).toBe("OSA-2026-000123");
  });
});

describe("status rules", () => {
  it("never reaches Approved or Rejected by a plain status change", () => {
    expect(MANUAL_STATUSES).not.toContain("APPROVED");
    expect(MANUAL_STATUSES).not.toContain("REJECTED");
    for (const to of Object.values(STATUS_TRANSITIONS)) {
      expect(to).not.toContain("APPROVED");
      expect(to).not.toContain("REJECTED");
    }
    expect(complaintStatusSchema.safeParse({ complaintId: "c1", status: "APPROVED", expected: "SUBMITTED" }).success).toBe(false);
  });

  it("decides only open reports, and needs a reason and a resolution to approve", () => {
    expect(DECIDABLE_STATUSES).toEqual(["SUBMITTED", "UNDER_REVIEW", "AWAITING_CUSTOMER"]);
    const base = { complaintId: "c1", expected: "UNDER_REVIEW" };
    expect(complaintDecisionSchema.safeParse({ ...base, decision: "APPROVE", reason: "Photos show a cracked housing" }).success).toBe(false);
    expect(complaintDecisionSchema.safeParse({ ...base, decision: "APPROVE", resolution: "REPLACEMENT", reason: "short" }).success).toBe(false);
    expect(complaintDecisionSchema.safeParse({ ...base, decision: "APPROVE", resolution: "REPLACEMENT", reason: "Photos show a cracked housing" }).success).toBe(true);
    expect(complaintDecisionSchema.safeParse({ ...base, decision: "REJECT", reason: "Damage from incorrect wiring" }).success).toBe(true);
  });
});

describe("admin permissions", () => {
  it("lets support and order staff handle reports, and only admins decide", () => {
    for (const r of ["SUPPORT", "ORDER_MANAGER", "STAFF"] as const) {
      expect(can(r, "complaints.view"), r).toBe(true);
      expect(can(r, "complaints.manage"), r).toBe(true);
      expect(can(r, "complaints.decide"), r).toBe(false);
    }
    for (const r of ["ADMIN", "SUPER_ADMIN"] as const) expect(can(r, "complaints.decide"), r).toBe(true);
    for (const r of ["CONTENT_EDITOR", "INVENTORY_MANAGER", "CUSTOMER"] as const) expect(can(r, "complaints.view"), r).toBe(false);
  });
});

describe("customer form validation", () => {
  const ok = { type: "DAMAGED", description: "The ECU housing arrived cracked in two places.", contactName: "Ravi", contactPhone: "98765 43210" };
  it("accepts a normal report with no video and no email", () => {
    expect(complaintSchema.safeParse(ok).success).toBe(true);
  });
  it("refuses unknown types, short descriptions and bad phone numbers", () => {
    expect(complaintSchema.safeParse({ ...ok, type: "CHANGED_MIND" }).success).toBe(false);
    expect(complaintSchema.safeParse({ ...ok, description: "broken" }).success).toBe(false);
    expect(complaintSchema.safeParse({ ...ok, contactPhone: "12345" }).success).toBe(false);
  });
  it("requires an order number and contact", () => {
    expect(orderLookupSchema.safeParse({ orderNumber: "", contact: "" }).success).toBe(false);
  });
});

const order = (over: Partial<SupportOrder> = {}): SupportOrder =>
  ({
    id: "o1",
    orderNumber: "OSA-2026-000123",
    shipEmail: "ravi@example.com",
    shipPhone: "+91 98765 43210",
    status: "DELIVERED",
    deliveredAt: new Date(NOW.getTime() - 10 * H),
    createdAt: new Date(NOW.getTime() - 72 * H),
    isDemo: false,
    shipLine1: "Secret street",
    notes: "private",
    items: [{ id: "i1", productName: "FuelX Pro+", productSku: "RD-1", variantTitle: null, quantity: 1, imageUrl: null }],
    complaints: [],
    ...over,
  }) as unknown as SupportOrder;

describe("order lookup", () => {
  const db = (o: SupportOrder | null) => ({ order: { findUnique: vi.fn().mockResolvedValue(o) } }) as never;

  it("finds the order by number plus the checkout email or phone", async () => {
    expect(await findOrderForSupport(db(order()), "osa-2026-000123", "RAVI@example.com")).not.toBeNull();
    expect(await findOrderForSupport(db(order()), "OSA-2026-000123", "9876543210")).not.toBeNull();
  });

  it("answers null for a wrong contact, exactly as for a missing order", async () => {
    expect(await findOrderForSupport(db(order()), "OSA-2026-000123", "other@example.com")).toBeNull();
    expect(await findOrderForSupport(db(order()), "OSA-2026-000123", "9999999999")).toBeNull();
    expect(await findOrderForSupport(db(order()), "OSA-2026-000123", "43210")).toBeNull();
    expect(await findOrderForSupport(db(null), "OSA-2026-000999", "ravi@example.com")).toBeNull();
  });

  it("shows the customer no address, notes or contact details", () => {
    const view = JSON.stringify(toSupportView(order(), NOW));
    for (const secret of ["Secret street", "private", "ravi@example.com", "98765"]) expect(view).not.toContain(secret);
    expect(toSupportView(order(), NOW).hoursSinceDelivery).toBe(10);
  });

  it("shows a resolution only once a report is decided, never on a reopened one", () => {
    const c = (status: string) => ({ id: "c1", reference: "R1", type: "DAMAGED", status, resolution: "REFUND", createdAt: NOW, _count: { evidence: 0 } });
    expect(toSupportView(order({ complaints: [c("UNDER_REVIEW")] } as never), NOW).complaints[0].resolution).toBeNull();
    expect(toSupportView(order({ complaints: [c("APPROVED")] } as never), NOW).complaints[0].resolution).toBe("Refund");
  });

  it("stops new reports on cancelled orders or when too many are open", () => {
    expect(toSupportView(order({ status: "CANCELLED" }), NOW).canReport).toBe(false);
    const open = Array.from({ length: MAX_OPEN_PER_ORDER }, (_, i) => ({ id: `c${i}`, reference: `R${i}`, type: "DAMAGED", status: "SUBMITTED", resolution: null, createdAt: NOW, _count: { evidence: 0 } }));
    expect(toSupportView(order({ complaints: open } as never), NOW).canReport).toBe(false);
  });
});

describe("creating a report", () => {
  const input = complaintSchema.parse({ type: "DAMAGED", itemIds: ["i1"], description: "The ECU housing arrived cracked in two places.", contactName: "Ravi", contactPhone: "9876543210" });
  function fakeDb(openCount = 0) {
    const create = vi.fn().mockImplementation(({ data }) => Promise.resolve({ id: "c-new", reference: data.reference }));
    const tx = { $queryRaw: vi.fn().mockResolvedValue([]), complaint: { count: vi.fn().mockResolvedValue(openCount), findUnique: vi.fn().mockResolvedValue(null), create } };
    return { db: { $transaction: (fn: (t: typeof tx) => unknown) => fn(tx) } as never, create, tx };
  }

  it("saves a late report flagged for review instead of refusing it, and decides nothing", async () => {
    const { db, create } = fakeDb();
    const r = await createComplaint(db, order({ deliveredAt: new Date(NOW.getTime() - 100 * H) }), input, NOW);
    expect(r).toMatchObject({ reportedLate: true, needsManualReview: true });
    const data = create.mock.calls[0][0].data;
    expect(data.status).toBeUndefined(); // database default: SUBMITTED
    expect(data.resolution).toBeUndefined();
    expect(data.items).toEqual([{ orderItemId: "i1", productName: "FuelX Pro+", productSku: "RD-1", quantity: 1 }]);
  });

  it("locks the order row and refuses a fourth open report", async () => {
    const { db, tx } = fakeDb(MAX_OPEN_PER_ORDER);
    await expect(createComplaint(db, order(), input, NOW)).rejects.toBeInstanceOf(ComplaintError);
    expect(tx.$queryRaw).toHaveBeenCalled();
  });

  it("accepts the same item ticked twice as one item", async () => {
    const { db, create } = fakeDb();
    await createComplaint(db, order(), { ...input, itemIds: ["i1", "i1"] }, NOW);
    expect(create.mock.calls[0][0].data.items).toHaveLength(1);
  });

  it("refuses items from another order", async () => {
    const { db } = fakeDb();
    await expect(createComplaint(db, order(), { ...input, itemIds: ["someone-elses"] }, NOW)).rejects.toThrow(/items from this order/);
  });
});

describe("support passes", () => {
  it("binds each pass to its purpose", async () => {
    const op = await signOrderPass("o1");
    const up = await signUploadPass("o1", "c1");
    expect(await readOrderPass(op)).toMatchObject({ kind: "order", orderId: "o1" });
    expect(await readUploadPass(up)).toEqual({ kind: "upload", orderId: "o1", complaintId: "c1" });
    expect(await readUploadPass(op)).toBeNull();
    expect(await readOrderPass(up)).toBeNull();
  });

  it("keeps the lookup time when renewed and stops renewing two hours after the lookup", async () => {
    const now = Math.floor(Date.now() / 1000);
    expect((await readOrderPass(await signOrderPass("o1", now - 3600)))?.since).toBe(now - 3600);
    expect(await readOrderPass(await signOrderPass("o1", now - ORDER_PASS_MAX_SECONDS - 5))).toBeNull();
  });

  it("refuses tampered, foreign and oversized tokens", async () => {
    const op = await signOrderPass("o1");
    expect(await readOrderPass(op.slice(0, -2) + "xx")).toBeNull();
    expect(await readOrderPass("x".repeat(3000))).toBeNull();
    expect(await readOrderPass(undefined)).toBeNull();
  });
});

describe("No Returns or Exchanges policy text", () => {
  const policy = noReturnsPolicy({ phone: null, whatsappNumber: null, email: null } as never);
  const text = JSON.stringify(policy);

  it("lives at the agreed address and keeps consumer rights", () => {
    expect(policy.href).toBe(NO_RETURNS_PATH);
    expect(policy.statement).toBe(CONSUMER_RIGHTS_STATEMENT);
    expect(CONSUMER_RIGHTS_STATEMENT).toMatch(/limits or excludes any consumer rights/i);
    expect(CONSUMER_RIGHTS_STATEMENT).toMatch(/Consumer Protection Act, 2019/);
  });

  it("does not make video mandatory, close the door on late reports, or promise automatic refunds or warranty periods", () => {
    expect(text).toMatch(/not required/i);
    expect(text).toMatch(/still contact us/i);
    expect(text).not.toMatch(/automatic(ally)? refund/i);
    expect(text).not.toMatch(/\d+[- ](month|year)s? warranty/i);
  });
});
