import assert from 'node:assert/strict';
import test from 'node:test';
import { spreadLabels } from './overlay-labels';

test('labels far apart stay on their lines', () => {
  const offsets = spreadLabels([{ id: 'a', y: 100, lane: 'right' }, { id: 'b', y: 200, lane: 'right' }], 18, 500);
  assert.deepEqual([...offsets.entries()].sort(), [['a', 0], ['b', 0]]);
});

test('crowded labels stack upwards in price order, one lane at a time', () => {
  const offsets = spreadLabels([
    { id: 'tp', y: 100, lane: 'plan' },
    { id: 'entry', y: 104, lane: 'plan' },
    { id: 'sl', y: 108, lane: 'plan' },
    { id: 'position', y: 104, lane: 'right' },
  ], 18, 500);
  assert.equal(offsets.get('sl'), 0, 'the lowest label stays on its line');
  assert.equal(offsets.get('entry'), -14, 'the one above climbs above it');
  assert.equal(offsets.get('tp'), -28, 'the next climbs another step');
  assert.equal(offsets.get('position'), 0, 'another lane is not pushed');
});

test('a stack at the top edge moves down to stay on screen', () => {
  const offsets = spreadLabels([{ id: 'a', y: 2, lane: 'right' }, { id: 'b', y: 3, lane: 'right' }], 18, 500);
  assert.equal(3 + offsets.get('b')!, 27);
  assert.equal(2 + offsets.get('a')!, 9);
});

test('a pill near the bottom edge moves up to stay on screen', () => {
  const offsets = spreadLabels([{ id: 'a', y: 496, lane: 'right' }], 18, 500);
  assert.equal(496 + offsets.get('a')!, 491);
});

test('fills at the same price pile into one tight deck instead of a ladder', () => {
  const slots = ['a', 'b', 'c', 'd'].map((id) => ({ id, y: 300, lane: 'trades' }));
  const offsets = spreadLabels(slots, 26, 800, { step: 6, band: 12 });
  assert.deepEqual(['a', 'b', 'c', 'd'].map((id) => 300 + offsets.get(id)!), [300, 294, 288, 282]);
});

test('labels at different prices still keep the full row gap when piling is on', () => {
  const offsets = spreadLabels([{ id: 'low', y: 114, lane: 'trades' }, { id: 'high', y: 100, lane: 'trades' }], 26, 800, { step: 6, band: 12 });
  assert.equal(offsets.get('low'), 0, 'the lowest stays on its line');
  assert.equal(100 + offsets.get('high')!, 88, 'the one above moves a full 26px row up');
});

test('near prices within the band pile, prices outside it do not', () => {
  const offsets = spreadLabels([{ id: 'a', y: 200, lane: 'trades' }, { id: 'b', y: 190, lane: 'trades' }, { id: 'c', y: 100, lane: 'trades' }], 26, 800, { step: 6, band: 12 });
  assert.equal(200 + offsets.get('a')!, 200);
  assert.equal(190 + offsets.get('b')!, 190, 'already 10px above: no push needed');
  assert.equal(offsets.get('c'), 0, 'a far label stays on its line');
});

test('a pile at the top edge moves down as a block', () => {
  const offsets = spreadLabels([{ id: 'a', y: 4, lane: 'trades' }, { id: 'b', y: 4, lane: 'trades' }], 26, 800, { step: 6, band: 12 });
  assert.equal(4 + offsets.get('b')!, 13, 'the top of the deck never leaves the chart');
  assert.equal(4 + offsets.get('a')!, 19, 'the rest of the deck sits one step below it');
});
