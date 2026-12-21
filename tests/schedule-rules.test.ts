import test from 'node:test';
import assert from 'node:assert/strict';
import { getScheduleState } from '../lib/schedule-rules';

test('une séance vide est disponible et garde six places', () => {
  assert.deepEqual(getScheduleState('AVAILABLE', 0), { status: 'AVAILABLE', occupied: 0, remaining: 6, capacity: 6 });
});

test('une séance avec une à cinq candidates affiche les places restantes', () => {
  for (let occupied = 1; occupied <= 5; occupied++) {
    const state = getScheduleState('AVAILABLE', occupied);
    assert.equal(state.status, 'PLACES_AVAILABLE');
    assert.equal(state.remaining, 6 - occupied);
  }
});

test('la sixième candidate complète le créneau et aucune place négative ne s’affiche', () => {
  assert.deepEqual(getScheduleState('AVAILABLE', 6), { status: 'FULL', occupied: 6, remaining: 0, capacity: 6 });
  assert.deepEqual(getScheduleState('AVAILABLE', 7), { status: 'FULL', occupied: 7, remaining: 0, capacity: 6 });
});

test('annulation et fin de séance priment sur le compteur', () => {
  assert.equal(getScheduleState('CANCELLED', 0).status, 'CANCELLED');
  assert.equal(getScheduleState('COMPLETED', 2).status, 'COMPLETED');
});
