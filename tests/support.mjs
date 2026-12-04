// Small helpers shared by the tests.
import assert from 'node:assert/strict';

/** Same rule as vitest's toBeCloseTo: |actual − expected| < 10^−digits / 2. */
export function closeTo(actual, expected, digits = 2) {
    const delta = Math.abs(actual - expected);
    assert.ok(delta < 10 ** -digits / 2, `expected ${actual} to be close to ${expected} (±${10 ** -digits / 2})`);
}

/** Same rule as vitest's toMatchObject for flat objects: the listed keys must be equal. */
export function matchObject(actual, expected) {
    assert.deepEqual(Object.fromEntries(Object.keys(expected).map((k) => [k, actual[k]])), expected);
}
