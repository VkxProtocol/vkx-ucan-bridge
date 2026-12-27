import { AuthorizationError } from './errors.ts';
import { isMap, parseSelector, type Segment, select, UNRESOLVED } from './selector.ts';

type Comparison = '==' | '!=' | '<' | '<=' | '>' | '>=';

export type Statement =
  | { op: Comparison; selector: Segment[]; value: unknown }
  | { op: 'like'; selector: Segment[]; pattern: (string | null)[] }
  | { op: 'and' | 'or'; statements: Statement[] }
  | { op: 'not'; statement: Statement }
  | { op: 'all' | 'any'; selector: Segment[]; statement: Statement };

const MAX_DEPTH = 32;

function malformed(message: string): never {
  throw new AuthorizationError('MALFORMED', `policy: ${message}`);
}

function isNumeric(value: unknown): value is number | bigint {
  return typeof value === 'bigint' || (typeof value === 'number' && !Number.isNaN(value));
}

/** Splits a glob into literals, with `null` standing for each unescaped `*`. */
function parsePattern(source: string): (string | null)[] {
  const parts: (string | null)[] = [];
  let literal = '';
  for (let i = 0; i < source.length; i++) {
    const char = source[i] as string;
    if (char === '\\' && source[i + 1] === '*') {
      literal += '*';
      i++;
    } else if (char === '*') {
      if (literal) parts.push(literal);
      if (parts.at(-1) !== null) parts.push(null);
      literal = '';
    } else {
      literal += char;
    }
  }
  if (literal) parts.push(literal);
  return parts;
}

/** Greedy left-to-right matching with no backtracking, so hostile patterns stay cheap. */
function matchPattern(parts: readonly (string | null)[], text: string): boolean {
  if (parts.length === 0) return text === '';
  let position = 0;
  let end = text.length;
  let from = 0;
  let to = parts.length;
  const first = parts[0];
  if (typeof first === 'string') {
    if (parts.length === 1) return text === first;
    if (!text.startsWith(first)) return false;
    position = first.length;
    from = 1;
  }
  const last = parts[to - 1];
  if (typeof last === 'string') {
    if (!text.endsWith(last)) return false;
    end -= last.length;
    to -= 1;
  }
  if (position > end) return false;
  for (const part of parts.slice(from, to)) {
    if (part === null) continue;
    const found = text.indexOf(part, position);
    if (found < 0 || found + part.length > end) return false;
    position = found + part.length;
  }
  return true;
}

function parseStatement(input: unknown, depth: number): Statement {
  if (depth > MAX_DEPTH) return malformed('nested too deeply');
  if (!Array.isArray(input)) return malformed('statement must be an array');
  const [op, ...rest] = input as [unknown, ...unknown[]];
  const arity = (count: number) => {
    if (rest.length !== count) malformed(`wrong number of arguments for ${String(op)}`);
  };
  const target = () => {
    if (typeof rest[0] !== 'string') return malformed('selector must be a string');
    return { selector: parseSelector(rest[0]) };
  };

  switch (op) {
    case '==':
    case '!=':
      arity(2);
      return { op, ...target(), value: rest[1] };
    case '<':
    case '<=':
    case '>':
    case '>=':
      arity(2);
      if (!isNumeric(rest[1])) return malformed(`${op} needs a number`);
      return { op, ...target(), value: rest[1] };
    case 'like':
      arity(2);
      if (typeof rest[1] !== 'string') return malformed('like needs a string pattern');
      return { op, ...target(), pattern: parsePattern(rest[1]) };
    case 'and':
    case 'or':
      arity(1);
      if (!Array.isArray(rest[0])) return malformed(`${op} needs an array`);
      return { op, statements: rest[0].map((inner) => parseStatement(inner, depth + 1)) };
    case 'not':
      arity(1);
      return { op, statement: parseStatement(rest[0], depth + 1) };
    case 'all':
    case 'any':
      arity(2);
      return { op, ...target(), statement: parseStatement(rest[1], depth + 1) };
    default:
      return malformed('unknown operator');
  }
}

export function parsePolicy(input: unknown): Statement[] {
  if (!Array.isArray(input)) return malformed('must be an array');
  return input.map((statement) => parseStatement(statement, 0));
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (isNumeric(a) && isNumeric(b)) return !(a < b) && !(a > b);
  if (a === b) return true;
  if (a instanceof Uint8Array && b instanceof Uint8Array) {
    return a.length === b.length && a.every((byte, i) => byte === b[i]);
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, i) => deepEqual(item, b[i]));
  }
  if (isMap(a) && isMap(b)) {
    const keys = Object.keys(a);
    return (
      keys.length === Object.keys(b).length &&
      keys.every((key) => Object.hasOwn(b, key) && deepEqual(a[key], b[key]))
    );
  }
  // CIDs are the only remaining IPLD kind with structure.
  const link = a as { equals?: unknown } | null;
  return typeof link?.equals === 'function' && link.equals(b) === true;
}

function evaluate(statement: Statement, args: unknown): boolean {
  switch (statement.op) {
    case 'and':
      return statement.statements.every((inner) => evaluate(inner, args));
    case 'or':
      return (
        statement.statements.length === 0 ||
        statement.statements.some((inner) => evaluate(inner, args))
      );
    case 'not':
      return !evaluate(statement.statement, args);
  }
  const value = select(args, statement.selector);
  if (value === UNRESOLVED) return false;
  switch (statement.op) {
    case '==':
      return deepEqual(value, statement.value);
    case '!=':
      return !deepEqual(value, statement.value);
    case 'like':
      return typeof value === 'string' && matchPattern(statement.pattern, value);
    case 'all':
    case 'any': {
      const items = Array.isArray(value) ? value : isMap(value) ? Object.values(value) : null;
      if (!items) return false;
      const test = (item: unknown) => evaluate(statement.statement, item);
      return statement.op === 'all' ? items.every(test) : items.some(test);
    }
  }
  const bound = statement.value;
  if (!isNumeric(value) || !isNumeric(bound)) return false;
  switch (statement.op) {
    case '<':
      return value < bound;
    case '<=':
      return value <= bound;
    case '>':
      return value > bound;
    case '>=':
      return value >= bound;
  }
}

export function matchesPolicy(policy: readonly Statement[], args: unknown): boolean {
  return policy.every((statement) => evaluate(statement, args));
}
