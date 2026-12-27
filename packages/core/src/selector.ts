import { AuthorizationError } from './errors.ts';

export type Segment = { optional: boolean } & (
  | { kind: 'field'; key: string }
  | { kind: 'index'; index: number }
  | { kind: 'slice'; start: number | undefined; end: number | undefined }
  | { kind: 'values' }
);

/** Marks a selector that did not resolve. Distinct from a resolved `null`. */
export const UNRESOLVED = Symbol('unresolved');

const FIELD = /\.([A-Za-z_][A-Za-z0-9_]*)/y;
const QUOTED = /\[("(?:[^"\\]|\\.)*")\]/y;
const INDEX = /\[(-?\d{1,15})\]/y;
const SLICE = /\[(-?\d{1,15})?:(-?\d{1,15})?\]/y;
const VALUES = /\[\]/y;
const OPTIONAL = /\?*/y;

export function parseSelector(source: string): Segment[] {
  const fail = (): never => {
    throw new AuthorizationError('MALFORMED', `invalid selector ${JSON.stringify(source)}`);
  };
  if (!source.startsWith('.')) return fail();
  if (source === '.') return [];

  const segments: Segment[] = [];
  let position = source[1] === '[' ? 1 : 0;
  const take = (pattern: RegExp): RegExpExecArray | null => {
    pattern.lastIndex = position;
    const match = pattern.exec(source);
    if (match) position = pattern.lastIndex;
    return match;
  };
  const unquote = (text: string): string => {
    try {
      return JSON.parse(text);
    } catch {
      return fail();
    }
  };
  const integer = (text: string | undefined): number | undefined =>
    text === undefined ? undefined : Number(text);

  const next = (): Segment => {
    const field = take(FIELD);
    if (field) return { kind: 'field', key: field[1] as string, optional: false };
    const quoted = take(QUOTED);
    if (quoted) return { kind: 'field', key: unquote(quoted[1] as string), optional: false };
    const index = take(INDEX);
    if (index) return { kind: 'index', index: Number(index[1]), optional: false };
    if (take(VALUES)) return { kind: 'values', optional: false };
    const slice = take(SLICE);
    if (slice && (slice[1] !== undefined || slice[2] !== undefined)) {
      return { kind: 'slice', start: integer(slice[1]), end: integer(slice[2]), optional: false };
    }
    return fail();
  };

  while (position < source.length) {
    const segment = next();
    segment.optional = (take(OPTIONAL)?.[0].length ?? 0) > 0;
    segments.push(segment);
  }
  return segments;
}

export function isMap(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object') return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function step(value: unknown, segment: Segment): unknown {
  switch (segment.kind) {
    case 'field':
      if (!isMap(value)) return UNRESOLVED;
      // Delegation spec, "Validation": a missing map key selects null. Own keys only.
      return Object.hasOwn(value, segment.key) ? value[segment.key] : null;
    case 'values':
      if (Array.isArray(value)) return value;
      return isMap(value) ? Object.values(value) : UNRESOLVED;
    case 'index': {
      if (!Array.isArray(value) && !(value instanceof Uint8Array)) return UNRESOLVED;
      const index = segment.index < 0 ? value.length + segment.index : segment.index;
      return index >= 0 && index < value.length ? value[index] : UNRESOLVED;
    }
    case 'slice':
      if (!Array.isArray(value) && !(value instanceof Uint8Array)) return UNRESOLVED;
      return value.slice(segment.start, segment.end);
  }
}

export function select(value: unknown, segments: readonly Segment[]): unknown {
  let current = value;
  for (const segment of segments) {
    const next = step(current, segment);
    if (next === UNRESOLVED && !segment.optional) return UNRESOLVED;
    current = next === UNRESOLVED ? null : next;
  }
  return current;
}
