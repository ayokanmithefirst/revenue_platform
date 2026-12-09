import {
  ConflictException,
  Controller,
  Get,
  Logger,
  Param,
} from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createTestApp, type TestApp } from '../test/create-test-app.js';

const prismaError = (code: string) =>
  Object.assign(new Error(`Prisma failed on column "secret_column"`), {
    name: 'PrismaClientKnownRequestError',
    code,
  });

const ERRORS: Record<string, () => unknown> = {
  P2002: () => prismaError('P2002'),
  P2003: () => prismaError('P2003'),
  P2025: () => prismaError('P2025'),
  P2034: () => prismaError('P2034'),
  P2024: () => prismaError('P2024'),
  init: () =>
    Object.assign(new Error("Can't reach database at secret-host:5432"), {
      name: 'PrismaClientInitializationError',
    }),
  unmapped: () => prismaError('P2010'),
  plain: () => new Error('boom'),
  http: () => new ConflictException('Account "4000" already exists'),
};

@Controller('throw')
class ThrowingController {
  @Get(':kind')
  throw(@Param('kind') kind: string) {
    throw ERRORS[kind]();
  }
}

describe('PrismaExceptionFilter', () => {
  let t: TestApp;

  beforeAll(async () => {
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    t = await createTestApp({ controllers: [ThrowingController] });
  });

  afterAll(async () => {
    await t.app.close();
    vi.restoreAllMocks();
  });

  it.each([
    ['P2002', 409, 'A record with these details already exists'],
    ['P2003', 409, 'A related record does not exist or is still in use'],
    ['P2034', 409, 'Conflicting update, please retry'],
    ['P2025', 404, 'Record not found'],
    ['P2024', 503, 'Database unavailable, please retry'],
    ['init', 503, 'Database unavailable, please retry'],
  ])('maps %s to %i', async (kind, status, message) => {
    const res = await request(t.app.getHttpServer())
      .get(`/throw/${kind}`)
      .expect(status);

    expect(res.body).toEqual({
      statusCode: status,
      message,
      error: expect.any(String),
    });
    expect(JSON.stringify(res.body)).not.toMatch(/secret|P20|Prisma/);
  });

  it.each(['unmapped', 'plain'])(
    'returns a bare 500 for %s errors',
    async (kind) => {
      const res = await request(t.app.getHttpServer())
        .get(`/throw/${kind}`)
        .expect(500);

      expect(res.body).toEqual({
        statusCode: 500,
        message: 'Internal server error',
      });
    },
  );

  it('leaves HttpExceptions as they are', async () => {
    const res = await request(t.app.getHttpServer())
      .get('/throw/http')
      .expect(409);

    expect(res.body.message).toBe('Account "4000" already exists');
  });
});
