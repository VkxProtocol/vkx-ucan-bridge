import { describe, expect, it } from 'vitest';
import { decodeVarsig, encodeVarsig } from '../src/index.ts';

const bytes = (hex: string) => Uint8Array.from(Buffer.from(hex, 'hex'));

describe('varsig v1 headers', () => {
  it.each([
    // Ed25519 is the header printed in the UCAN 1.0 envelope example ("NAHtAe0BE3E").
    ['Ed25519', '3401ed01ed011371'],
    // The ECDSA headers follow the varsig segment table and the multicodec key codes.
    ['ES256', '3401ec0180241271'],
    ['ES256K', '3401ec01e7011271'],
  ] as const)('%s', (algorithm, hex) => {
    expect(encodeVarsig(algorithm)).toEqual(bytes(hex));
    expect(decodeVarsig(bytes(hex))).toBe(algorithm);
  });

  it.each([
    ['empty', ''],
    ['wrong version', '3402ed01ed011371'],
    ['truncated', '3401ed01ed0113'],
    ['trailing byte', '3401ed01ed01137100'],
    ['non-minimal varint', '3401ed01ed01130071'],
    ['other payload encoding', '3401ed01ed01135f'],
    ['ES256 tags as written by rs-ucan 59ff9b9', '3401ec0181241571'],
  ])('rejects %s', (_label, hex) => {
    expect(() => decodeVarsig(bytes(hex))).toThrow(/varsig/);
  });
});
