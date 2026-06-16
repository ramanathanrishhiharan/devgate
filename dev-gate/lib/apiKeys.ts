import crypto from "crypto";
import bcrypt from "bcryptjs";

export function generateApiKey(): { raw: string; prefix: string } {
  const raw = "dg_" + crypto.randomBytes(32).toString("hex");
  const prefix = raw.slice(0, 10);
  return { raw, prefix };
}

export async function hashApiKey(rawKey: string): Promise<string> {
  return bcrypt.hash(rawKey, 10);
}

export async function verifyApiKey(
  rawKey: string,
  storeHash: string,
): Promise<boolean> {
  return bcrypt.compare(rawKey, storeHash);
}
