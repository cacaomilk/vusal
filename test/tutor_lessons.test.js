'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var Engine = require('../engine.js');
var Lessons = require('../tutor_lessons.js');
var Coach = require('../tutor_coach.js');

function engineOutcome(tile, roll, seq, sequenceWin) {
  var state = Engine.newGame({ players: 2, manualDice: true, exactFinish: true,
    sequenceWin: sequenceWin, practiceBot: true, tutorMode: true });
  Engine.apply(state, { type: 'START' });
  Object.assign(state, { turnIndex: 0, turnCount: 0, round: 1, rolledThisTurn: false,
    canEndTurn: false, banners: [], queue: [], reveal: null, prompt: null,
    lastElimination: null, gameover: false, winner: null, endReason: '', deck: [] });
  var player = state.players[0];
  player.tile = tile; player.seq = seq || 0; player.seqTurn = -1; player.history = [tile];
  player.alive = true; player.hand = [];
  player.status = { skipTurns: 0, skipUntilRound: 0, needSix: false, nextCardType: null,
    alphabeticalUntilRound: 0, extraRolls: 0, badImmuneRolls: 0,
    nextCardGiveToNext: false, curseTile: null };
  Engine.apply(state, { type: 'ROLL', value: roll, seat: 0 });
  return {
    tile: player.tile, win: !!state.gameover && state.winner === 0,
    eliminated: !player.alive, seq: player.seq,
    draw: (state.queue || []).some(function (q) { return q.t === 'draw'; }) ||
      !!state.reveal || state.log.some(function (l) { return /deck is empty/i.test(l.text); })
  };
}

test('tile 10 maps all six faces, including the ladder draw', function () {
  var outcomes = Lessons.boardOutcomes(10);
  assert.deepEqual(outcomes.map(function (o) { return o.finalTile; }), [11, 12, -1, 40, 15, 16]);
  assert.deepEqual(outcomes.map(function (o) { return o.draw; }), [false, true, false, true, false, true]);
  assert.equal(outcomes[2].events.includes('snake'), true);
  assert.equal(outcomes[3].events.includes('ladder'), true);
});

test('endgame winning and snake faces are distinct', function () {
  assert.equal(Lessons.boardOutcome(94, 6).win, true);
  assert.equal(Lessons.boardOutcome(94, 6).finalTile, 100);
  assert.equal(Lessons.boardOutcome(94, 5).finalTile, 1);
  assert.equal(Lessons.boardOutcome(98, 1).finalTile, 1);
  assert.equal(Lessons.boardOutcome(98, 2).win, true);
  assert.equal(Lessons.boardOutcome(98, 3).finalTile, 98);
  assert.equal(Lessons.boardOutcome(98, 3).overshoot, true);
});

test('Point Nemo arithmetic follows the engine drag', function () {
  assert.deepEqual(Lessons.boardOutcomes(0).map(function (o) { return o.finalTile; }), [-1, 1, 0, 0, 0, 0]);
  assert.deepEqual(Lessons.boardOutcomes(-5).map(function (o) { return o.finalTile; }), [-6, -5, -4, -3, -2, -1]);
  assert.equal(Lessons.boardOutcomes(-7).every(function (o) { return o.eliminated; }), true);
  assert.equal(Lessons.boardOutcome(0, 2).escaped, true);
  assert.equal(Lessons.boardOutcome(0, 3).overshoot, true);
});

test('base rule mapper agrees with the engine across the board', function () {
  var checked = 0;
  [true, false].forEach(function (sequenceWin) {
    [0, 1, 2, 3].forEach(function (seq) {
      for (var tile = -7; tile <= 99; tile++) {
        for (var roll = 1; roll <= 6; roll++) {
          var expected = engineOutcome(tile, roll, seq, sequenceWin);
          var actual = Lessons.boardOutcome(tile, roll, { seq: seq, sequenceWin: sequenceWin });
          assert.equal(actual.finalTile, expected.tile, 'tile ' + tile + ' roll ' + roll + ' seq ' + seq);
          assert.equal(actual.win, expected.win, 'win tile ' + tile + ' roll ' + roll + ' seq ' + seq);
          assert.equal(actual.eliminated, expected.eliminated, 'elimination tile ' + tile + ' roll ' + roll);
          assert.equal(actual.sequenceStep == null ? seq : actual.sequenceStep, expected.seq, 'sequence tile ' + tile + ' roll ' + roll);
          assert.equal(actual.draw, expected.draw, 'draw tile ' + tile + ' roll ' + roll + ' seq ' + seq);
          checked++;
        }
      }
    });
  });
  assert.equal(checked, 5136);
});

test('final 13 wins before its snake; same-turn extra roll cannot advance twice', function () {
  var finalDrill = Coach.createDrill(Engine, 'sequence-final');
  Engine.apply(finalDrill.state, { type: 'ROLL', value: 1, seat: 0 });
  assert.equal(finalDrill.state.gameover, true);
  assert.equal(finalDrill.state.winner, 0);
  assert.equal(finalDrill.state.players[0].seq, 3);

  var extraDrill = Coach.createDrill(Engine, 'sequence-one-step');
  Engine.apply(extraDrill.state, { type: 'ROLL', value: 4, seat: 0 });
  assert.equal(extraDrill.state.players[0].tile, 7);
  assert.equal(extraDrill.state.players[0].seq, 1);
});

test('public drills hide answer keys and retain evidence labels', function () {
  var publicDrill = Lessons.publicDrill('board-six-faces');
  assert.equal(Object.prototype.hasOwnProperty.call(publicDrill, 'correct'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(publicDrill, 'explanation'), false);
  assert.equal(publicDrill.assessment, true);
  assert.equal(publicDrill.sources.every(function (s) {
    return ['OBSERVED', 'HEURISTIC', 'INFERENCE', 'UNVERIFIED'].includes(s.claimLabel);
  }), true);
  assert.equal(Lessons.checkDrillAnswer('board-six-faces', '2').correct, false);
  assert.equal(Lessons.checkDrillAnswer('board-six-faces', '3').correct, true);
  assert.match(Lessons.checkDrillAnswer('board-six-faces', '3').feedback, /10 \+ 3 = 13/);
});

test('restricted card advice is fail-closed for U/A/D cards', function () {
  var expected = ['bc1', 'bc3', 'bc5', 'bc6', 'gc25', 'gc26', 'vc23', 'vc24', 'vc27', 'vc28',
    'bc8', 'gc14', 'vc2', 'vc3', 'gc6', 'gc20', 'gc24', 'vc32'];
  expected.forEach(function (id) {
    assert.equal(Lessons.isRestrictedCard(id), true, id);
    assert.ok(Lessons.cardRestriction(id).reason, id);
  });
  assert.equal(Lessons.isRestrictedCard('gc10'), false);
  assert.equal(Lessons.isRestrictedCard('gc11'), false);
});

test('assessment guidance does not recommend a move', function () {
  var drill = Coach.createDrill(Engine, 'board-six-faces');
  var guidance = Coach.guidance(drill.state, 0, { drill: { id: 'board-six-faces' } });
  assert.equal(guidance.move, null);
  assert.equal(guidance.canRecommend, false);
  assert.equal(guidance.drill.assessment, true);
});
