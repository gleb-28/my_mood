/**
 * Lazy polyfill for `crypto.randomUUID()` on insecure origins (plain HTTP), where
 * browsers do not expose it. Imported dynamically from `main.ts` only when the native
 * method is missing, so HTTPS builds never load this chunk.
 *
 * `crypto.getRandomValues()` is still available on HTTP, so the UUID stays
 * cryptographically random; `Math.random()` is only a last resort for old browsers.
 */
function uuidV4(): string {
  const bytes = new Uint8Array(16);
  const cryptoObj = globalThis.crypto;

  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    cryptoObj.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }

  // RFC 4122 version 4 + variant bits.
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
}

function install(): void {
  // Very old browsers may not expose `crypto` at all; install a minimal fallback.
  if (typeof globalThis.crypto === 'undefined') {
    try {
      Object.defineProperty(globalThis, 'crypto', {
        value: { randomUUID: uuidV4 },
        configurable: true,
        writable: true,
      });
    } catch {
      // Nothing else we can do.
    }
    return;
  }

  const cryptoObj = globalThis.crypto;
  if (typeof cryptoObj.randomUUID === 'function') return;

  const define = (target: object): boolean => {
    try {
      Object.defineProperty(target, 'randomUUID', {
        value: uuidV4,
        configurable: true,
        writable: true,
      });
      return true;
    } catch {
      return false;
    }
  };

  // Prefer the instance; fall back to the prototype if the object is frozen.
  if (!define(cryptoObj) && typeof Crypto !== 'undefined') define(Crypto.prototype);
}

install();

export {};
