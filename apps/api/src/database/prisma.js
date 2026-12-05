import { PrismaClient } from '@prisma/client';

let prismaInstance = null;

/**
 * Lazily initializes a singleton PrismaClient when running in Node.js with PostgreSQL.
 * Avoids eagerly throwing when running in memory-fallback dev/test mode or edge isolates.
 */
export function getPrisma() {
  if (typeof WebSocketPair !== 'undefined' || process.env.CLOUDFLARE_WORKER === 'true') {
    return null;
  }
  if (!prismaInstance) {
    prismaInstance = new PrismaClient({
      log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error']
    });
  }
  return prismaInstance;
}

export async function disconnectPrisma() {
  if (prismaInstance) {
    await prismaInstance.$disconnect();
    prismaInstance = null;
  }
}
