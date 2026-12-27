/**
 * Generates interoperability/test-vectors/core.json. Output is byte-for-byte reproducible.
 * With --check it only compares, and fails when the committed file is out of date.
 */
import { readFile, writeFile } from 'node:fs/promises';
import * as dagCbor from '@ipld/dag-cbor';
import {
  computeCid,
  createLocalSigner,
  type DelegationPayload,
  type ErrorCode,
  encodeVarsig,
  type InvocationPayload,
  issueDelegation,
  issueInvocation,
  type SignatureAlgorithm,
  type Signer,
} from '@vkx-ucan-bridge/core';

const OUTPUT = new URL('../interoperability/test-vectors/core.json', import.meta.url);
const NOW = 1_800_000_000;

interface Vector {
  id: string;
  description: string;
  now: number;
  executor: string;
  invocation: string;
  proofs: string[];
  revoked?: string[];
  /** Set when the specification is ambiguous or implementations are known to disagree. */
  contested?: string;
  expected: { valid: true } | { valid: false; code: ErrorCode };
}

const keys: Record<string, { algorithm: SignatureAlgorithm; seed: string; did: string }> = {};
function key(name: string, byte: number, algorithm: SignatureAlgorithm = 'Ed25519'): Signer {
  const seed = new Uint8Array(32).fill(byte);
  const signer = createLocalSigner(algorithm, seed);
  keys[name] = { algorithm, seed: Buffer.from(seed).toString('hex'), did: signer.did };
  return signer;
}

const owner = key('owner', 0x11);
const agent = key('agent', 0x22);
const subAgent = key('subAgent', 0x33);
const service = key('service', 0x44);
const outsider = key('outsider', 0x55);
const ownerP256 = key('ownerP256', 0x66, 'ES256');
const ownerK256 = key('ownerK256', 0x77, 'ES256K');

let counter = 0;
const nonce = () => Uint8Array.from(Buffer.from(String(counter++).padStart(12, '0')));

const grant = (overrides: Partial<DelegationPayload> = {}, issuer = owner) =>
  issueDelegation(issuer, {
    aud: agent.did,
    sub: owner.did,
    cmd: '/pay',
    pol: [],
    nonce: nonce(),
    exp: NOW + 604_800,
    ...overrides,
  });

const invoke = (
  proofs: Uint8Array[],
  overrides: Partial<InvocationPayload> = {},
  invoker = agent,
) =>
  issueInvocation(invoker, {
    sub: owner.did,
    aud: service.did,
    cmd: '/pay/transfer',
    args: { amount: 5 },
    prf: proofs.map(computeCid),
    nonce: nonce(),
    exp: NOW + 60,
    ...overrides,
  });

const base64 = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64');
const vectors: Vector[] = [];

function add(
  id: string,
  description: string,
  invocation: Uint8Array,
  proofs: Uint8Array[],
  expected: ErrorCode | 'valid',
  extra: Partial<Vector> = {},
) {
  vectors.push({
    id,
    description,
    now: NOW,
    executor: service.did,
    invocation: base64(invocation),
    proofs: proofs.map(base64),
    ...extra,
    expected: expected === 'valid' ? { valid: true } : { valid: false, code: expected },
  });
}

async function build() {
  const root = await grant();

  // Accepted
  add('valid-001', 'one Ed25519 delegation', await invoke([root]), [root], 'valid');
  const p256 = await grant({ sub: ownerP256.did }, ownerP256);
  add(
    'valid-002',
    'one ES256 (P-256) delegation',
    await invoke([p256], { sub: ownerP256.did }),
    [p256],
    'valid',
  );
  const k256 = await grant({ sub: ownerK256.did }, ownerK256);
  add(
    'valid-003',
    'one ES256K (secp256k1) delegation',
    await invoke([k256], { sub: ownerK256.did }),
    [k256],
    'valid',
  );
  const child = await grant({ aud: subAgent.did, cmd: '/pay/transfer' }, agent);
  const chained = await invoke([root, child], {}, subAgent);
  add('valid-004', 'two delegations, root first', chained, [root, child], 'valid');
  add('valid-005', 'subject invokes its own capability', await invoke([], {}, owner), [], 'valid');
  const powerline = await grant({ aud: subAgent.did, sub: null }, agent);
  add(
    'valid-006',
    'powerline (null subject) as second link',
    await invoke([root, powerline], {}, subAgent),
    [root, powerline],
    'valid',
  );
  const limited = await grant({ pol: [['<=', '.amount', 10]] });
  add('valid-007', 'arguments satisfy the policy', await invoke([limited]), [limited], 'valid');
  const started = await grant({ nbf: NOW });
  add('valid-008', 'nbf equals the current time', await invoke([started]), [started], 'valid');
  const lastSecond = await grant({ exp: NOW });
  add(
    'valid-009',
    'exp equals the current time',
    await invoke([lastSecond]),
    [lastSecond],
    'valid',
  );

  // Rejected
  const expired = await grant({ exp: NOW - 1 });
  add('invalid-001', 'expired delegation', await invoke([expired]), [expired], 'EXPIRED');
  const future = await grant({ nbf: NOW + 1 });
  add(
    'invalid-002',
    'delegation not active yet',
    await invoke([future]),
    [future],
    'NOT_YET_VALID',
  );
  add(
    'invalid-003',
    'expired invocation',
    await invoke([root], { exp: NOW - 1 }),
    [root],
    'EXPIRED',
  );
  add('invalid-004', 'proof not available', await invoke([root]), [], 'UNAVAILABLE_PROOF');
  add(
    'invalid-005',
    'invoker is not the audience of the last proof',
    await invoke([root], {}, outsider),
    [root],
    'INVALID_AUDIENCE',
  );
  const unrelated = await grant({ aud: subAgent.did }, outsider);
  add(
    'invalid-006',
    'second proof issued by a stranger',
    await invoke([root, unrelated], {}, subAgent),
    [root, unrelated],
    'INVALID_AUDIENCE',
  );
  const otherSubject = await grant({ sub: outsider.did }, outsider);
  add(
    'invalid-007',
    'proof is about another subject',
    await invoke([otherSubject]),
    [otherSubject],
    'INVALID_SUBJECT',
  );
  const payroll = await grant({ cmd: '/pay' });
  add(
    'invalid-008',
    '/pay does not cover /payroll',
    await invoke([payroll], { cmd: '/payroll' }),
    [payroll],
    'COMMAND_NOT_COVERED',
  );
  add(
    'invalid-009',
    'arguments violate the policy',
    await invoke([limited], { args: { amount: 11 } }),
    [limited],
    'POLICY_VIOLATION',
  );
  const dropped = await grant({ aud: subAgent.did, pol: [] }, agent);
  add(
    'invalid-010',
    'child delegation omits the parent policy, which still applies',
    await invoke([limited, dropped], { args: { amount: 11 } }, subAgent),
    [limited, dropped],
    'POLICY_VIOLATION',
  );
  const nullRoot = await grant({ sub: null });
  add(
    'invalid-011',
    'powerline used as the root delegation',
    await invoke([nullRoot]),
    [nullRoot],
    'INVALID_CLAIM',
  );
  add(
    'invalid-012',
    'proofs listed leaf first instead of root first',
    await invoke([child, root], {}, subAgent),
    [child, root],
    'INVALID_AUDIENCE',
  );
  const [signature, body] = dagCbor.decode<[Uint8Array, Record<string, unknown>]>(
    await invoke([root]),
  );
  const broken = Uint8Array.from(signature);
  broken[0] = (broken[0] as number) ^ 1;
  add(
    'invalid-013',
    'altered invocation signature',
    dagCbor.encode([broken, body]),
    [root],
    'INVALID_SIGNATURE',
  );
  const [kSignature, kBody] = dagCbor.decode<[Uint8Array, unknown]>(k256);
  const order = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
  const s = order - BigInt(`0x${Buffer.from(kSignature.subarray(32)).toString('hex')}`);
  const highS = dagCbor.encode([
    Uint8Array.from([
      ...kSignature.subarray(0, 32),
      ...Buffer.from(s.toString(16).padStart(64, '0'), 'hex'),
    ]),
    kBody,
  ]);
  add(
    'invalid-014',
    'high-S secp256k1 signature on a proof',
    await invoke([highS], { sub: ownerK256.did }),
    [highS],
    'INVALID_SIGNATURE',
  );
  const mislabelled = { ...body, h: encodeVarsig('ES256K') };
  add(
    'invalid-015',
    'varsig header names another algorithm than the issuer key',
    dagCbor.encode([await agent.sign(dagCbor.encode(mislabelled)), mislabelled]),
    [root],
    'INVALID_SIGNATURE',
  );
  add(
    'invalid-016',
    'addressed to another executor',
    await invoke([root]),
    [root],
    'WRONG_EXECUTOR',
    {
      executor: outsider.did,
    },
  );
  add('invalid-017', 'revoked delegation', await invoke([root]), [root], 'REVOKED', {
    revoked: [computeCid(root).toString()],
  });

  // Contested
  const narrow = await grant({ cmd: '/pay/transfer' });
  const top = await grant({ aud: subAgent.did, sub: null, cmd: '/' }, agent);
  add(
    'contested-001',
    'powerline with a broader command than its parent',
    await invoke([narrow, top], {}, subAgent),
    [narrow, top],
    'valid',
    {
      contested:
        'The delegation spec draws this chain as valid (Powerline diagram), while the core spec says each delegation must restate or attenuate.',
    },
  );
  // Built by hand because the issuing API refuses to create it.
  const [, audBody] = dagCbor.decode<[Uint8Array, Record<string, object>]>(await invoke([root]));
  const redundantAud = {
    ...audBody,
    'ucan/inv@1.0.0': { ...audBody['ucan/inv@1.0.0'], aud: owner.did },
  };
  add(
    'contested-002',
    'aud is present and equal to sub',
    dagCbor.encode([await agent.sign(dagCbor.encode(redundantAud)), redundantAud]),
    [root],
    'MALFORMED',
    {
      executor: owner.did,
      contested:
        'The invocation spec says aud MUST be omitted in this case, but its own examples include it.',
    },
  );
  const negated = await grant({ pol: [['!=', '.memo', 'blocked']] });
  add(
    'contested-003',
    '"!=" on a missing top-level key',
    await invoke([negated]),
    [negated],
    'valid',
    {
      contested:
        'The delegation spec says a missing map key selects null, and also that an unresolved selector makes the statement false.',
    },
  );
}

await build();
const document = {
  format: 0,
  status: 'experimental, not endorsed by the UCAN Working Group',
  notice: 'All keys are public test keys. Never use them for anything of value.',
  encoding: 'Tokens are base64 of the DAG-CBOR envelope. Seeds are hex.',
  keys,
  vectors,
};
const text = `${JSON.stringify(document, null, 2)}\n`;
if (process.argv.includes('--check')) {
  if ((await readFile(OUTPUT, 'utf8')) !== text) {
    console.error('Test vectors are out of date. Run: npm run vectors:generate');
    process.exit(1);
  }
  console.log(`${vectors.length} vectors are up to date`);
} else {
  await writeFile(OUTPUT, text);
  console.log(`wrote ${vectors.length} vectors`);
}
