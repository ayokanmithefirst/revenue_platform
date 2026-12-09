import type { INestApplication } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { PrismaExceptionFilter } from './prisma/prisma-exception.filter.js';
import { createValidationPipe } from './validation.js';

/** Global pipes and filters, shared by main.ts and the test app. */
export function setupApp(app: INestApplication): void {
  const { httpAdapter } = app.get(HttpAdapterHost);

  app.useGlobalPipes(createValidationPipe());
  app.useGlobalFilters(new PrismaExceptionFilter(httpAdapter));
}
