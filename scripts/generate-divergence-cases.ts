/**
 * Generates interoperability/test-vectors/divergence.json: tokens in the pre-1.0.0 formats that go-ucan and
 * rs-ucan read at the pinned commits. Each group changes one thing, so a different verdict has one cause.
 * `expected` records what the library did, not what the specification requires.
 * With --check it only compares, and fails when the committed file is out of date.
 */
import { readFile, writeFile } from 'node:fs/promises';
import * as dagCbor from '@ipld/dag-cbor';
import {
  computeCid,
  createLocalSigner,
  encodeVarsig,
  type SignatureAlgorithm,
} from '@vkx-ucan-bridge/core';

const OUTPUT = new URL('../interoperability/test-vectors/divergence.json', import.meta.url);

type Library = 'go-ucan' | 'rs-ucan';
type Fields = Record<string, unknown>;
type Verdict = 'accept' | { rejectWith: string };

interface Case {
  id: string;
  library: Library;
  item: string;
  description: string;
  invocation: string;
  proofs: string[];
  expected: Verdict;
}

function key(byte: number, algorithm: SignatureAlgorithm = 'Ed25519') {
  const signer = createLocalSigner(algorithm, new Uint8Array(32).fill(byte));
  return { did: signer.did, sign: signer.sign.bind(signer), header: encodeVarsig(algorithm) };
}
type Key = ReturnType<typeof key>;

const owner = key(0x11);
const agent = key(0x22);
const subAgent = key(0x33);
const service = key(0x44);
const outsider = key(0x55);
const ownerP256 = key(0x66, 'ES256');

let counter = 0;
const nonce = () => Uint8Array.from(Buffer.from(String(counter++).padStart(12, '0')));
const base64 = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64');
const cases: Case[] = [];

/** rs-ucan signs the payload alone. The specification and go-ucan sign the header and tag as well. */
async function seal(library: Library, signer: Key, tag: string, payload: Fields) {
  const body = { h: signer.header, [tag]: payload };
  const signed = library === 'rs-ucan' ? payload : body;
  return dagCbor.encode([await signer.sign(dagCbor.encode(signed)), body]);
}

const without = (fields: Fields, name: string) =>
  Object.fromEntries(Object.entries(fields).filter(([field]) => field !== name));

function writer(library: Library) {
  const rust = library === 'rs-ucan';
  const extra = rust ? { meta: {} } : {};
  const wrap = (args: Fields) =>
    Object.fromEntries(
      Object.entries(args).map(([name, value]) => [
        name,
        typeof value === 'string' ? { String: value } : { Integer: value },
      ]),
    );
  const grant = (signer: Key, overrides: Fields = {}, tag = 'ucan/dlg@1.0.0-rc.1') =>
    seal(library, signer, tag, {
      iss: signer.did,
      aud: agent.did,
      sub: owner.did,
      cmd: '/pay',
      pol: [],
      nonce: nonce(),
      exp: null,
      ...extra,
      ...overrides,
    });
  const payload = (signer: Key, proofs: Uint8Array[], args: Fields = { amount: 5 }): Fields => ({
    iss: signer.did,
    ...(rust ? { aud: service.did, arg: wrap(args) } : { args }),
    sub: owner.did,
    cmd: '/pay/transfer',
    prf: proofs.map(computeCid),
    nonce: nonce(),
    exp: null,
    ...extra,
  });
  const add = async (
    item: string,
    name: string,
    description: string,
    signer: Key,
    fields: Fields,
    proofs: Uint8Array[],
    expected: Verdict,
  ) =>
    cases.push({
      id: `${library}/${item}/${name}`,
      library,
      item,
      description,
      invocation: base64(await seal(library, signer, 'ucan/inv@1.0.0-rc.1', fields)),
      proofs: proofs.map(base64),
      expected,
    });
  return { grant, payload, add };
}

async function common(library: Library) {
  const go = library === 'go-ucan';
  const { grant, payload, add } = writer(library);
  const chain = {
    rejectWith: go ? "proof chain doesn't connect" : 'invalid proof issuer chain',
  };
  const root = await grant(owner);

  await add(
    'control',
    'one-link',
    'one delegation',
    agent,
    payload(agent, [root]),
    [root],
    'accept',
  );
  await add(
    'control',
    'wrong-invoker',
    'invoker is not the audience of the delegation',
    outsider,
    payload(outsider, [root]),
    [root],
    chain,
  );

  const child = await grant(agent, { aud: subAgent.did, cmd: '/pay/transfer' });
  for (const [name, proofs, accepted] of [
    ['root-first', [root, child], !go],
    ['leaf-first', [child, root], go],
  ] as const) {
    await add(
      'D1',
      name,
      `two delegations, ${name.replace('-', ' ')}`,
      subAgent,
      payload(subAgent, [...proofs]),
      [...proofs],
      accepted ? 'accept' : chain,
    );
  }

  await add(
    'D2',
    'self-issued',
    'subject invokes its own capability with no proof',
    owner,
    payload(owner, []),
    [],
    go ? { rejectWith: 'at least one delegation must be provided' } : 'accept',
  );

  const unresolved = { rejectWith: go ? 'policy is not satisfied' : 'Key not found' };
  for (const [name, statement, args, expected] of [
    ['not-equal-present', ['!=', '.memo', 'blocked'], { memo: 'ok' }, 'accept'],
    ['not-equal-missing', ['!=', '.memo', 'blocked'], {}, unresolved],
    ['negated-equal-missing', ['not', ['==', '.memo', 'blocked']], {}, unresolved],
    ['not-equal-optional-missing', ['!=', '.memo?', 'blocked'], {}, 'accept'],
  ] as [string, unknown[], Fields, Verdict][]) {
    const proof = await grant(owner, { pol: [statement] });
    await add(
      'D4',
      name,
      `${JSON.stringify(statement)} against ${JSON.stringify(args)}`,
      agent,
      payload(agent, [proof], args),
      [proof],
      expected,
    );
  }

  for (const [name, amount] of [
    ['2^53-1', 2n ** 53n - 1n],
    ['2^53', 2n ** 53n],
  ] as const) {
    const expected = go && amount === 2n ** 53n ? { rejectWith: 'exceeds safe bounds' } : 'accept';
    const limited = await grant(owner, { pol: [['<=', '.amount', amount]] });
    await add(
      'G5',
      `argument-${name}`,
      `argument equal to ${name}`,
      agent,
      payload(agent, [root], { amount }),
      [root],
      expected,
    );
    await add(
      'G5',
      `policy-${name}`,
      `policy limit equal to ${name}`,
      agent,
      payload(agent, [limited]),
      [limited],
      expected,
    );
  }
  return { grant, payload, add, root };
}

async function build() {
  const go = await common('go-ucan');
  const released = await go.grant(owner, {}, 'ucan/dlg@1.0.0');
  await go.add(
    'D6',
    'released-tag',
    'the accepted control with the tag ucan/dlg@1.0.0 on its delegation',
    agent,
    go.payload(agent, [released]),
    [released],
    { rejectWith: "data doesn't match the expected type" },
  );
  for (const [name, header, expected] of [
    ['p256-sha2-256', '3401ec0180241271', 'accept'],
    ['header-written-by-rs-ucan', '3401ec0181241571', { rejectWith: 'failed to verify' }],
  ] as [string, string, Verdict][]) {
    const signer = { ...ownerP256, header: Uint8Array.from(Buffer.from(header, 'hex')) };
    const proof = await go.grant(signer, { sub: ownerP256.did });
    const fields = { ...go.payload(agent, [proof]), sub: ownerP256.did };
    await go.add(
      'D3',
      name,
      `P-256 delegation, header ${header}`,
      agent,
      fields,
      [proof],
      expected,
    );
  }

  const rust = await common('rs-ucan');
  const base = rust.payload(agent, [rust.root]);
  for (const [name, description, fields, rejectWith] of [
    ['args-name', 'arguments under "args"', { ...without(base, 'arg'), args: base.arg }, '`arg`'],
    ['plain-arguments', 'argument written as 5', { ...base, arg: { amount: 5 } }, 'TypeMismatch'],
    ['no-audience', 'optional "aud" left out', without(base, 'aud'), '`aud`'],
    ['no-meta', 'optional "meta" left out', without(base, 'meta'), '`meta`'],
  ] as [string, string, Fields, string][]) {
    await rust.add('D7', name, description, agent, fields, [rust.root], { rejectWith });
  }
}

await build();
const document = {
  format: 0,
  status: 'records observed behaviour, not endorsed by the UCAN Working Group',
  notice: 'All keys are public test keys. Never use them for anything of value.',
  encoding: 'Tokens are base64 of the DAG-CBOR envelope. None has a time limit.',
  libraries: {
    'go-ucan': '46ec5c698dec427af6823ee9337b203163538299',
    'rs-ucan': '59ff9b9c8479b41072688d36709eb762ac9d8ecd',
  },
  cases,
};
const text = `${JSON.stringify(document, null, 2)}\n`;
if (process.argv.includes('--check')) {
  if ((await readFile(OUTPUT, 'utf8')) !== text) {
    console.error('Divergence cases are out of date. Run: npm run vectors:generate');
    process.exit(1);
  }
  console.log(`${cases.length} divergence cases are up to date`);
} else {
  await writeFile(OUTPUT, text);
  console.log(`Wrote ${cases.length} divergence cases`);
}
