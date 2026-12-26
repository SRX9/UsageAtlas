import { execFile } from "node:child_process";
import { createDecipheriv, pbkdf2Sync } from "node:crypto";
import { ProviderError } from "../provider";

const ENVELOPE_PREFIX = "cursor-safe-storage:v1:";
const KEYRING_TAG = "v11";
const KEYRING_TIMEOUT_MS = 5_000;

export type KeyringPasswordReader = (signal?: AbortSignal) => Promise<string | null>;

export interface CursorTokenDecryptionOptions {
  platform: NodeJS.Platform;
  readKeyringPassword?: KeyringPasswordReader;
  signal?: AbortSignal;
}

/**
 * Reads the password Cursor's Electron `safeStorage` keeps in the Secret Service keyring on Linux.
 * Chromium stores it under the application name, and `secret-tool` ships in libsecret-tools.
 */
export const readCursorKeyringPassword: KeyringPasswordReader = (signal) =>
  new Promise((resolve) => {
    execFile(
      "secret-tool",
      ["lookup", "application", "Cursor"],
      { encoding: "utf8", timeout: KEYRING_TIMEOUT_MS, signal },
      (error, stdout) => resolve(error ? null : stdout || null)
    );
  });

/**
 * Decrypts a `cursor-safe-storage:v1:<base64>` sign-in saved by Cursor on Linux.
 * The payload is Chromium's `v11` format: AES-128-CBC with a PBKDF2-SHA1 key derived from the keyring password.
 */
export async function decryptCursorToken(
  stored: string,
  { platform, readKeyringPassword = readCursorKeyringPassword, signal }: CursorTokenDecryptionOptions
): Promise<string> {
  const blob = platform === "linux" && stored.startsWith(ENVELOPE_PREFIX)
    ? Buffer.from(stored.slice(ENVELOPE_PREFIX.length), "base64")
    : null;
  if (!blob || blob.subarray(0, KEYRING_TAG.length).toString("latin1") !== KEYRING_TAG) {
    throw new ProviderError(
      "credentials_unsupported",
      "Cursor now encrypts its saved sign-in, which UsageAtlas can only read on Linux for now. Cursor limits and usage history are paused until a UsageAtlas update adds support."
    );
  }
  const password = await readKeyringPassword(signal);
  if (!password) {
    throw new ProviderError(
      "credentials_unreadable",
      "Cursor's encrypted sign-in needs its key from your system keyring. Install libsecret-tools (secret-tool), unlock the keyring, then refresh.",
      true
    );
  }
  try {
    const key = pbkdf2Sync(password, "saltysalt", 1, 16, "sha1");
    const decipher = createDecipheriv("aes-128-cbc", key, Buffer.alloc(16, 0x20));
    return Buffer.concat([decipher.update(blob.subarray(KEYRING_TAG.length)), decipher.final()]).toString("utf8");
  } catch {
    throw new ProviderError("credentials_invalid", "Cursor's saved sign-in could not be decrypted.");
  }
}
