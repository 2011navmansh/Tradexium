import test from 'node:test';
import assert from 'node:assert/strict';
import { sideForLevel } from './order-draft';

test('a target above the entry makes the trade a buy, below it a sell', () => {
  assert.equal(sideForLevel('tp', 120, 110), 'buy');
  assert.equal(sideForLevel('tp', 100, 110), 'sell');
});

test('a stop below the entry makes the trade a buy, above it a sell', () => {
  assert.equal(sideForLevel('sl', 100, 110), 'buy');
  assert.equal(sideForLevel('sl', 120, 110), 'sell');
});

test('without an entry price the level implies a buy', () => {
  assert.equal(sideForLevel('tp', 0, 0), 'buy');
});