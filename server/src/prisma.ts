// Prisma 6's client read .env itself; Prisma 7's does not, and the adapter needs the URL now.
import 'dotenv/config'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from './generated/prisma/client.js'

// pg waits forever for a connection by default; Prisma 6 gave up after 5s.
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5_000 })

export const prisma = new PrismaClient({ adapter })
