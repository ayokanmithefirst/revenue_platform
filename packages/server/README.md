# @revenue-platform/server

The NestJS API for revenue-platform. See the [repository README](../../README.md)
for what the platform does and which modules exist.

## Commands

```bash
npm run start:dev     # watch mode
npm run build         # compile to dist/
npm run start:prod    # run the compiled build
npm run lint          # oxlint
npm test              # vitest
npx prisma studio     # browse the database
```

## Environment

Copy `.env.example` to `.env` and fill in:

| Variable       | Notes                                         |
| -------------- | --------------------------------------------- |
| `DATABASE_URL` | Supabase **Session pooler** string, port 5432 |
| `JWT_SECRET`   | `openssl rand -base64 32`                     |
| `PORT`         | defaults to 3000                              |

The app refuses to start without `DATABASE_URL` or `JWT_SECRET` — both are read
with `getOrThrow`, so a missing value fails at boot rather than silently later.

## Prisma notes

- Prisma 7 removed `directUrl`. One `url`, set in `prisma.config.ts`.
- Prisma 7 does not load `.env` on its own — `prisma.config.ts` imports
  `dotenv/config` first.
- The generated client is real files in `src/generated/prisma`. It is gitignored
  and must be regenerated after every schema change: `npx prisma generate`.
- Keep the `prisma` CLI and `@prisma/client` on the same version. Install the CLI
  pinned: `npm install --save-dev prisma@7.10.0`.

## Transactions

Run a unit of work in one transaction with `TransactionRunner.run`, and get a
transaction-bound copy of each repository with `withTx(tx)`:

```ts
await this.transactions.run(async (tx) => {
  const refreshTokens = this.refreshTokens.withTx(tx);
  await refreshTokens.markRotated(id, now);
  await refreshTokens.create({ ... });
});
```

- `withTx` returns a new repository instance over `tx` every time. That is
  deliberate and cheap: it holds one reference, skips Nest's DI container, and
  is dropped when the callback ends. The injected singleton is untouched.
- Every call on the returned repository joins the transaction, so methods don't
  take a `tx` argument.
- Inside the callback, use only the `withTx` copies. A call on `this.<repo>`
  runs outside the transaction and survives a rollback, and TypeScript won't
  catch it. Helpers that write as part of the unit of work take the repository
  as a parameter (see `IdentityService.issueTokens`).
- To keep work that must persist even when the request fails (such as revoking
  a refresh token family), return a value from the callback and throw after
  `run` resolves. Throwing inside the callback rolls everything back.

## Errors

`setupApp` (`src/setup-app.ts`) installs the global validation pipe and
`PrismaExceptionFilter`, for both `main.ts` and the test apps. The filter turns
database errors a client can cause or retry into proper responses, with fixed
messages so Prisma's details never reach the client:

| Prisma error | Response |
|---|---|
| `P2002` unique constraint | 409 |
| `P2003` foreign key constraint | 409 |
| `P2034` write conflict or deadlock | 409 (retry) |
| `P2025` row to update or delete is gone | 404 |
| `P1001`, `P1002`, `P1017`, `P2024`, `PrismaClientInitializationError` | 503 |
| anything else | 500, stack logged |

Repositories don't need try/catch. Catch in a service only to give a specific
message (`isUniqueViolation` in `accounts.service.ts`) or to replay an
idempotent request (`orders.service.ts`).
