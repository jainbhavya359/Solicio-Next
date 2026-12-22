import crypto from "crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12; // NIST recommended for GCM
const TAG_LENGTH = 16;

function deriveKey(secretInput?: string): Buffer {
  const raw = (secretInput ?? process.env.GST_CREDENTIALS_ENCRYPTION_KEY ?? "").trim();
  if (!raw) {
    throw new Error(
      "GST_CREDENTIALS_ENCRYPTION_KEY is not configured. Add a 32+ character secret to .env before storing live GSP credentials."
    );
  }
  // Hash to a guaranteed 32-byte key for AES-256
  return crypto.createHash("sha256").update(raw, "utf8").digest();
}

export function isEncryptionConfigured(): boolean {
  return Boolean(process.env.GST_CREDENTIALS_ENCRYPTION_KEY?.trim());
}

/**
 * Encrypts sensitive seller IRP/GSP API passwords using AES-256-GCM.
 * Output format: `v1:<iv_base64>:<authTag_base64>:<ciphertext_base64>`
 */
export function encryptSecret(plaintext: string, keyOverride?: string): string {
  const key = deriveKey(keyOverride);
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv, { authTagLength: TAG_LENGTH });

  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `v1:${iv.toString("base64")}:${authTag.toString("base64")}:${encrypted.toString("base64")}`;
}

/**
 * Decrypts a secret produced by `encryptSecret`. Fails loudly if tampered with or wrong key.
 */
export function decryptSecret(payload: string, keyOverride?: string): string {
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Invalid encrypted credential payload format.");
  }

  const key = deriveKey(keyOverride);
  const iv = Buffer.from(parts[1], "base64");
  const authTag = Buffer.from(parts[2], "base64");
  const ciphertext = Buffer.from(parts[3], "base64");

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, { authTagLength: TAG_LENGTH });
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString("utf8");
}
