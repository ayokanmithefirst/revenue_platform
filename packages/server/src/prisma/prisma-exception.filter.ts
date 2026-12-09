import {
  ArgumentsHost,
  Catch,
  ConflictException,
  HttpException,
  HttpStatus,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import type { Request } from 'express';
import { prismaErrorStatus } from './db-client.js';

/** Fixed wording, so Prisma's messages (columns, constraints) never leak. */
const CONFLICT_MESSAGES: Record<string, string> = {
  P2002: 'A record with these details already exists',
  P2003: 'A related record does not exist or is still in use',
  P2034: 'Conflicting update, please retry',
};

function toHttpException(status: HttpStatus, code?: string): HttpException {
  switch (status) {
    case HttpStatus.CONFLICT:
      return new ConflictException(
        (code && CONFLICT_MESSAGES[code]) || 'Conflicting request',
      );
    case HttpStatus.NOT_FOUND:
      return new NotFoundException('Record not found');
    default:
      return new ServiceUnavailableException(
        'Database unavailable, please retry',
      );
  }
}

/**
 * Turns database errors that a client can cause or retry into 4xx/503.
 * Everything else, HttpExceptions included, gets Nest's default handling.
 */
@Catch()
export class PrismaExceptionFilter extends BaseExceptionFilter {
  private readonly logger = new Logger(PrismaExceptionFilter.name);

  override catch(error: unknown, host: ArgumentsHost) {
    const status = prismaErrorStatus(error);

    if (status === null || host.getType() !== 'http') {
      return super.catch(error, host);
    }

    const { code, name, stack } = error as Error & { code?: string };
    const { method, url } = host.switchToHttp().getRequest<Request>();
    const line = `${method} ${url} failed with ${code ?? name} -> ${status}`;

    if (status >= 500) {
      this.logger.error(line, stack);
    } else {
      this.logger.warn(line);
    }

    return super.catch(toHttpException(status, code), host);
  }
}
