import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/query";
import { verifyApiKey } from "@/lib/apiKeys";
import { checkRateLimit } from "@/lib/rateLimit";
import { breaker } from "@/lib/circuitBreaker";

// The upstream Python FastAPI service
const UPSTREAM_URL = process.env.UPSTREAM_URL || "http://localhost:8000";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  return handleRequest(req, params, "GET");
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  return handleRequest(req, params, "POST");
}

async function handleRequest(
  req: NextRequest,
  params: Promise<{ path: string[] }>,
  method: string,
) {
  const start = Date.now();

  // ── Step 1: Extract API key from header ──────────────────────
  const authHeader = req.headers.get("authorization");

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return NextResponse.json(
      { error: "Missing API key. Use Authorization: Bearer <key>" },
      { status: 401 },
    );
  }

  const rawKey = authHeader.slice(7); // remove "Bearer " prefix

  // ── Step 2: Look up key in database ──────────────────────────
  // Fetch all active keys — we'll verify by hashing
  // We use key_prefix to narrow down candidates first (fast)
  const prefix = rawKey.slice(0, 10);

  const keysResult = await query<{
    id: string;
    key_hash: string;
    is_active: boolean;
    rate_limit: number;
  }>(
    `SELECT id, key_hash, is_active, rate_limit
     FROM api_keys
     WHERE key_prefix = $1 AND is_active = true`,
    [prefix],
  );

  if (keysResult.rows.length === 0) {
    return NextResponse.json({ error: "Invalid API key" }, { status: 401 });
  }

  // ── Step 3: Verify the hash ───────────────────────────────────
  let matchedKey: (typeof keysResult.rows)[0] | null = null;

  for (const key of keysResult.rows) {
    const valid = await verifyApiKey(rawKey, key.key_hash);
    if (valid) {
      matchedKey = key;
      break;
    }
  }

  if (!matchedKey) {
    return NextResponse.json({ error: "Invalid API key" }, { status: 401 });
  }

  // ── Step 4: Check rate limit ──────────────────────────────────
  const rateLimit = await checkRateLimit(matchedKey.id, matchedKey.rate_limit);

  // Always send these headers — same as real APIs do
  const rateLimitHeaders = {
    "X-RateLimit-Limit": rateLimit.limit.toString(),
    "X-RateLimit-Remaining": rateLimit.remaining.toString(),
    "X-RateLimit-Reset": rateLimit.resetAt.toISOString(),
  };

  if (!rateLimit.allowed) {
    // Log the blocked request async — don't await, don't slow response
    logRequest(matchedKey.id, req, 429, Date.now() - start);

    return NextResponse.json(
      {
        error: "Rate limit exceeded",
        resetAt: rateLimit.resetAt,
      },
      {
        status: 429,
        headers: rateLimitHeaders,
      },
    );
  }

  // ── Step 5: Proxy to Python FastAPI ───────────────────────────
  // ── Step 5: Proxy to Python FastAPI (with circuit breaker) ────
  const { path } = await params;
  const upstreamPath = "/" + path.join("/");

  // Check breaker BEFORE attempting the call
  if (!breaker.canRequest()) {
    logRequest(matchedKey.id, req, 503, Date.now() - start);

    return NextResponse.json(
      {
        error: "Service temporarily unavailable — circuit breaker open",
        retryAfter: "10s",
      },
      { status: 503, headers: rateLimitHeaders },
    );
  }

  try {
    const upstreamRes = await fetch(`${UPSTREAM_URL}${upstreamPath}`, {
      method,
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(5000), // 5s timeout
    });

    const data = await upstreamRes.json();
    const responseTime = Date.now() - start;

    breaker.onSuccess();
    logRequest(matchedKey.id, req, upstreamRes.status, responseTime);

    return NextResponse.json(data, {
      status: upstreamRes.status,
      headers: rateLimitHeaders,
    });
  } catch {
    breaker.onFailure();
    logRequest(matchedKey.id, req, 503, Date.now() - start);

    return NextResponse.json(
      { error: "Upstream service unavailable" },
      { status: 503, headers: rateLimitHeaders },
    );
  }
}

// ── Fire and forget logging ───────────────────────────────────
// We don't await this — response goes back to user immediately
// logging happens in background
function logRequest(
  keyId: string,
  req: NextRequest,
  statusCode: number,
  responseTimeMs: number,
) {
  const path = req.nextUrl.pathname;

  query(
    `INSERT INTO request_logs (key_id, path, method, status_code, response_time_ms)
     VALUES ($1, $2, $3, $4, $5)`,
    [keyId, path, req.method, statusCode, responseTimeMs],
  ).catch((err) => console.error("Log failed:", err));
  // .catch so a logging failure never crashes the gateway
}
