/**
 * Visitor-level daily rate limit (per IP, per UTC day).
 * - If UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN (or KV_REST_API_URL + KV_REST_API_TOKEN)
 *   are set, counts are shared across all function instances.
 * - Otherwise counts live in memory per warm instance (best effort only).
 * Limit: PHOTOSHOOT_RUNS_PER_DAY, else 1 for live providers and 10 for the stub.
 */
const crypto = require("crypto");
const memory = new Map();

function clientIp(req) {
  const xf = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return xf || String(req.headers["x-real-ip"] || "") || (req.socket && req.socket.remoteAddress) || "unknown";
}

function limitFor(mode) {
  const n = parseInt(process.env.PHOTOSHOOT_RUNS_PER_DAY || "", 10);
  if (Number.isFinite(n) && n > 0) return n;
  return mode === "live" ? 1 : 10;
}

function keyFor(req) {
  const day = new Date().toISOString().slice(0, 10);
  const ipHash = crypto.createHash("sha256").update(clientIp(req)).digest("hex").slice(0, 24);
  return `photoshoot:${day}:${ipHash}`;
}

async function redisIncr(key) {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (!url || !token) return null;
  const res = await fetch(`${url.replace(/\/$/, "")}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify([["INCR", key], ["EXPIRE", key, "90000"]]),
  });
  if (!res.ok) return null;
  const out = await res.json();
  return Number(out && out[0] && out[0].result);
}

/** Counts one run. Returns { allowed, used, limit }. */
async function consume(req, mode) {
  const limit = limitFor(mode);
  const key = keyFor(req);
  let used = null;
  try {
    used = await redisIncr(key);
  } catch {
    used = null;
  }
  if (!Number.isFinite(used) || used === null) {
    if (memory.size > 5000) memory.clear();
    used = (memory.get(key) || 0) + 1;
    memory.set(key, used);
  }
  return { allowed: used <= limit, used, limit };
}

module.exports = { consume, limitFor };
