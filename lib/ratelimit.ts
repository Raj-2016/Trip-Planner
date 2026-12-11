/**
 * Very small in-memory limiter: stops one visitor from running up your API bill.
 * Each Vercel instance keeps its own memory, so treat this as a speed bump, not a wall.
 * For real traffic, swap in a shared store (e.g. Upstash Redis) — see the setup guide.
 */
const hits = new Map<string, number[]>();

export function allow(ip: string): boolean {
  const limit = Number(process.env.RATE_LIMIT_PER_HOUR || 10);
  const now = Date.now();
  const hourAgo = now - 60 * 60 * 1000;
  const recent = (hits.get(ip) || []).filter((t) => t > hourAgo);
  if (recent.length >= limit) {
    hits.set(ip, recent);
    return false;
  }
  recent.push(now);
  hits.set(ip, recent);
  return true;
}
