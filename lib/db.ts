import { PrismaClient } from '@prisma/client';
import { getDatabaseUrl } from './database-url';

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db = globalForPrisma.prisma ?? new PrismaClient({ datasources: { db: { url: getDatabaseUrl() } } });

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db;
