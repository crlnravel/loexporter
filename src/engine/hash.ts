/**
 * SHA-256 Hashing utility for ProjectPort.
 * Computes cryptographic checksums of exported file contents using the Web Crypto API.
 */

/**
 * Computes SHA-256 hash of a string or Uint8Array.
 * Returns the hash as a lowercase hex string.
 * Uses crypto.subtle.digest which is available in Chrome extension contexts.
 */
export async function sha256(data: string | Uint8Array): Promise<string> {
  const binaryData: Uint8Array = typeof data === 'string'
    ? new TextEncoder().encode(data)
    : data;

  const buffer = binaryData.buffer.slice(
    binaryData.byteOffset,
    binaryData.byteOffset + binaryData.byteLength
  ) as ArrayBuffer;

  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((byte) => byte.toString(16).padStart(2, '0')).join('');
}
