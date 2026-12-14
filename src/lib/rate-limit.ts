type PrismaClient = typeof import("./db")["prisma"];
let prismaPromise: Promise<PrismaClient> | null = null;
async function getPrisma(): Promise<PrismaClient> {
  if (!prismaPromise) prismaPromise = import("./db").then((m) => m.prisma);
  return prismaPromise;
}

/**
 * Fixed-window rate limiter stored in Postgres, so limits hold across server instances and restarts.
 * One atomic upsert per call: no check-then-write race between concurrent requests.
 */
export async function rateLimit(
  key: string,
  config: { windowMs: number; maxRequests: number }
): Promise<{ allowed: boolean; remaining: number; resetIn: number }> {
  const prisma = await getPrisma();
  // Timestamps are compared in UTC inside SQL, matching how Prisma stores DateTime.
  const [row] = await prisma.$queryRaw<{ count: number; reset_in_ms: number }[]>`
    INSERT INTO rate_limits (key, count, reset_at)
    VALUES (${key}, 1, (now() AT TIME ZONE 'UTC') + ${config.windowMs} * interval '1 millisecond')
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN rate_limits.reset_at < (now() AT TIME ZONE 'UTC') THEN 1 ELSE rate_limits.count + 1 END,
      reset_at = CASE WHEN rate_limits.reset_at < (now() AT TIME ZONE 'UTC') THEN EXCLUDED.reset_at ELSE rate_limits.reset_at END
    RETURNING count, (EXTRACT(EPOCH FROM (reset_at - (now() AT TIME ZONE 'UTC'))) * 1000)::float8 AS reset_in_ms`;

  // Occasionally clear expired windows so the table doesn't grow forever.
  if (Math.random() < 0.01) {
    await prisma.$executeRaw`DELETE FROM rate_limits WHERE reset_at < (now() AT TIME ZONE 'UTC')`;
  }

  const count = Number(row.count);
  return {
    allowed: count <= config.maxRequests,
    remaining: Math.max(0, config.maxRequests - count),
    resetIn: Math.max(0, Number(row.reset_in_ms)),
  };
}

/** True when the key has already reached `max` in its current window (does not count as a hit). */
export async function isRateLimited(key: string, max: number): Promise<boolean> {
  const prisma = await getPrisma();
  const [row] = await prisma.$queryRaw<{ n: number }[]>`
    SELECT count(*)::int AS n FROM rate_limits
    WHERE key = ${key} AND count >= ${max} AND reset_at > (now() AT TIME ZONE 'UTC')`;
  return Number(row.n) > 0;
}

/**
 * Client IP as seen by our reverse proxy. Proxies append the address they received the request
 * from to X-Forwarded-For, so the trustworthy entry is counted from the END; anything before it
 * was sent by the client and can be forged. TRUSTED_PROXY_HOPS = number of proxies in front of
 * the app (default 1: Vercel, or nginx with $proxy_add_x_forwarded_for).
 * The app must not be reachable without a proxy, or the whole header is client-controlled.
 */
export function getClientIP(headers: Headers): string {
  const hops = Math.max(1, Number(process.env.TRUSTED_PROXY_HOPS) || 1);
  const chain = (headers.get("x-forwarded-for") || "").split(",").map((s) => s.trim()).filter(Boolean);
  return chain[chain.length - hops] || chain[0] || headers.get("x-real-ip") || "unknown";
}
