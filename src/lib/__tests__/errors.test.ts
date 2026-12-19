import { describe, expect, it } from "vitest";
import {
  AppError,
  getErrorCode,
  getErrorMessage,
  getErrorStatusCode,
  mapPrismaError,
  validationMessage,
} from "@/lib/errors";

describe("error taxonomy", () => {
  it("passes AppError messages and codes through", () => {
    const err = new AppError("Insufficient stock.", 409);
    expect(getErrorMessage(err)).toBe("Insufficient stock.");
    expect(getErrorCode(err)).toBe("CONFLICT");
    expect(getErrorStatusCode(err)).toBe(409);
  });

  it("maps duplicate-key Prisma errors to a safe 409 without leaking raw text", () => {
    const fake = Object.assign(new Error("Unique constraint failed on the fields: (`plate`)"), {
      code: "P2002",
    });
    const mapped = mapPrismaError(fake);
    expect(mapped?.statusCode).toBe(409);
    expect(getErrorMessage(fake)).not.toContain("Unique constraint");
    expect(getErrorMessage(fake)).toContain("already exists");
  });

  it("maps not-found Prisma errors to 404", () => {
    const fake = Object.assign(new Error("Record to update not found."), { code: "P2025" });
    expect(getErrorStatusCode(fake)).toBe(404);
    expect(getErrorCode(fake)).toBe("NOT_FOUND");
  });

  it("hides unknown error details behind a generic message", () => {
    const err = new Error("ECONNREFUSED 10.0.0.5:5432 password authentication failed");
    expect(getErrorMessage(err)).toBe("Something went wrong. Please try again.");
    expect(getErrorMessage(err)).not.toContain("ECONNREFUSED");
    expect(getErrorStatusCode(err)).toBe(500);
  });

  it("joins all validation issues", () => {
    const msg = validationMessage({
      issues: [{ message: "Name is required" }, { message: "Price cannot be negative" }],
    });
    expect(msg).toBe("Name is required; Price cannot be negative");
  });
});
