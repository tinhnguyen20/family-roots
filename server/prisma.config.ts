// Prisma 7 no longer reads .env on its own, so the CLI gets it here.
import 'dotenv/config'
import { defineConfig } from 'prisma/config'

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    // Not env('DATABASE_URL'): that throws when unset, and `prisma generate` must run without a
    // database (the CI Server job and the Docker build have no .env).
    url: process.env.DATABASE_URL,
  },
})
