import { describe, expect, it } from "vitest";
import { Role } from "@prisma/client";
import { ALL_PERMISSIONS, can, permissionsFor } from "@/lib/permissions";

describe("role permission matrix", () => {
  it("gives admins every permission", () => {
    for (const permission of ALL_PERMISSIONS) {
      expect(can(Role.ADMIN, permission)).toBe(true);
    }
  });

  it("gives managers everything except the admin panel", () => {
    expect(can(Role.MANAGER, "users:manage")).toBe(false);
    expect(can(Role.MANAGER, "settings:manage")).toBe(false);
    expect(can(Role.MANAGER, "audit:view")).toBe(false);

    expect(can(Role.MANAGER, "invoice:manage")).toBe(true);
    expect(can(Role.MANAGER, "finance:manage")).toBe(true);
    expect(can(Role.MANAGER, "pricing:manage")).toBe(true);
    expect(can(Role.MANAGER, "stock:manage")).toBe(true);
    expect(can(Role.MANAGER, "record:create")).toBe(true);
    expect(can(Role.MANAGER, "record:delete")).toBe(true);
    expect(can(Role.MANAGER, "record:bulk-status")).toBe(true);
    expect(can(Role.MANAGER, "record:details")).toBe(true);
    expect(can(Role.MANAGER, "record:workflow")).toBe(true);
    expect(can(Role.MANAGER, "timeline:write")).toBe(true);
  });

  it("lets operators add stock items without managing or deleting them", () => {
    expect(can(Role.OPERATOR, "stock:create")).toBe(true);
    expect(can(Role.OPERATOR, "stock:manage")).toBe(false);
    expect(can(Role.MECHANIC, "stock:create")).toBe(false);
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
