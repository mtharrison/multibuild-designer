import { describe, expect, test } from 'bun:test';

describe('toolchain smoke test', () => {
  test('bun test runner executes cleanly', () => {
    expect(25 * 2).toBe(50);
  });
});
