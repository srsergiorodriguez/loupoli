import { describe, expect, it } from 'vitest';
import { base64ToBytes, bytesToBase64 } from './base64';

describe('scene recipe base64 helpers', () => {
  it('round-trips arbitrary byte payloads', () => {
    const bytes = new Uint8Array(70000);
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = (index * 37 + 11) & 0xff;
    }
    expect(base64ToBytes(bytesToBase64(bytes))).toEqual(bytes);
    expect(bytesToBase64(new Uint8Array())).toBe('');
    expect(base64ToBytes('')).toEqual(new Uint8Array());
  });

  it('rejects malformed base64', () => {
    expect(() => base64ToBytes('not base64!')).toThrow(/base64/);
    expect(() => base64ToBytes('abc')).toThrow(/base64/);
  });
});
