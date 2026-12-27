import { env } from "@bucherstellung/env/server";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { PrismaClient, type Prisma } from "../prisma/generated/client";

export type Transaction = Prisma.TransactionClient;

// Reuse the connection pool across Next.js development reloads.
const globalDb = globalThis as typeof globalThis & { prisma?: PrismaClient };
const prisma =
  globalDb.prisma ??
  new PrismaClient({
    adapter: new PrismaLibSql({ url: env.DATABASE_URL }),
  });
if (env.NODE_ENV !== "production") globalDb.prisma = prisma;

export default prisma;
