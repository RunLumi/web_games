import assert from 'node:assert/strict';
import { test } from 'node:test';
import { longestPart, widestPart } from '../src/lib/game/word-size.ts';

test('only the longest part that cannot wrap counts', () => {
  assert.equal(longestPart('ice cream'), 5);
  assert.equal(longestPart('merry-go-round'), 5);
  assert.equal(widestPart('motor bike'), 5);
  assert.equal(longestPart(''), 0);
  assert.equal(widestPart(''), 0);
});

test('marks above a letter take no width, vowel signs beside it do', () => {
  assert.equal(longestPart('e\u0301te\u0301'), 3);
  assert.equal(widestPart('e\u0301te\u0301'), 3);
  assert.equal(longestPart('गाय'), 2);
  assert.equal(widestPart('गाय'), 3);
});

test('letters of wide scripts count one and a half', () => {
  assert.equal(longestPart('ヘリコプター'), 6);
  assert.equal(widestPart('ヘリコプター'), 9);
});
