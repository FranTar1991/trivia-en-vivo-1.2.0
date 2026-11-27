const assert = require('node:assert/strict');
const { test } = require('node:test');
const ScoringService = require('../src/scoring/ScoringService');
const RankingService = require('../src/ranking/RankingService');

test('correct answers receive the 100-point base score with no time remaining', () => {
  const scoring = new ScoringService();
  assert.equal(scoring.calculatePoints(true, 0, 20000), 100);
});

test('correct answers receive the existing rounded speed bonus, capped at 200 points', () => {
  const scoring = new ScoringService();
  assert.equal(scoring.calculatePoints(true, 9900, 20000), 150);
  assert.equal(scoring.calculatePoints(true, 20000, 20000), 200);
  assert.equal(scoring.calculatePoints(true, 25000, 20000), 200);
});

test('incorrect answers receive zero points', () => {
  const scoring = new ScoringService();
  assert.equal(scoring.calculatePoints(false, 20000, 20000), 0);
});

test('ranking returns players in descending points order', () => {
  const ranking = new RankingService();
  ranking.recordCorrectAnswer('low', 'Low', 100);
  ranking.recordCorrectAnswer('high', 'High', 200);
  ranking.recordCorrectAnswer('middle', 'Middle', 150);

  assert.deepEqual(ranking.getTop().map(player => player.id), ['high', 'middle', 'low']);
});

test('ranking updates an existing player score, name, and correct-answer count', () => {
  const ranking = new RankingService();
  ranking.recordCorrectAnswer('viewer-1', 'FirstName', 125);
  ranking.recordCorrectAnswer('viewer-1', 'UpdatedName', 175);

  assert.equal(ranking.size, 1);
  assert.deepEqual(ranking.getTop(), [{
    id: 'viewer-1',
    nombre: 'UpdatedName',
    puntos: 300,
    aciertos: 2
  }]);
});

test('ranking retains an optional avatar URL and leaves it absent when unavailable', () => {
  const ranking = new RankingService();
  ranking.recordCorrectAnswer('viewer-1', 'Player', 100, '/test-avatar.svg');
  ranking.recordCorrectAnswer('viewer-1', 'Player', 100);

  assert.equal(ranking.getTop()[0].avatar, '/test-avatar.svg');
  ranking.recordCorrectAnswer('viewer-2', 'No Avatar', 100);
  assert.equal(Object.hasOwn(ranking.getTop().find(player => player.id === 'viewer-2'), 'avatar'), false);
});

test('ranking keeps the configured top 20 entries', () => {
  const ranking = new RankingService();
  for (let i = 1; i <= 25; i++) {
    ranking.recordCorrectAnswer(`viewer-${i}`, `Player ${i}`, i * 10);
  }

  assert.equal(ranking.getTop().length, 20);
  assert.equal(ranking.getTop()[0].id, 'viewer-25');
  assert.equal(ranking.getTop()[19].id, 'viewer-6');
});

test('clearing ranking removes all players', () => {
  const ranking = new RankingService();
  ranking.recordCorrectAnswer('viewer-1', 'Player', 100);
  ranking.clear();

  assert.equal(ranking.size, 0);
  assert.deepEqual(ranking.getTop(), []);
});

test('ranking instances own independent player data', () => {
  const first = new RankingService();
  const second = new RankingService();
  first.recordCorrectAnswer('viewer-1', 'Player', 100);

  assert.equal(first.size, 1);
  assert.equal(second.size, 0);
  assert.deepEqual(second.getTop(), []);
});
