/* VUSAL — deterministic Tutor lesson content and rule drills.
 * This module is deliberately independent of the engine, DOM, storage, and
 * historical simulation records. Rules are labelled OBSERVED; coaching and
 * psychological strategies are labelled INFERENCE; unverified outcomes are
 * never presented as facts.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.VusalTutorLessons = factory();
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  var SNAKES = { 13: -1, 17: 14, 46: 27, 73: 63, 84: 68, 99: 1 };
  var LADDERS = { 14: 40, 21: 33, 28: 34, 57: 79, 62: 90 };
  var SEQUENCE = [3, 7, 13];
  var PRIVACY_NOTE = 'Lesson drills use public rules and, only where shown, the learner\'s own hand. No opponent hand, deck, undo history, or private prompt choice is inspected.';

  function source(artifact, locator, claimLabel) {
    return { artifact: artifact, locator: locator, claimLabel: claimLabel || 'OBSERVED' };
  }
  function engineSource(locator, claimLabel) { return source('engine.js', locator, claimLabel); }
  function lessonSource(locator, claimLabel) { return source('tutor_lessons.js', locator, claimLabel); }

  var BOARD_SOURCES = [engineSource('SNAKES and LADDERS constants'), engineSource('checkLanding')];
  var NEMO_SOURCES = [engineSource('doRoll Point Nemo drag and zero handling'), engineSource('lose')];
  var SEQUENCE_SOURCES = [engineSource('sequenceStep'), engineSource('checkLanding final-13 exception')];
  var CARD_SOURCES = [engineSource('instantBlocked and card resolution'), source('cards_data.js', 'card catalogue', 'OBSERVED')];

  // These are audit restrictions, not new game rules. They keep the first
  // lesson increment from giving advice on cards whose real-world outcome or
  // official-text interpretation is still pending.
  var CARD_RESTRICTIONS = {
    bc1: { reason: 'card_grade_U', message: 'BC1 has an unverified real-world table outcome.' },
    bc3: { reason: 'card_grade_U', message: 'BC3 has an unverified real-world table outcome.' },
    bc5: { reason: 'card_grade_U', message: 'BC5 has an unverified real-world table outcome.' },
    bc6: { reason: 'card_grade_U', message: 'BC6 has an unverified real-world table outcome.' },
    gc25: { reason: 'card_grade_U', message: 'GC25 has an unverified real-world table outcome.' },
    gc26: { reason: 'card_grade_U', message: 'GC26 has an unverified real-world table outcome.' },
    vc23: { reason: 'card_grade_U', message: 'VC23 has an unverified real-world table outcome.' },
    vc24: { reason: 'card_grade_U', message: 'VC24 has an unverified real-world table outcome.' },
    vc27: { reason: 'card_grade_U', message: 'VC27 has an unverified real-world table outcome.' },
    vc28: { reason: 'card_grade_U', message: 'VC28 has an unverified real-world table outcome.' },
    bc8: { reason: 'card_grade_A_ruling_pending', message: 'BC8 is ambiguous; an owner ruling is pending.' },
    gc14: { reason: 'card_grade_A_ruling_pending', message: 'GC14 is ambiguous; an owner ruling is pending.' },
    vc2: { reason: 'card_grade_A_ruling_pending', message: 'VC2 is ambiguous; an owner ruling is pending.' },
    vc3: { reason: 'card_grade_A_ruling_pending', message: 'VC3 is ambiguous; an owner ruling is pending.' },
    gc6: { reason: 'card_grade_D_ruling_pending', message: 'GC6 has an engine/text divergence; a product ruling is pending.' },
    gc20: { reason: 'card_grade_D_ruling_pending', message: 'GC20 has an engine/text divergence; a product ruling is pending.' },
    gc24: { reason: 'card_grade_D_ruling_pending', message: 'GC24 has an engine/text divergence; a product ruling is pending.' },
    vc32: { reason: 'card_grade_D_ruling_pending', message: 'VC32 has an engine/text divergence; a product ruling is pending.' }
  };

  var LESSONS = [
    {
      key: 'lesson1', title: 'Winning paths and board arithmetic', drillId: 'board-six-faces',
      text: 'Before rolling, map all six faces: landing tile, snake or ladder, even-tile draw, sequence step, and Point Nemo risk. Win by tile 100, a card win, last player standing, or 3 → 7 → 13 on separate turns. An overshoot past 100 stays in place unless GC33 applies; the engine does not use cfg.exactFinish to disable that movement rule.',
      evidence: 'OBSERVED', strategyLabel: 'INFERENCE', sources: BOARD_SOURCES.concat(SEQUENCE_SOURCES, [engineSource('doRoll exact-finish branch')])
    },
    {
      key: 'lesson2', title: 'Card economy and draws', drillId: 'card-hold-counterfactual',
      text: 'Even positive tiles normally enqueue one draw after landing resolution, including after a snake or ladder. Cards are resources: compare play now, hold for defence, and hold for a future line, including the cost of each choice. Do not teach “always play” or treat synthetic reference ratings as human truth.',
      evidence: 'INFERENCE', strategyLabel: 'INFERENCE', sources: CARD_SOURCES.concat([engineSource('checkLanding even-tile draw'), lessonSource('LESSONS.lesson2', 'INFERENCE')])
    },
    {
      key: 'lesson3', title: 'Snakes, ladders, and board risk', drillId: 'snake-risk',
      text: 'Snakes and ladders resolve once per landing and do not chain. From tile 10, roll 3 hits the snake at 13 unless the final sequence win applies; roll 4 takes the ladder at 14 to 40. GC8 and GC21 can change snake outcomes, so read the actual card and public state.',
      evidence: 'OBSERVED', strategyLabel: 'INFERENCE', sources: BOARD_SOURCES.concat([engineSource('checkLanding snake and ladder resolution')])
    },
    {
      key: 'lesson4', title: 'Point Nemo recovery', drillId: 'nemo-escape-zero',
      text: 'Point Nemo includes tile 0. In this engine the two-tile drag happens during roll resolution; the rules text describes turn start. From 0, the drag goes to −2 and a roll of 2 escapes to tile 1; rolls 3–6 overshoot to 0. At −7 the drag eliminates. Flag that timing distinction in table play.',
      evidence: 'OBSERVED', strategyLabel: 'INFERENCE', sources: NEMO_SOURCES.concat([lessonSource('LESSONS.lesson4 timing caveat', 'INFERENCE')])
    },
    {
      key: 'lesson5', title: 'Card timing and defence', drillId: 'defence-counterfactual',
      text: 'Compare play, hold, and counter-play. GC11 can counter an instant win, GC13 can prevent a loss while held, and VC25 can block instant results globally; holding a defence has a cost. No card-specific advice is given for U/A/D pending cards, and table outcomes remain unverified.',
      evidence: 'INFERENCE', strategyLabel: 'INFERENCE', sources: CARD_SOURCES.concat([lessonSource('LESSONS.lesson5 coaching boundary', 'INFERENCE')])
    },
    {
      key: 'lesson6', title: 'Information, process, and table conduct', drillId: 'public-ledger',
      text: 'Separate public knowledge, inference, and unknown hidden hands. Review decision process separately from outcome. Psychological and table-conduct ideas are coaching hypotheses, not measured VUSAL findings; keep table play respectful, consensual, and free of manipulation or collusion.',
      evidence: 'INFERENCE', strategyLabel: 'INFERENCE', sources: [lessonSource('LESSONS.lesson6', 'INFERENCE'), source('VUSAL Tutor Bot Strategies.md (supplied attachment)', 'Scope and evidence standard; Psychological and social strategies', 'INFERENCE')]
    }
  ];

  function choice(id, lessonKey, title, tile, question, options, correct, explanation, evidence, sources, extra) {
    var d = {
      id: id, lessonKey: lessonKey, title: title, tile: tile, assessment: true,
      question: question, instruction: question,
      options: options.map(function (option) { return { value: String(option[0]), label: option[1] }; }),
      correct: String(correct), explanation: explanation, evidence: evidence || 'OBSERVED', sources: sources || BOARD_SOURCES
    };
    if (extra) Object.keys(extra).forEach(function (key) { d[key] = extra[key]; });
    return d;
  }

  var DRILLS = [
    // Existing play drills remain available for compatibility with saved
    // tutor reviews and the original guided-tutorial flow.
    { id: 'exact-finish', lessonKey: 'lesson1', title: 'Exact finish', tile: 98, roll: 2,
      instruction: 'You are on tile 98 with a manual die. Roll 2 to reach tile 100.', evidence: 'OBSERVED', sources: [engineSource('doRoll exact-finish branch')] },
    { id: 'sequence-final', lessonKey: 'lesson1', title: 'Final sequence step', tile: 12, seq: 2, roll: 1,
      instruction: 'You have already reached 3 and 7. Roll 1 to land on 13 and complete the sequence.', evidence: 'OBSERVED', sources: SEQUENCE_SOURCES },
    { id: 'nemo-recovery', lessonKey: 'lesson4', title: 'Point Nemo recovery', tile: 0, roll: 2,
      instruction: 'You are on tile 0. Roll 2: Point Nemo drags you to −2, then the exact roll escapes to tile 1.', evidence: 'OBSERVED', sources: NEMO_SOURCES },
    { id: 'card-decision', lessonKey: 'lesson5', title: 'Instant card decision', tile: 50, roll: 1, hand: ['gc10'],
      instruction: 'You have GC10. Roll 1, then consider playing GC10 for an instant win unless GC11 or VC25 blocks it. This is a scenario to review, not a guarantee.', evidence: 'INFERENCE', sources: CARD_SOURCES },
    { id: 'snake-risk', lessonKey: 'lesson3', title: 'Snake risk', tile: 16, roll: 1,
      instruction: 'You are on tile 16. Roll 1 to see the snake at 17; GC8 or GC21 can change the outcome.', evidence: 'OBSERVED', sources: BOARD_SOURCES },
    { id: 'decision-review', lessonKey: 'lesson6', title: 'Decision review', tile: 50, roll: 1, hand: ['gc5'], botTile: 75,
      instruction: 'You have GC5 and a player ahead. Roll 1, then compare swapping places with that player or ending your turn. There is no guaranteed winning alternative.', evidence: 'INFERENCE', sources: CARD_SOURCES },

    // Interactive rule and reasoning drills. Correct answers are not included
    // in publicDrill output; checkDrillAnswer is the only answer-checking path.
    choice('board-six-faces', 'lesson1', 'Six-face map', 10,
      'From tile 10, which roll lands on the snake at 13?',
      [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5'], ['6', '6']], '3',
      'Correct: 10 + 3 = 13. With no final sequence win, the snake sends you to −1. Roll 4 instead takes the ladder at 14 to 40; the ladder landing at 40 is even, so a draw is enqueued.',
      'OBSERVED', BOARD_SOURCES),
    choice('endgame-winning-face', 'lesson1', 'Endgame winning face', 94,
      'From tile 94, which roll reaches tile 100 exactly?',
      [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5'], ['6', '6']], '6',
      'Correct: 94 + 6 = 100. Roll 5 lands on 99 and the snake sends you to tile 1.',
      'OBSERVED', [engineSource('doRoll exact-finish branch'), engineSource('SNAKES')]),
    choice('endgame-snake-face', 'lesson1', 'Endgame snake face', 98,
      'From tile 98, which roll hits the snake at 99?',
      [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5'], ['6', '6']], '1',
      'Correct: 98 + 1 = 99, then the snake sends you to tile 1. Roll 2 reaches 100 exactly.',
      'OBSERVED', [engineSource('doRoll exact-finish branch'), engineSource('SNAKES')]),
    choice('nemo-escape-zero', 'lesson4', 'Escape from tile 0', 0,
      'From tile 0, after the engine’s two-tile drag, which roll escapes to tile 1?',
      [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5'], ['6', '6']], '2',
      'Correct: 0 is dragged to −2, then 2 reaches zero exactly and escapes to tile 1. Rolls 3–6 overshoot to tile 0.',
      'OBSERVED', NEMO_SOURCES),
    choice('nemo-no-single-escape', 'lesson4', 'Nemo survival arithmetic', -5,
      'From tile −5, can any single d6 face escape directly to tile 1?',
      [['yes-6', 'Yes, roll 6'], ['no', 'No; the drag to −7 leaves every face negative'], ['yes-1', 'Yes, roll 1']], 'no',
      'Correct: the drag takes −5 to −7, and −7 + any d6 face is still negative. Recovery needs a later turn or a card; at −7 on a later turn, the drag eliminates.',
      'OBSERVED', NEMO_SOURCES),
    choice('sequence-one-step', 'lesson1', 'One sequence step per turn', 3,
      'After advancing to 3, can an extra roll landing on 7 complete the second step in the same turn?',
      [['yes', 'Yes, extra rolls compress the sequence'], ['no', 'No; only one sequence step is allowed per turn'], ['maybe', 'Only when manual dice are on']], 'no',
      'Correct: sequenceStep records the turn and rejects a second step in that same turn. The final 13 is a separate exception to snake resolution, not to the one-step rule.',
      'OBSERVED', SEQUENCE_SOURCES, { seq: 1, seqTurn: 0 }),
    choice('public-ledger', 'lesson6', 'Public information ledger', 50,
      'No one has publicly played GC11. What can you conclude?',
      [['none', 'No one holds GC11'], ['unknown', 'Only that it has not been publicly played; hidden hands remain unknown'], ['all', 'Everyone must hold GC11'], ['safe', 'GC11 cannot affect the game']], 'unknown',
      'Correct: absence of a public play is not proof of absence from a hidden hand. Keep known, inferred, and unknown entries separate.',
      'INFERENCE', [lessonSource('public-information ledger', 'INFERENCE'), engineSource('view seat filtering', 'OBSERVED')]),
    choice('process-review', 'lesson6', 'Process over outcome', 50,
      'A sound decision had an unlucky roll. What should review separate?',
      [['outcome', 'Judge only the final result'], ['process', 'Separate decision quality from outcome'], ['blame', 'Call the decision a blunder automatically']], 'process',
      'Correct: a good process can have a bad result, and a lucky result can hide a poor process. This is a coaching principle, not a measured psychological finding.',
      'INFERENCE', [lessonSource('process-over-outcome review', 'INFERENCE')]),
    choice('table-conduct', 'lesson6', 'Respectful table play', 50,
      'A table card asks for an insult. What is the respectful response?',
      [['humiliate', 'Humiliate the other player'], ['sensitive', 'Target sensitive personal traits'], ['boundary', 'Set a boundary and choose consensual, non-demeaning wording'], ['collude', 'Arrange kingmaking that excludes the table']], 'boundary',
      'Correct: table-call outcomes are not objectively verified by the engine. Use consent, boundaries, and repair rather than harassment, manipulation, or collusion.',
      'INFERENCE', [lessonSource('respectful table conduct', 'INFERENCE'), source('VUSAL Tutor Bot Strategies.md (supplied attachment)', 'Card and table strategies; Legitimate strategies and boundaries', 'INFERENCE')]),
    choice('card-hold-counterfactual', 'lesson2', 'Play versus hold', 50,
      'What should a play-versus-hold review include?',
      [['always', 'Always play the card immediately'], ['counterfactual', 'A counterfactual cost for each line'], ['winrate', 'Only the final win rate']], 'counterfactual',
      'Correct: compare playing now, holding for defence, and holding for a future line. The reference policy is heuristic, not proof that one line is correct.',
      'INFERENCE', CARD_SOURCES.concat([lessonSource('card economy counterfactual', 'INFERENCE')])),
    choice('defence-counterfactual', 'lesson5', 'Defence has a cost', 50,
      'Why might GC11 be worth holding rather than spending immediately?',
      [['counter', 'It can counter an instant win, although holding still has a cost'], ['guarantee', 'It guarantees you will win'], ['hidden', 'It reveals every opponent hand']], 'counter',
      'Correct: GC11 can counter an instant win under the implemented rules. That does not make holding automatic insurance or reveal hidden information.',
      'OBSERVED', CARD_SOURCES)
  ];

  function drillById(id) {
    var wanted = String(id || '');
    return DRILLS.filter(function (d) { return d.id === wanted; })[0] || null;
  }
  function lessonByKey(key) {
    var wanted = String(key || '');
    return LESSONS.filter(function (l) { return l.key === wanted; })[0] || null;
  }
  function publicLesson(lesson) {
    if (!lesson) return null;
    return { key: lesson.key, number: Number(String(lesson.key).replace('lesson', '')) || 1,
      title: lesson.title, text: lesson.text, drillId: lesson.drillId || null,
      evidence: lesson.evidence, strategyLabel: lesson.strategyLabel || null,
      sources: (lesson.sources || []).map(function (s) { return source(s.artifact, s.locator, s.claimLabel); }) };
  }
  function publicDrill(drill) {
    if (typeof drill === 'string') drill = drillById(drill);
    if (!drill) return null;
    return { id: drill.id, lessonKey: drill.lessonKey, title: drill.title,
      tile: drill.tile == null ? null : Number(drill.tile), seq: drill.seq == null ? null : Number(drill.seq),
      assessment: !!drill.assessment, question: drill.question || drill.instruction || '',
      instruction: drill.instruction || drill.question || '', options: (drill.options || []).map(function (o) {
        return { value: String(o.value), label: String(o.label) };
      }), evidence: drill.evidence || 'OBSERVED', sources: (drill.sources || []).map(function (s) {
        return source(s.artifact, s.locator, s.claimLabel);
      }), privacy: PRIVACY_NOTE };
  }
  function publicDrills() { return DRILLS.map(publicDrill); }
  function checkDrillAnswer(id, value) {
    var drill = drillById(id);
    if (!drill || !drill.assessment) return { correct: null, feedback: 'This is a guided play drill; use its manual-roll instruction.', evidence: drill ? drill.evidence : 'UNVERIFIED', sources: drill ? drill.sources : [] };
    var selected = String(value == null ? '' : value);
    var correct = selected === String(drill.correct);
    return { correct: correct, selected: selected,
      feedback: correct ? drill.explanation : 'Not quite. Re-read the question and try again.',
      explanation: correct ? drill.explanation : '', evidence: drill.evidence, sources: drill.sources };
  }
  function cardRestriction(id) {
    return CARD_RESTRICTIONS[String(id || '').toLowerCase()] || null;
  }
  function isRestrictedCard(id) { return !!cardRestriction(id); }

  function integer(value) { var n = Number(value); return isFinite(n) && Math.floor(n) === n ? n : null; }
  function baseOutcome(startTile, roll) {
    return { startTile: startTile, roll: roll, target: null, landing: null, finalTile: startTile,
      events: [], draw: false, win: false, winPath: null, eliminated: false, overshoot: false,
      sequenceStep: null };
  }
  function nemoOutcome(startTile, roll) {
    var out = baseOutcome(startTile, roll), dragged = startTile - 2;
    out.dragged = Math.max(-9, dragged);
    out.events.push('nemo_drag');
    if (dragged <= -9) {
      out.finalTile = -9; out.eliminated = true; out.events.push('eliminated'); return out;
    }
    var t = dragged + roll;
    out.target = t;
    if (t === 0) {
      out.finalTile = 1; out.escaped = true; out.events.push('nemo_out'); return out;
    }
    if (t > 0) { out.finalTile = 0; out.overshoot = true; out.events.push('overshoot_zero'); return out; }
    out.finalTile = t;
    if (t <= -9) { out.eliminated = true; out.events.push('eliminated'); }
    return out;
  }
  function boardOutcome(startTile, roll, options) {
    options = options || {};
    if (startTile <= 0) return nemoOutcome(startTile, roll);
    var out = baseOutcome(startTile, roll), target = startTile + roll;
    out.target = target; out.landing = target; out.finalTile = target;
    var seq = options.seq == null ? 0 : Number(options.seq);
    var sequenceWin = options.sequenceWin !== false;
    if (target > 100) {
      if (options.gc33) {
        out.finalTile = 100; out.win = true; out.winPath = 'tile 100'; out.events.push('gc33', 'win');
      } else { out.finalTile = startTile; out.overshoot = true; out.events.push('exact_miss'); }
      return out;
    }
    var t = target;
    // The final sequence step wins before the snake at 13 is resolved.
    if (t === 13 && seq === 2 && sequenceWin) {
      out.finalTile = 13; out.sequenceStep = 3; out.win = true; out.winPath = '3 → 7 → 13'; out.events.push('sequence_win');
      return out;
    }
    if (SNAKES[t] != null) { out.finalTile = SNAKES[t]; out.events.push('snake'); }
    else if (LADDERS[t] != null) { out.finalTile = LADDERS[t]; out.events.push('ladder'); }
    if (out.finalTile <= -9) { out.eliminated = true; out.events.push('eliminated'); return out; }
    if (out.finalTile >= 100) { out.win = true; out.winPath = 'tile 100'; out.events.push('win'); return out; }
    var wanted = sequenceWin && seq < 3 ? SEQUENCE[seq] : null;
    if (wanted != null && out.finalTile === wanted && !options.sequenceAlreadyAdvanced) {
      out.sequenceStep = seq + 1; out.events.push('sequence_step');
      if (out.sequenceStep === 3) { out.win = true; out.winPath = '3 → 7 → 13'; out.events.push('sequence_win'); return out; }
    }
    if (out.finalTile > 0 && out.finalTile % 2 === 0) { out.draw = true; out.events.push('draw'); }
    return out;
  }
  function boardOutcomes(startTile, options) {
    startTile = integer(startTile);
    if (startTile == null) return [];
    var out = [];
    for (var roll = 1; roll <= 6; roll++) out.push(boardOutcome(startTile, roll, options || {}));
    return out;
  }
  function nemoTable() {
    var rows = [];
    for (var tile = 0; tile >= -7; tile--) rows.push({ tile: tile, outcomes: boardOutcomes(tile) });
    return rows;
  }

  return {
    SNAKES: SNAKES, LADDERS: LADDERS, SEQUENCE: SEQUENCE, LESSONS: LESSONS, DRILLS: DRILLS,
    PRIVACY_NOTE: PRIVACY_NOTE, CARD_RESTRICTIONS: CARD_RESTRICTIONS,
    lessonByKey: lessonByKey, drillById: drillById, publicLesson: publicLesson,
    publicDrill: publicDrill, publicDrills: publicDrills, checkDrillAnswer: checkDrillAnswer,
    cardRestriction: cardRestriction, isRestrictedCard: isRestrictedCard,
    boardOutcome: boardOutcome, boardOutcomes: boardOutcomes, nemoOutcome: nemoOutcome, nemoTable: nemoTable
  };
});
