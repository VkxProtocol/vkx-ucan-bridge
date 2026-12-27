import { describe, expect, it } from 'vitest';
import { matchesPolicy, parsePolicy } from '../src/index.ts';

const check = (args: unknown, ...policy: unknown[]) => matchesPolicy(parsePolicy(policy), args);

describe('selectors', () => {
  const args = { a: { b: [1, 2, 3] }, 'x y': 1, bytes: Uint8Array.of(214, 169, 193, 140) };

  it.each([
    ['.', args],
    ['.a.b', [1, 2, 3]],
    ['.a.b[0]', 1],
    ['.a.b[-1]', 3],
    ['.a.b[1:]', [2, 3]],
    ['.a.b[:-1]', [1, 2]],
    ['.a["b"][1]', 2],
    ['.["x y"]', 1],
    ['.bytes[3]', 140],
    ['.a[]', [[1, 2, 3]]],
    ['.missing', null],
    ['.a.b[99]?', null],
    ['.a.b[99]???', null],
  ])('%s resolves', (selector, expected) => {
    expect(check(args, ['==', selector, expected])).toBe(true);
  });

  it.each(['.a.b[99]', '.missing.deeper', '.a.b.c', '.bytes.length'])(
    '%s does not resolve, so both == and != are false',
    (selector) => {
      expect(check(args, ['==', selector, null])).toBe(false);
      expect(check(args, ['!=', selector, 1])).toBe(false);
    },
  );

  it('never reads inherited properties', () => {
    for (const key of ['constructor', '__proto__', 'toString']) {
      expect(check({}, ['==', `.${key}`, null])).toBe(true);
    }
  });

  it.each(['', 'a', '..a', '.a..b', '.a.', '.a[', '.a[x]', '.a[:]', '.a b', '.["a]', '.a.[0]'])(
    'rejects invalid selector %j',
    (selector) => {
      expect(() => parsePolicy([['==', selector, 1]])).toThrow(/selector/);
    },
  );
});

describe('statements', () => {
  it('returns false, without throwing, for operands of the wrong type', () => {
    expect(check({ a: 'text' }, ['<', '.a', 5])).toBe(false);
    expect(check({ a: 5 }, ['like', '.a', '*'])).toBe(false);
    expect(check({ a: 5 }, ['all', '.a', ['==', '.', 5]])).toBe(false);
  });

  it('compares large integers exactly', () => {
    expect(check({ a: 2n ** 60n }, ['<=', '.a', 2n ** 60n])).toBe(true);
    expect(check({ a: 2n ** 60n + 1n }, ['<=', '.a', 2n ** 60n])).toBe(false);
  });

  it.each([
    ['*@example.com', 'bob@example.com', true],
    ['*@example.com', 'bob@example.com.evil', false],
    ['a*a', 'a', false],
    ['a**b', 'ab', true],
    ['', '', true],
    ['', 'x', false],
    ['*', '', true],
    ['*ab*ab*', 'ab', false],
  ])('like %j on %j is %s', (pattern, text, expected) => {
    expect(check({ a: text }, ['like', '.a', pattern])).toBe(expected);
  });

  it('matches hostile patterns in reasonable time', () => {
    const started = performance.now();
    expect(check({ a: 'a'.repeat(20_000) }, ['like', '.a', `${'*a'.repeat(5_000)}*b`])).toBe(false);
    expect(performance.now() - started).toBeLessThan(1_000);
  });

  it.each([
    [[]],
    [['??', '.a', 1]],
    [['==', '.a']],
    [['==', '.a', 1, 2]],
    [['<', '.a', '1']],
    [['like', '.a', 1]],
    [['and', ['==', '.a', 1]]],
    ['=='],
  ])('rejects malformed statement %j', (statement) => {
    expect(() => parsePolicy([statement])).toThrow(/policy/);
  });

  it('rejects excessive nesting', () => {
    let statement: unknown = ['==', '.a', 1];
    for (let i = 0; i < 100; i++) statement = ['not', statement];
    expect(() => parsePolicy([statement])).toThrow(/deeply/);
  });
});
