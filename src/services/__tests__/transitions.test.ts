import { describe, expect, it } from "vitest";
import { InvoiceStatus, Role, ServiceStatus } from "@prisma/client";
import { INVOICE_TRANSITIONS } from "@/services/invoice.service";
import { assertServiceTransition } from "@/services/vehicles.service";
import { assertAdmin, type Actor } from "@/lib/auth";

describe("invoice lifecycle transitions", () => {
  it("allows DRAFT->ISSUED->PAID and VOID from DRAFT/ISSUED", () => {
    expect(INVOICE_TRANSITIONS[InvoiceStatus.DRAFT]).toContain(InvoiceStatus.ISSUED);
    expect(INVOICE_TRANSITIONS[InvoiceStatus.DRAFT]).toContain(InvoiceStatus.VOID);
    expect(INVOICE_TRANSITIONS[InvoiceStatus.ISSUED]).toContain(InvoiceStatus.PAID);
    expect(INVOICE_TRANSITIONS[InvoiceStatus.ISSUED]).toContain(InvoiceStatus.VOID);
  });

  it("makes PAID terminal (no PAID->VOID) and VOID terminal", () => {
    expect(INVOICE_TRANSITIONS[InvoiceStatus.PAID]).toEqual([]);
    expect(INVOICE_TRANSITIONS[InvoiceStatus.VOID]).toEqual([]);
  });
});

describe("service record transitions", () => {
  it("allows the forward workshop flow and reopening Done", () => {
    expect(() => assertServiceTransition(ServiceStatus.OQ, ServiceStatus.IP)).not.toThrow();
    expect(() => assertServiceTransition(ServiceStatus.IP, ServiceStatus.DN)).not.toThrow();
    expect(() => assertServiceTransition(ServiceStatus.DN, ServiceStatus.PU)).not.toThrow();
    expect(() => assertServiceTransition(ServiceStatus.DN, ServiceStatus.IP)).not.toThrow();
  });

  it("rejects backwards jumps and any move out of Picked Up", () => {
    expect(() => assertServiceTransition(ServiceStatus.PU, ServiceStatus.OQ)).toThrow(/Cannot move/);
    expect(() => assertServiceTransition(ServiceStatus.OQ, ServiceStatus.DN)).toThrow(/Cannot move/);
  });

  it("allows same-status saves (no-op edits)", () => {
    expect(() => assertServiceTransition(ServiceStatus.IP, ServiceStatus.IP)).not.toThrow();
  });
});

describe("service-layer authorization", () => {
  const userActor: Actor = { id: "u1", username: "mech", role: Role.USER };
  const adminActor: Actor = { id: "a1", username: "boss", role: Role.ADMIN };

  it("assertAdmin rejects USER actors with 403 semantics", () => {
    expect(() => assertAdmin(userActor)).toThrow(/Admin access required/);
  });

  it("assertAdmin accepts ADMIN actors", () => {
    expect(() => assertAdmin(adminActor)).not.toThrow();
  });
});
