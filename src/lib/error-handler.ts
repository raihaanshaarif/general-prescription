/**
 * Comprehensive Error Handling System
 * Covers: API errors, validation, business rules, database constraints
 */

export class AppError extends Error {
  constructor(
    public code: string,
    public statusCode: number,
    message: string,
    public details?: Record<string, any>
  ) {
    super(message);
    this.name = "AppError";
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: Record<string, any>) {
    super("VALIDATION_ERROR", 400, message, details);
    this.name = "ValidationError";
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string, id?: string | number) {
    const message = id
      ? `${resource} with ID ${id} not found`
      : `${resource} not found`;
    super("NOT_FOUND", 404, message);
    this.name = "NotFoundError";
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Unauthorized access") {
    super("UNAUTHORIZED", 401, message);
    this.name = "UnauthorizedError";
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "Forbidden") {
    super("FORBIDDEN", 403, message);
    this.name = "ForbiddenError";
  }
}

export class ConflictError extends AppError {
  constructor(message: string, details?: Record<string, any>) {
    super("CONFLICT", 409, message, details);
    this.name = "ConflictError";
  }
}

export class DatabaseError extends AppError {
  constructor(message: string, details?: Record<string, any>) {
    super("DATABASE_ERROR", 500, message, details);
    this.name = "DatabaseError";
  }
}

export class TransactionError extends AppError {
  constructor(message: string, details?: Record<string, any>) {
    super("TRANSACTION_ERROR", 500, message, details);
    this.name = "TransactionError";
  }
}

export class BusinessRuleViolationError extends AppError {
  constructor(
    public rule: string,
    message: string,
    details?: Record<string, any>
  ) {
    super("BUSINESS_RULE_VIOLATION", 422, message, {
      ...details,
      rule,
    });
    this.name = "BusinessRuleViolationError";
  }
}

export class RateLimitError extends AppError {
  constructor(message = "Too many requests", retryAfter?: number) {
    super("RATE_LIMIT_EXCEEDED", 429, message, { retryAfter });
    this.name = "RateLimitError";
  }
}

/**
 * Error handling utilities
 */

export function isAppError(error: any): error is AppError {
  return error instanceof AppError;
}

export function getErrorResponse(error: unknown) {
  if (isAppError(error)) {
    return {
      error: {
        code: error.code,
        message: error.message,
        details: error.details,
      },
      statusCode: error.statusCode,
    };
  }

  if (error instanceof Error) {
    // Handle Prisma errors
    if ("code" in error) {
      const code = (error as any).code;

      if (code === "P2002") {
        // Unique constraint violation
        const target = (error as any).meta?.target?.[0];
        return {
          error: {
            code: "UNIQUE_CONSTRAINT_VIOLATION",
            message: `${target} already exists`,
            details: { field: target },
          },
          statusCode: 409,
        };
      }

      if (code === "P2025") {
        // Record not found
        return {
          error: {
            code: "RECORD_NOT_FOUND",
            message: "Record not found",
          },
          statusCode: 404,
        };
      }

      if (code === "P2003") {
        // Foreign key constraint
        return {
          error: {
            code: "FOREIGN_KEY_CONSTRAINT",
            message: "Referenced record does not exist",
          },
          statusCode: 422,
        };
      }

      if (code === "P2014") {
        // Required relation violation
        return {
          error: {
            code: "REQUIRED_RELATION_VIOLATION",
            message: "Required relation violation",
          },
          statusCode: 422,
        };
      }

      return {
        error: {
          code: "DATABASE_ERROR",
          message: error.message,
        },
        statusCode: 500,
      };
    }
  }

  // Unknown error
  return {
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected error occurred",
    },
    statusCode: 500,
  };
}

/**
 * Safe database operations
 */

export interface TransactionOptions {
  maxRetries?: number;
  retryDelayMs?: number;
  timeout?: number;
}

export async function withRetry<T>(
  operation: () => Promise<T>,
  maxRetries: number = 3,
  delayMs: number = 100
): Promise<T> {
  let lastError: Error | null = null;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error as Error;

      // Don't retry on validation or auth errors
      if (
        error instanceof ValidationError ||
        error instanceof UnauthorizedError ||
        error instanceof ForbiddenError
      ) {
        throw error;
      }

      // Exponential backoff
      if (attempt < maxRetries - 1) {
        await new Promise((resolve) =>
          setTimeout(resolve, delayMs * Math.pow(2, attempt))
        );
      }
    }
  }

  throw new TransactionError(
    `Operation failed after ${maxRetries} attempts`,
    {
      lastError: lastError?.message,
      attempts: maxRetries,
    }
  );
}

/**
 * Concurrent operation handling
 */

const operationLocks = new Map<string, Promise<any>>();

export async function withLock<T>(
  key: string,
  operation: () => Promise<T>
): Promise<T> {
  // If operation is already in progress, wait for it
  if (operationLocks.has(key)) {
    await operationLocks.get(key);
  }

  // Create new operation
  const promise = operation()
    .finally(() => {
      operationLocks.delete(key);
    });

  operationLocks.set(key, promise);
  return promise;
}

/**
 * Idempotency key handling
 */

const idempotencyCache = new Map<string, { result: any; timestamp: number }>();
const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

export function cacheIdempotentResult(
  key: string,
  result: any
): void {
  idempotencyCache.set(key, {
    result,
    timestamp: Date.now(),
  });
}

export function getIdempotentResult(key: string): any | null {
  const cached = idempotencyCache.get(key);

  if (!cached) {
    return null;
  }

  // Check if expired
  if (Date.now() - cached.timestamp > IDEMPOTENCY_TTL_MS) {
    idempotencyCache.delete(key);
    return null;
  }

  return cached.result;
}

export function clearExpiredIdempotencyKeys(): void {
  const now = Date.now();
  for (const [key, entry] of idempotencyCache.entries()) {
    if (now - entry.timestamp > IDEMPOTENCY_TTL_MS) {
      idempotencyCache.delete(key);
    }
  }
}

/**
 * State transition validation
 */

type BillStatus = "open" | "partial" | "settled" | "written-off";
type AccountStatus = "active" | "suspended" | "closed";

const VALID_TRANSITIONS: Record<BillStatus, BillStatus[]> = {
  open: ["partial", "settled", "written-off"],
  partial: ["settled", "written-off"],
  settled: [],
  "written-off": [],
};

const VALID_ACCOUNT_TRANSITIONS: Record<AccountStatus, AccountStatus[]> = {
  active: ["suspended", "closed"],
  suspended: ["active", "closed"],
  closed: [],
};

export function validateBillStateTransition(
  from: BillStatus,
  to: BillStatus
): { valid: boolean; reason?: string } {
  if (from === to) {
    return { valid: true };
  }

  const allowedTransitions = VALID_TRANSITIONS[from];

  if (!allowedTransitions.includes(to)) {
    return {
      valid: false,
      reason: `Cannot transition from ${from} to ${to}`,
    };
  }

  return { valid: true };
}

export function validateAccountStateTransition(
  from: AccountStatus,
  to: AccountStatus
): { valid: boolean; reason?: string } {
  if (from === to) {
    return { valid: true };
  }

  const allowedTransitions = VALID_ACCOUNT_TRANSITIONS[from];

  if (!allowedTransitions.includes(to)) {
    return {
      valid: false,
      reason: `Cannot transition from ${from} to ${to}`,
    };
  }

  return { valid: true };
}

/**
 * Audit trail validation
 */

export interface AuditEntry {
  action: string;
  timestamp: Date;
  performedBy: number;
  previousValue?: any;
  newValue?: any;
}

export function validateAuditTrail(
  entries: AuditEntry[]
): { valid: boolean; issues: string[] } {
  const issues: string[] = [];

  if (entries.length === 0) {
    issues.push("No audit entries found");
  }

  // Check chronological order
  for (let i = 1; i < entries.length; i++) {
    if (entries[i].timestamp < entries[i - 1].timestamp) {
      issues.push(
        `Audit entries out of order at index ${i}: ${entries[i].timestamp} < ${entries[i - 1].timestamp}`
      );
    }
  }

  // Check for required fields
  for (let i = 0; i < entries.length; i++) {
    if (!entries[i].action) {
      issues.push(`Audit entry ${i} missing action`);
    }
    if (!entries[i].performedBy) {
      issues.push(`Audit entry ${i} missing performedBy`);
    }
  }

  return {
    valid: issues.length === 0,
    issues,
  };
}

/**
 * Error logging and monitoring
 */

export interface ErrorLog {
  timestamp: Date;
  code: string;
  message: string;
  statusCode: number;
  endpoint?: string;
  userId?: number;
  details?: any;
  stackTrace?: string;
}

const errorLogs: ErrorLog[] = [];
const MAX_ERROR_LOGS = 1000;

export function logError(error: AppError, endpoint?: string, userId?: number) {
  const log: ErrorLog = {
    timestamp: new Date(),
    code: error.code,
    message: error.message,
    statusCode: error.statusCode,
    endpoint,
    userId,
    details: error.details,
    stackTrace: error.stack,
  };

  errorLogs.push(log);

  // Keep only recent errors
  if (errorLogs.length > MAX_ERROR_LOGS) {
    errorLogs.splice(0, errorLogs.length - MAX_ERROR_LOGS);
  }

  // Log to console in development
  if (process.env.NODE_ENV === "development") {
    console.error(`[${error.code}] ${error.message}`, error.details);
  }
}

export function getErrorLogs(
  limit: number = 100
): ErrorLog[] {
  return errorLogs.slice(-limit);
}

export function getErrorStatistics(): {
  totalErrors: number;
  errorsByCode: Record<string, number>;
  errorsByStatusCode: Record<number, number>;
} {
  const stats = {
    totalErrors: errorLogs.length,
    errorsByCode: {} as Record<string, number>,
    errorsByStatusCode: {} as Record<number, number>,
  };

  for (const log of errorLogs) {
    stats.errorsByCode[log.code] =
      (stats.errorsByCode[log.code] || 0) + 1;
    stats.errorsByStatusCode[log.statusCode] =
      (stats.errorsByStatusCode[log.statusCode] || 0) + 1;
  }

  return stats;
}
