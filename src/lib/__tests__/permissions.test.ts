import { describe, expect, it } from "vitest";
import { Role } from "@prisma/client";
import { ALL_PERMISSIONS, can, permissionsFor } from "@/lib/permissions";

describe("role permission matrix", () => {
  it("gives admins every permission", () => {
    for (const permission of ALL_PERMISSIONS) {
      expect(can(Role.ADMIN, permission)).toBe(true);
    }
  });

  it("lets operators manage invoices and records but not admin areas", () => {
    expect(can(Role.OPERATOR, "invoice:manage")).toBe(true);
    expect(can(Role.OPERATOR, "record:create")).toBe(true);
    expect(can(Role.OPERATOR, "record:details")).toBe(true);
    expect(can(Role.OPERATOR, "record:workflow")).toBe(true);

    expect(can(Role.OPERATOR, "users:manage")).toBe(false);
    expect(can(Role.OPERATOR, "settings:manage")).toBe(false);
    expect(can(Role.OPERATOR, "audit:view")).toBe(false);
    expect(can(Role.OPERATOR, "pricing:manage")).toBe(false);
    expect(can(Role.OPERATOR, "stock:manage")).toBe(false);
    expect(can(Role.OPERATOR, "finance:manage")).toBe(false);
    expect(can(Role.OPERATOR, "timeline:write")).toBe(false);
    expect(can(Role.OPERATOR, "record:delete")).toBe(false);
    expect(can(Role.OPERATOR, "record:bulk-status")).toBe(false);
  });

  it("gives mechanics only workshop workflow and timeline access", () => {
    expect([...permissionsFor(Role.MECHANIC)].sort()).toEqual(["record:workflow", "timeline:write"]);
    expect(can(Role.MECHANIC, "invoice:manage")).toBe(false);
    expect(can(Role.MECHANIC, "record:details")).toBe(false);
    expect(can(Role.MECHANIC, "record:create")).toBe(false);
    expect(can(Role.MECHANIC, "users:manage")).toBe(false);
    expect(can(Role.MECHANIC, "stock:manage")).toBe(false);
  });
});
