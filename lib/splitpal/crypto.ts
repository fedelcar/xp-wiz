import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";

// The Splitpal token is stored encrypted (AES-256-GCM). The key comes from
// SPLITPAL_TOKEN_KEY, or is derived from the Auth.js secret so no extra setup
// is needed. Rotating that secret makes stored tokens unreadable: the sync then
// reports an error and the token has to be entered again.
function key(): Buffer {
  const secret = process.env.SPLITPAL_TOKEN_KEY ?? process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error("Server has no AUTH_SECRET or SPLITPAL_TOKEN_KEY to encrypt the Splitpal token");
  return createHash("sha256").update(`xp-wiz:splitpal-token:${secret}`).digest();
}

export function encryptToken(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return `v1:${Buffer.concat([iv, cipher.getAuthTag(), ct]).toString("base64")}`;
}

export function decryptToken(stored: string): string {
  if (!stored.startsWith("v1:")) throw new Error("Stored Splitpal token has an unknown format");
  const raw = Buffer.from(stored.slice(3), "base64");
  const decipher = createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  try {
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
  } catch {
    throw new Error("Stored Splitpal token can't be decrypted (server secret changed?) — enter it again in Settings");
  }
}

// Constant-time comparison for bearer tokens.
export function tokensEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export function bearerToken(header: string | null): string | null {
  const m = header?.match(/^Bearer\s+(.+)$/i);
  return m ? m[1].trim() : null;
}
