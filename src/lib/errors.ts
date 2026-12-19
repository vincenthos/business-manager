/**
 * Domain error taxonomy.
 *
 * - AppError is the only error type services should throw deliberately.
 * - Prisma errors are mapped to safe AppErrors (never leak raw DB messages).
 * - Unknown errors become a generic message; the original is logged server-side.
 * Actions use getErrorMessage / getErrorCode / getErrorStatusCode so clients
 * always receive a stable { error, code, statusCode } triple.
 */

export type ErrorCode =
  | "VALIDATION"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "INTERNAL";

export class AppError extends Error {
  readonly code: ErrorCode;

  constructor(
    message: string,
    public readonly statusCode: number = 400,
    code?: ErrorCode
  ) {
    super(message);
    this.name = "AppError";
    this.code = code ?? codeForStatus(statusCode);
  }
}

export function codeForStatus(statusCode: number): ErrorCode {
  switch (statusCode) {
    case 400:
      return "VALIDATION";
    case 401:
      return "UNAUTHORIZED";
    case 403:
      return "FORBIDDEN";
    case 404:
      return "NOT_FOUND";
    case 409:
      return "CONFLICT";
    case 429:
      return "RATE_LIMITED";
    default:
      return "INTERNAL";
  }
}

/** Structural check for Prisma known-request errors (avoids importing the Prisma runtime here). */
function prismaErrorCode(err: unknown): string | null {
  if (err instanceof Error && "code" in err && typeof (err as { code?: unknown }).code === "string") {
    return (err as { code: string }).code;
  }
  return null;
}

/** Map a Prisma error code to a safe, shop-friendly AppError. Returns null if not a known code. */
export function mapPrismaError(err: unknown): AppError | null {
  const code = prismaErrorCode(err);
  switch (code) {
    case "P2002":
      return new AppError("That record already exists. Use a different value and try again.", 409);
    case "P2025":
      return new AppError("The requested record was not found.", 404);
    case "P2003":
      return new AppError("This record is linked to other data and cannot be changed that way.", 409);
    case "P2014":
      return new AppError("This operation conflicts with related records.", 409);
    case "P2024":
    case "P1001":
    case "P1002":
    case "P1017":
      return new AppError("Database temporarily unavailable. Please try again.", 503);
    default:
      return null;
  }
}

/** Normalize any thrown value into an AppError (AppError passes through, Prisma mapped, else generic). */
export function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  const mapped = mapPrismaError(err);
  if (mapped) return mapped;
  console.error("Unhandled error:", err);
  return new AppError("Something went wrong. Please try again.", 500);
}

export function getErrorMessage(err: unknown): string {
  return toAppError(err).message;
}

export function getErrorCode(err: unknown): ErrorCode {
  return toAppError(err).code;
}

export function getErrorStatusCode(err: unknown): number {
  return toAppError(err).statusCode;
}

/** Join all Zod issues into one readable validation message. */
export function validationMessage(error: { issues: Array<{ message: string }> }): string {
  const messages = error.issues.map((i) => i.message).filter(Boolean);
  return messages.length > 0 ? messages.join("; ") : "Invalid input.";
}

export function validationActionError(error: { issues: Array<{ message: string }> }): {
  ok: false;
  error: string;
  code: ErrorCode;
  statusCode: number;
} {
  return { ok: false, error: validationMessage(error), code: "VALIDATION", statusCode: 400 };
}
