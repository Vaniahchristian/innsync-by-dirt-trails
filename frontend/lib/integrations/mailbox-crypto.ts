import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";

function secret() {
  return process.env.MAILBOX_SECRET || process.env.GEMINI_API_KEY || "";
}

function keyBytes() {
  const value = secret();
  if (!value) throw new Error("Set MAILBOX_SECRET (or GEMINI_API_KEY) to encrypt mailbox passwords.");
  return createHash("sha256").update(value).digest();
}

/** Encrypts an IMAP password for storage. Ciphertext is safe to keep in Supabase. */
export function encryptMailboxPassword(password: string) {
  if (!password) return "";
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyBytes(), iv);
  const encrypted = Buffer.concat([cipher.update(password, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64url")}:${tag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

export function decryptMailboxPassword(cipherText: string) {
  if (!cipherText) return "";
  const [version, ivPart, tagPart, dataPart] = cipherText.split(":");
  if (version !== "v1" || !ivPart || !tagPart || !dataPart) throw new Error("Mailbox password is unreadable. Reconnect the account.");
  const decipher = createDecipheriv("aes-256-gcm", keyBytes(), Buffer.from(ivPart, "base64url"));
  decipher.setAuthTag(Buffer.from(tagPart, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(dataPart, "base64url")), decipher.final()]).toString("utf8");
}

export function mailboxCryptoReady() {
  return Boolean(secret());
}
