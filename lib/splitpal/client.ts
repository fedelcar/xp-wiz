import { parseCardEventsResponse } from "./plan";
import type { CardEventsResponse } from "./types";

const TIMEOUT_MS = 15_000;

export class SplitpalError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
  }
}

// Trims and validates a configured base URL. The server calls it with the
// user's token, so only https is accepted (plain http only for local dev).
export function normalizeBaseUrl(input: string): string {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new SplitpalError("Splitpal URL isn't a valid URL");
  }
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (url.protocol !== "https:" && !(url.protocol === "http:" && local && process.env.NODE_ENV !== "production")) {
    throw new SplitpalError("Splitpal URL must use https");
  }
  if (url.search || url.hash) throw new SplitpalError("Splitpal URL must not have a query or fragment");
  return url.toString().replace(/\/+$/, "");
}

async function request(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (err) {
    if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
      throw new SplitpalError(`Splitpal didn't respond within ${TIMEOUT_MS / 1000}s`);
    }
    const cause = err instanceof Error ? (err.cause instanceof Error ? err.cause.message : err.message) : String(err);
    throw new SplitpalError(`Couldn't reach Splitpal: ${cause}`);
  }
}

async function httpError(res: Response): Promise<SplitpalError> {
  let detail = "";
  try {
    const body = await res.text();
    const parsed = JSON.parse(body);
    detail = typeof parsed?.error === "string" ? parsed.error : body.slice(0, 200);
  } catch {
    /* no readable body */
  }
  const hint = res.status === 401 || res.status === 403 ? " — token rejected" : "";
  return new SplitpalError(`Splitpal returned ${res.status}${hint}${detail ? `: ${detail}` : ""}`, res.status);
}

export type CardEventsResult =
  | { notModified: true }
  | { notModified: false; etag: string | null; data: CardEventsResponse };

export async function fetchCardEvents(opts: {
  baseUrl: string;
  token: string;
  from: string;
  to: string;
  etag?: string | null;
}): Promise<CardEventsResult> {
  const qs = new URLSearchParams({ from: opts.from, to: opts.to });
  const headers: Record<string, string> = { Authorization: `Bearer ${opts.token}`, Accept: "application/json" };
  if (opts.etag) headers["If-None-Match"] = opts.etag;

  const res = await request(`${opts.baseUrl}/api/xp/card-events?${qs}`, { headers });
  if (res.status === 304) return { notModified: true };
  if (!res.ok) throw await httpError(res);

  let json: unknown;
  try {
    json = await res.json();
  } catch {
    throw new SplitpalError("Splitpal returned a response that isn't JSON");
  }
  try {
    return { notModified: false, etag: res.headers.get("etag"), data: parseCardEventsResponse(json) };
  } catch (err) {
    throw new SplitpalError(`Splitpal returned an invalid response: ${(err as Error).message}`);
  }
}

export async function postCardEventPosted(opts: {
  baseUrl: string;
  token: string;
  eventId: string;
  xp: number;
  postedDate: string;
}): Promise<void> {
  const res = await request(`${opts.baseUrl}/api/xp/card-events/${encodeURIComponent(opts.eventId)}/posted`, {
    method: "POST",
    headers: { Authorization: `Bearer ${opts.token}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ xp: opts.xp, posted_date: opts.postedDate }),
  });
  if (!res.ok) throw await httpError(res);
}
