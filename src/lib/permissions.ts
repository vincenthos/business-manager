import type { Role } from "@prisma/client";

/**
 * Central access-control matrix. Every gated action names a permission;
 * roles are mapped to permissions here instead of checking roles directly.
 */
export type Permission =
  | "users:manage"
  | "settings:manage"
  | "audit:view"
  | "pricing:manage"
  | "stock:manage"
  | "stock:create"
  | "finance:manage"
  | "invoice:manage"
  | "record:create"
  | "record:delete"
  | "record:bulk-status"
  | "record:details"
  | "record:workflow"
  | "timeline:write";

export const ALL_PERMISSIONS: readonly Permission[] = [
  "users:manage",
  "settings:manage",
  "audit:view",
  "pricing:manage",
  "stock:manage",
  "stock:create",
  "finance:manage",
  "invoice:manage",
  "record:create",
  "record:delete",
  "record:bulk-status",
  "record:details",
  "record:workflow",
  "timeline:write",
];

const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  ADMIN: ALL_PERMISSIONS,
  // Everything except the admin panel (user/settings/audit management).
  MANAGER: [
    "pricing:manage",
    "stock:manage",
    "stock:create",
    "finance:manage",
    "invoice:manage",
    "record:create",
    "record:delete",
    "record:bulk-status",
    "record:details",
    "record:workflow",
    "timeline:write",
  ],
  OPERATOR: ["record:create", "record:details", "record:workflow", "invoice:manage", "stock:create"],
  MECHANIC: ["record:workflow", "timeline:write"],
};

export function permissionsFor(role: Role): readonly Permission[] {
  return ROLE_PERMISSIONS[role];
}

export function can(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}
