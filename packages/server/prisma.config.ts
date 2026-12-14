import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  // Prisma 7 has no directUrl: this url is used only by the CLI (migrate,
  // studio, db push), so point it at a direct or session connection. The app
  // connects through the adapter in PrismaService with DATABASE_URL.
  datasource: {
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL,
  },
});
