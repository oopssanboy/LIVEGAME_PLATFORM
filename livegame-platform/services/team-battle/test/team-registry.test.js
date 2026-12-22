import test from 'node:test';
import assert from 'node:assert/strict';
import { TeamRegistry } from '../src/domain/team-registry.js';

test('each viewer joins only once; repeated join cannot switch their team', () => {
  const teams = new TeamRegistry();
  const first = teams.join('u1', 'An', 'blue');
  const repeated = teams.join('u1', 'An', 'red');
  assert.equal(first.team, 'blue');
  assert.equal(repeated.joined, false);
  assert.equal(repeated.team, 'blue');
  assert.deepEqual(teams.counts(), { blue: 1, red: 0 });
});

test('unassigned viewers are balanced; a tie alternates sides', () => {
  const teams = new TeamRegistry();
  assert.equal(teams.join('u1', 'A').team, 'blue');
  assert.equal(teams.join('u2', 'B').team, 'red');
  assert.equal(teams.join('u3', 'C').team, 'blue');
  assert.equal(teams.join('u4', 'D').team, 'red');
  assert.deepEqual(teams.counts(), { blue: 2, red: 2 });
});
