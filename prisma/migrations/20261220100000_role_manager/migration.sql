-- New MANAGER role: everything except the admin panel (user/settings/audit).
ALTER TYPE "Role" ADD VALUE 'MANAGER';
