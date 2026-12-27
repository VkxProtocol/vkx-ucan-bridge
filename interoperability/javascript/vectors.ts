import { readFileSync } from 'node:fs';
import type { ErrorCode, SignatureAlgorithm } from '@vkx-ucan-bridge/core';

export interface Vector {
  id: string;
  description: string;
  now: number;
  executor: string;
  invocation: string;
  proofs: string[];
  revoked?: string[];
  contested?: string;
  expected: { valid: true } | { valid: false; code: ErrorCode };
}

interface VectorFile {
  keys: Record<string, { algorithm: SignatureAlgorithm; seed: string; did: string }>;
  vectors: Vector[];
}

const file: VectorFile = JSON.parse(
  readFileSync(new URL('../test-vectors/core.json', import.meta.url), 'utf8'),
);

export const { keys, vectors } = file;
export const decode = (text: string) => Uint8Array.from(Buffer.from(text, 'base64'));
