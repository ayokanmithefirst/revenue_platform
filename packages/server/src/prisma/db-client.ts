import { HttpStatus } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';

/**
 * What repositories query through: the root PrismaService or the client
 * handed to a `$transaction` callback.
 */
export type DbClient = Prisma.TransactionClient;

export function isUniqueViolation(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === 'P2002';
}

const STATUS_BY_CODE: Record<string, HttpStatus> = {
  P2002: HttpStatus.CONFLICT, // unique constraint
  P2003: HttpStatus.CONFLICT, // foreign key constraint
  P2034: HttpStatus.CONFLICT, // write conflict or deadlock, safe to retry
  P2025: HttpStatus.NOT_FOUND, // row to update or delete is gone
  P1001: HttpStatus.SERVICE_UNAVAILABLE, // can't reach the database
  P1002: HttpStatus.SERVICE_UNAVAILABLE, // database timed out
  P1017: HttpStatus.SERVICE_UNAVAILABLE, // server closed the connection
  P2024: HttpStatus.SERVICE_UNAVAILABLE, // connection pool timeout
};

/**
 * The HTTP status a Prisma error stands for, or null if it isn't one we map.
 * Matched on `code` and `name`, not `instanceof`, like `isUniqueViolation`.
 */
export function prismaErrorStatus(error: unknown): HttpStatus | null {
  const { code, name } = (error ?? {}) as { code?: unknown; name?: unknown };

  if (typeof code === 'string' && code in STATUS_BY_CODE) {
    return STATUS_BY_CODE[code];
  }
  if (name === 'PrismaClientInitializationError') {
    return HttpStatus.SERVICE_UNAVAILABLE;
  }
  return null;
}
