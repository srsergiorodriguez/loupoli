/**
 * Small, dependency-free base64 helpers for scene recipes.
 *
 * Project files store binary texture data in native chunks; recipe JSON must
 * carry the same payload as text, so these functions are deliberately limited
 * to the encoding boundary. Browser and Node both provide the standard
 * `btoa`/`atob` globals used here.
 */

const BASE64_PATTERN =
  /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

/** Encode bytes as standard padded base64. */
export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x2000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(
      ...bytes.subarray(index, index + chunkSize)
    );
  }
  return btoa(binary);
}

/** Decode standard padded base64 into a fresh byte array. */
export function base64ToBytes(value: string): Uint8Array {
  if (typeof value !== 'string' || !BASE64_PATTERN.test(value)) {
    throw new Error('Expected valid base64 data.');
  }
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}
