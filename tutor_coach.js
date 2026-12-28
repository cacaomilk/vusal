/* VUSAL — rule-based tutor coaching and privacy-safe online review sessions.
 * The coach never needs the deck, another player's hand, or a private prompt.
 * It is shared by the browser and the standalone server; it has no DOM or storage
 * dependency. Online review payloads are deliberately whitelisted.
 */
(function (root, factory) {
  var lessons = root.VusalTutorLessons || null;
  if (typeof module === 'object' && module.exports && typeof require === 'function') {
    try { lessons = require('./tutor_lessons.js'); } catch (e) { lessons = null; }
    module.exports = factory(lessons);
  } else root.VusalTutorCoach = factory(lessons);
})(typeof self !== 'undefined' ? self : globalThis, function (Lessons) {
  'use strict';

  var PRIVACY_NOTE = 'Public match view only. No other player\'s hand, deck, or private prompt choice is included.';
  var LEGACY_LESSONS = [
    { key: 'lesson1', title: 'Winning paths', text: 'Reach tile 100, or land on 3, then 7, then 13 on separate turns. Check the exact roll before you roll.', drillId: 'exact-finish' },
    { key: 'lesson2', title: 'Cards and draws', text: 'Even-numbered tiles normally draw a card. Bad cards resolve immediately; Good cards usually stay in your hand.', drillId: 'card-decision' },
    { key: 'lesson3', title: 'Snakes and ladders', text: 'Snakes move you backward and ladders move you forward. They do not chain unless a card says otherwise.', drillId: 'snake-risk' },
    { key: 'lesson4', title: 'Point Nemo recovery', text: 'At the start of a turn on tile 0 or below, Point Nemo drags you back two tiles. Calculate the exact roll needed to escape onto tile 1.', drillId: 'nemo-recovery' },
    { key: 'lesson5', title: 'Card timing', text: 'Ongoing and passive cards remain in your hand. Other playable cards resolve when you play them; avoid spending a card without a reason.', drillId: 'card-decision' },
    { key: 'lesson6', title: 'Review decisions', text: 'Use the public log to review rolls, movement, cards, and the exact reason a game ended. A review signal is a question, not proof of a mistake.', drillId: 'decision-review' }
  ];
  var LEGACY_DRILLS = [
    { id: 'exact-finish', lessonKey: 'lesson1', title: 'Exact finish', tile: 98, roll: 2,
      instruction: 'You are on tile 98 with a manual die. Roll 2 to reach tile 100.' },
    { id: 'sequence-final', lessonKey: 'lesson1', title: 'Final sequence step', tile: 12, seq: 2, roll: 1,
      instruction: 'You have already reached 3 and 7. Roll 1 to land on 13 and complete the sequence.' },
    { id: 'nemo-recovery', lessonKey: 'lesson4', title: 'Point Nemo recovery', tile: 0, roll: 2,
      instruction: 'You are on tile 0. Roll 2: Point Nemo drags you to −2, then the exact roll escapes to tile 1.' },
    { id: 'card-decision', lessonKey: 'lesson5', title: 'Instant card decision', tile: 50, roll: 1, hand: ['gc10'],
      instruction: 'You have GC10. Roll 1, then play GC10 for an instant win unless GC11 blocks it.' },
    { id: 'snake-risk', lessonKey: 'lesson3', title: 'Snake risk', tile: 16, roll: 1,
      instruction: 'You are on tile 16. Roll 1 to see the snake at 17; GC8 or GC21 can change the outcome.' },
    { id: 'decision-review', lessonKey: 'lesson6', title: 'Decision review', tile: 50, roll: 1, hand: ['gc5'], botTile: 75,
      instruction: 'You have GC5 and a player ahead. Roll 1, then compare swapping places with that player or ending your turn. There is no guaranteed winning alternative.' }
  ];
  // The standalone lesson module supplies the expanded curriculum and
  // interactive drills. The legacy arrays keep older embeds functional if the
  // optional module was not loaded.
  var LESSONS = Lessons ? Lessons.LESSONS : LEGACY_LESSONS;
  var DRILLS = Lessons ? Lessons.DRILLS : LEGACY_DRILLS;

  /* The original catalog also contains answer-checking exercises for saved
   * reviews.  The learner-facing drill flow uses these bounded, playable
   * scenarios instead.  Keeping the two views separate preserves the old
   * publicDrill/checkDrillAnswer API without showing a quiz as a drill. */
  var SCENARIO_OVERRIDES = {
    'exact-finish': { tile: 98, roll: 2, completeOn: 'roll',
      instruction: 'You are on tile 98. Reach tile 100 with one manual-die roll; watch what an overshoot does.',
      feedback: 'Exact finish: the winning face lands on 100. An overshoot stays on 98, so check the face before rolling next time.' },
    'sequence-final': { tile: 12, seq: 2, roll: 1, completeOn: 'roll',
      instruction: 'You have already reached 3 and 7. Choose a roll to attempt the separate final step onto 13.',
      feedback: 'The final 13 is checked before its snake. Keep the three sequence steps on separate turns.' },
    'nemo-recovery': { tile: 0, roll: 2, completeOn: 'roll',
      instruction: 'You are on tile 0. Point Nemo will drag you back two tiles; choose a roll to escape onto tile 1.',
      feedback: 'Point Nemo recovery: count the two-tile drag, then find the exact face that lands on zero.' },
    'card-decision': { tile: 50, roll: 1, completeOn: 'decision',
      instruction: 'You have GC10 after rolling. Play it for an immediate result, or end the turn and compare the counter-play risk.',
      feedback: 'Card timing: GC10 can win immediately, but another player may hold GC11 or VC25. Compare the benefit with the risk.' },
    'snake-risk': { tile: 16, roll: 1, completeOn: 'roll',
      instruction: 'You are on tile 16. Choose a face and watch the snake at 17 resolve without chaining.',
      feedback: 'Snake risk: the landing resolves once. Compare the other faces before choosing the next roll.' },
    'decision-review': { tile: 50, roll: 1, hand: ['gc5'], botTile: 75, completeOn: 'decision',
      instruction: 'You have GC5 and a player ahead. Roll, then choose a public swap target or end the turn; there is no guaranteed winning alternative.',
      feedback: 'Decision review: compare the visible swap with holding the card. Separate the process from the final result.' },
    'board-six-faces': { tile: 10, roll: 3, completeOn: 'roll',
      instruction: 'You are on tile 10. Choose a face to test its landing, board effect, and draw. Replay after the result to map all six faces; the review lists the full map.',
      feedback: 'Six-face map from 10: 1 → 11; 2 → 12 and draw; 3 → snake at 13 to −1; 4 → ladder at 14 to 40 and draw; 5 → 15; 6 → 16 and draw.' },
    'endgame-winning-face': { tile: 94, roll: 6, completeOn: 'roll',
      instruction: 'You are on tile 94. Choose a face to reach the exact finish at 100.',
      feedback: 'Endgame arithmetic: 94 + 6 reaches 100 exactly; 94 + 5 lands on the snake at 99.' },
    'endgame-snake-face': { tile: 98, roll: 1, completeOn: 'roll',
      instruction: 'You are on tile 98. Choose a face and watch the difference between the snake at 99 and the finish at 100.',
      feedback: 'Endgame risk: 98 + 1 hits the snake at 99 and sends you to 1; 98 + 2 wins at 100.' },
    'nemo-escape-zero': { tile: 0, roll: 2, completeOn: 'roll',
      instruction: 'You are on tile 0. During roll resolution Point Nemo drags you to −2; choose the face that reaches zero and escapes to tile 1.',
      feedback: 'Nemo arithmetic: the drag takes 0 to −2; rolling 2 lands on zero and escapes to tile 1.' },
    'nemo-no-single-escape': { tile: -5, roll: 6, completeOn: 'roll',
      instruction: 'You are on tile −5. Choose a face and see why no single d6 face can escape directly to tile 1.',
      feedback: 'Nemo survival: the drag takes −5 to −7. Every d6 face remains negative, so recovery needs a later turn or a card.' },
    'sequence-one-step': { tile: 3, seq: 1, seqTurn: 0, roll: 4, completeOn: 'roll',
      instruction: 'You reached 3 earlier this turn and now have seq 1. Roll toward 7 and test the one-sequence-step-per-turn rule.',
      feedback: 'Sequence timing: only one sequence step is allowed per turn. The final 13 is a separate winning check, not an extra step.' },
    'public-ledger': { tile: 50, roll: 1, hand: ['gc5'], botTile: 75, completeOn: 'decision',
      instruction: 'A player ahead is visible, but their hand is hidden. Roll with GC5, then make a public target choice or hold it.',
      feedback: 'Public ledger: a public play or visible position is known; a hidden hand remains unknown. Do not treat absence of a play as proof.' },
    'process-review': { tile: 94, roll: 5, completeOn: 'roll',
      instruction: 'You are on tile 94. Choose a face, then review the decision separately from the outcome it produced.',
      feedback: 'Process over outcome: a sound decision can have an unlucky result. Name the cue you used before judging the result.' },
    'table-conduct': { tile: 50, roll: 1, hand: ['bc1'], setupPlayCard: 'bc1', completeOn: 'answer',
      instruction: 'BC1 has created a real table call. Make the forecast decision respectfully; the table, not Tutor Bot, decides the outcome.',
      feedback: 'Table conduct: use consent, boundaries, and a non-demeaning choice. The engine does not verify the real-world forecast.' },
    'card-hold-counterfactual': { tile: 5, roll: 1, deck: ['gc1'], completeOn: 'decision',
      instruction: 'Roll from tile 5. An even landing draws the fixed GC1 card; after reading it, play or hold it and compare both lines. Replay to test another face.',
      feedback: 'Play versus hold: GC1 moves you forward three. Compare spending it now with keeping it for defence or a later line.' },
    'defence-counterfactual': { tile: 50, roll: 1, hand: ['gc10'], botHand: ['gc11'], completeOn: 'decision',
      instruction: 'You have GC10 and the other player may hold GC11. Roll, then compare playing the instant win with holding back.',
      feedback: 'Defence has a cost: GC11 can counter GC10, but holding it also gives up another line. Compare the counterfactual choices.' }
  };

  function playableDrill(drill) {
    var raw = typeof drill === 'string' ? drillById(drill) : (drill && drill.definition ? drill.definition : drill);
    if (!raw || !raw.id) return null;
    var base = drillById(raw.id) || raw;
    var override = SCENARIO_OVERRIDES[base.id] || {};
    var out = Object.assign({}, base, override);
    out.assessment = false;
    out.scenario = true;
    out.sourceAssessment = !!base.assessment;
    out.completeOn = override.completeOn || base.completeOn ||
      (base.id === 'card-decision' || base.id === 'decision-review' ? 'decision' : 'roll');
    out.instruction = override.instruction || base.instruction || base.question || 'Play this public scenario.';
    out.feedback = override.feedback || base.explanation || 'Review the public situation and choose one thing to try differently.';
    return out;
  }
  function publicScenarioDrill(drill) {
    var def = playableDrill(drill);
    if (!def) return null;
    return { id: def.id, lessonKey: def.lessonKey, title: def.title, tile: def.tile == null ? null : Number(def.tile),
      seq: def.seq == null ? null : Number(def.seq), assessment: false, scenario: true,
      question: def.instruction, instruction: def.instruction, evidence: def.evidence || 'OBSERVED',
      sources: (def.sources || []).map(function (s) { return { artifact: String(s.artifact || ''), locator: String(s.locator || ''), claimLabel: s.claimLabel || 'OBSERVED' }; }),
      privacy: PRIVACY_NOTE };
  }

  function number(value, fallback) { var n = Number(value); return isFinite(n) ? n : (fallback || 0); }
  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function makeId() { return 'coach-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8); }
  function player(state, seat) { return state && state.players ? state.players[seat] : null; }
  function nameOf(state, seat) { var p = player(state, seat); return p ? (p.name || ('Player ' + (seat + 1))) : 'Player ' + (seat + 1); }
  function configKey(state) {
    var cfg = state && state.cfg ? state.cfg : {};
    return JSON.stringify({ exactFinish: cfg.exactFinish !== false, sequenceWin: cfg.sequenceWin !== false, online: !!cfg.online });
  }
  function lessonByKey(key) {
    return LESSONS.filter(function (l) { return l.key === key; })[0] || null;
  }
  function drillById(id) {
    return DRILLS.filter(function (d) { return d.id === id; })[0] || null;
  }
  function publicLesson(lesson) {
    if (!lesson) return null;
    if (Lessons && Lessons.publicLesson) return Lessons.publicLesson(lesson);
    return { key: lesson.key, number: Number(lesson.key.replace('lesson', '')) || 1,
      title: lesson.title, text: lesson.text, drillId: lesson.drillId || null,
      evidence: lesson.evidence || 'OBSERVED', strategyLabel: lesson.strategyLabel || null,
      sources: lesson.sources || [] };
  }
  function publicDrill(drill) {
    if (!drill) return null;
    if (Lessons && Lessons.publicDrill) return Lessons.publicDrill(drill);
    return { id: drill.id, lessonKey: drill.lessonKey, title: drill.title,
      assessment: !!drill.assessment, question: drill.question || drill.instruction || '',
      instruction: drill.instruction || '', options: drill.options || [],
      evidence: drill.evidence || 'OBSERVED', sources: drill.sources || [], privacy: PRIVACY_NOTE };
  }
  function publicDrills() { return DRILLS.map(publicScenarioDrill).filter(function (d) { return !!d; }); }
  function checkDrillAnswer(id, value) {
    if (Lessons && Lessons.checkDrillAnswer) return Lessons.checkDrillAnswer(id, value);
    var drill = drillById(id);
    if (!drill || !drill.assessment) return { correct: null, feedback: 'This is a guided play drill.', evidence: 'UNVERIFIED', sources: [] };
    var correct = String(value == null ? '' : value) === String(drill.correct);
    return { correct: correct, selected: String(value == null ? '' : value),
      feedback: correct ? drill.explanation : 'Not quite. Re-read the question and try again.',
      explanation: correct ? drill.explanation : '', evidence: drill.evidence, sources: drill.sources || [] };
  }
  function safeCard(card) {
    if (!card) return null;
    return { uid: card.uid, id: String(card.id || ''), type: card.type || null,
      text: card.text || '', sticky: !!card.sticky, playable: card.playable !== false, passive: !!card.passive };
  }
  function safeMilestone(m) {
    if (!m || typeof m !== 'object') return null;
    var out = { type: String(m.type || ''), n: number(m.n, 0), pid: m.pid == null ? null : Number(m.pid),
      round: number(m.round, 0), turnCount: number(m.turnCount, 0) };
    ['from', 'to', 'tile', 'step', 'raw', 'die', 'target'].forEach(function (key) {
      if (m[key] != null && isFinite(Number(m[key]))) out[key] = Number(m[key]);
    });
    // Card IDs and hand/deck data are intentionally not copied into review
    // sessions. Elimination reasons are public match explanations.
    if (m.reason) out.reason = String(m.reason).replace(/\s*\[[0-9]+\]/g, '');
    return out;
  }
  var PUBLIC_WATCH_MILESTONES = {
    roll: true, snake: true, ladder: true, nemo_in: true, nemo_out: true,
    exact_miss: true, seq: true, sequence_win: true, win: true
  };
  function publicMilestones(state) {
    // Online clients receive engine.view(), which deliberately removes raw
    // milestones. Keep only the public events needed by the lesson watch.
    // In particular, do not forward cardId, reason, hand, deck, prompt, or
    // choice payloads from the server-side state.
    return ((state && state.milestones) || []).map(function (m) {
      if (!m || !PUBLIC_WATCH_MILESTONES[m.type]) return null;
      var out = { type: String(m.type), pid: m.pid == null ? null : Number(m.pid), n: number(m.n, 0) };
      ['round', 'turnCount', 'from', 'to', 'tile', 'step', 'raw', 'die', 'fromTile', 'target'].forEach(function (key) {
        if (m[key] != null && isFinite(Number(m[key]))) out[key] = Number(m[key]);
      });
      return out;
    }).filter(function (m) { return !!m; });
  }
  function isPrivatePrompt(prompt) {
    if (!prompt) return false;
    var data = prompt.data || {};
    return prompt.kind === 'cards' || !!prompt.peek || !!(data && (Array.isArray(data.cards) || data.card));
  }
  function safePrompt(prompt, seat) {
    if (!prompt || Number(prompt.forPid) !== Number(seat)) return null;
    var data = prompt.data || {};
    var privateOptions = isPrivatePrompt(prompt);
    var out = { forPid: Number(seat), title: String(prompt.title || 'Decision'), cardId: prompt.cardId || null,
      kind: String(prompt.kind || 'options'), privateOptions: privateOptions, options: [] };
    if (!privateOptions) {
      out.options = (prompt.options || []).map(function (o) {
        return { label: String(o.label || o.value || ''), value: o.value, disabled: !!o.disabled };
      });
      out.op = data && data.op ? String(data.op) : '';
    }
    return out;
  }

  // This snapshot is transient. Only the opted-in seat's own hand is present;
  // session persistence uses recordAction/summarize, which never store it.
  function capture(state, seat) {
    if (!state || !state.players || !state.players[seat]) return null;
    seat = Number(seat);
    var me = state.players[seat];
    var logNumbers = (state.log || []).map(function (l) { return number(l.n, 0); }).filter(function (n) { return n > 0; });
    var milestones = (state.milestones || []).map(safeMilestone).filter(function (m) { return !!m; });
    var firstBanner = state.banners && state.banners.length ? state.banners[0] : null;
    var le = state.lastElimination;
    return {
      version: number(state.version, 0), phase: state.phase || '', gameover: !!state.gameover,
      winner: state.winner == null ? null : Number(state.winner), endReason: String(state.endReason || ''),
      roomClosed: !!state.roomClosed, round: number(state.round, 1), turnCount: number(state.turnCount, 0),
      turnIndex: Number(state.turnIndex), rolledThisTurn: !!state.rolledThisTurn, canEndTurn: !!state.canEndTurn,
      lastDieRaw: state.lastDieRaw == null ? null : Number(state.lastDieRaw), lastDie: state.lastDie == null ? null : Number(state.lastDie),
      cfg: { exactFinish: !state.cfg || state.cfg.exactFinish !== false, sequenceWin: !state.cfg || state.cfg.sequenceWin !== false,
        manualDice: !!(state.cfg && state.cfg.manualDice), online: !!(state.cfg && state.cfg.online),
        practiceBot: !!(state.cfg && state.cfg.practiceBot), tutorMode: !!(state.cfg && state.cfg.tutorMode) },
      players: state.players.map(function (p, i) {
        return { i: i, name: p.name || ('Player ' + (i + 1)), tile: number(p.tile, 0), alive: p.alive !== false,
          seq: number(p.seq, 0), handCount: i === seat && p.hand ? p.hand.length : number(p.handCount, p.hand ? p.hand.length : 0),
          hand: i === seat && p.hand ? p.hand.map(safeCard) : [] };
      }),
      logNumbers: logNumbers, lastLogN: logNumbers.length ? logNumbers[logNumbers.length - 1] : 0,
      milestones: milestones, prompt: safePrompt(state.prompt, seat),
      reveal: state.reveal && (Number(state.reveal.pid) === seat || state.reveal.public) ? {
        pid: Number(state.reveal.pid), public: !!state.reveal.public, count: (state.reveal.cards || [1]).length
      } : null,
      banner: firstBanner ? { count: state.banners.length, pendingPids: (firstBanner.pendingPids || []).map(Number) } : null,
      lastElimination: le ? { pid: Number(le.pid), name: String(le.name || nameOf(state, le.pid)), reason: String(le.reason || ''),
        tile: number(le.tile, 0), handCount: number(le.handCount, 0) } : null,
      me: { tile: number(me.tile, 0), seq: number(me.seq, 0), alive: me.alive !== false }
    };
  }

  function createSession(state, seat, options) {
    seat = Number(seat);
    options = options || {};
    var snap = capture(state, seat);
    var onlineObservation = !!options.online;
    var baseline = onlineObservation && snap ? snap.lastLogN : null;
    return { gameId: makeId(), seat: seat, enabled: true, configKey: configKey(state),
      events: [], milestones: onlineObservation ? [] : (snap ? snap.milestones : []),
      logNumbers: snap ? snap.logNumbers.slice() : [],
      lastLogN: snap ? snap.lastLogN : 0, startLogN: baseline,
      createdAt: Date.now(), summary: null };
  }
  function milestoneKey(m) { return [m.n, m.type, m.pid, m.from, m.to, m.tile, m.step].join('|'); }
  function addMilestones(session, list) {
    var seen = {};
    (session.milestones || []).forEach(function (m) { seen[milestoneKey(m)] = true; });
    (list || []).forEach(function (m) {
      var clean = safeMilestone(m);
      if (!clean) return;
      var key = milestoneKey(clean);
      if (!seen[key]) { session.milestones.push(clean); seen[key] = true; }
    });
  }
  function sanitizeEvent(event) {
    if (!event || !event.type) return null;
    var out = { type: String(event.type) };
    ['pid', 'round', 'turnCount', 'logN', 'raw', 'die', 'fromTile', 'toTile', 'eligibleCount'].forEach(function (key) {
      if (event[key] != null && isFinite(Number(event[key]))) out[key] = Number(event[key]);
    });
    ['cardId', 'prompt', 'chosen'].forEach(function (key) {
      if (event[key] != null) out[key] = String(event[key]);
    });
    // Fail closed for legacy answer events that do not carry an explicit flag.
    out.privateOptions = !!event.privateOptions || (event.type === 'ANSWER' && event.privateOptions == null);
    if (out.privateOptions) {
      out.chosen = 'Private card choice (details omitted)';
      out.available = [];
      if (out.type === 'ANSWER') { out.prompt = 'Private card decision'; out.cardId = null; }
    } else if (Array.isArray(event.available)) out.available = event.available.map(function (x) { return String(x); });
    if (Array.isArray(event.cites)) out.cites = event.cites.map(Number).filter(function (n) { return isFinite(n); });
    return out;
  }
  function eligibleCount(p) {
    return p && p.hand ? p.hand.filter(function (c) { return !c.sticky && !c.passive && c.playable !== false; }).length : 0;
  }
  function recordAction(session, before, after, action) {
    if (!session || !session.enabled || !before || !after) return null;
    action = action || {};
    var observedMilestones = after.milestones || [];
    if (session.startLogN != null) observedMilestones = observedMilestones.filter(function (m) { return number(m.n, 0) > number(session.startLogN, 0); });
    addMilestones(session, observedMilestones);
    var previousLogN = number(before.lastLogN, session.lastLogN || 0);
    var newLogs = (after.logNumbers || []).filter(function (n) { return n > previousLogN; });
    session.logNumbers = (after.logNumbers || []).slice(-600);
    session.lastLogN = session.logNumbers.length ? session.logNumbers[session.logNumbers.length - 1] : previousLogN;
    var ownAction = action.type !== 'OBSERVE' && (action.seat == null || Number(action.seat) === Number(session.seat));
    var event = null;
    if (ownAction && action.type === 'ROLL') {
      var roll = (after.milestones || []).filter(function (m) { return m.type === 'roll' && Number(m.pid) === Number(session.seat); }).pop();
      if (roll) {
        var afterPlayer = player(after, session.seat);
        event = { type: 'ROLL', pid: session.seat, round: roll.round, turnCount: roll.turnCount,
          raw: roll.raw, die: roll.die, fromTile: roll.from, toTile: afterPlayer ? afterPlayer.tile : roll.from,
          logN: roll.n, cites: [roll.n] };
      }
    } else if (ownAction && action.type === 'PLAY_CARD') {
      var beforePlayer = player(before, session.seat);
      var card = beforePlayer && beforePlayer.hand ? beforePlayer.hand.filter(function (c) { return c.uid === action.uid; })[0] : null;
      if (card) event = { type: 'PLAY_CARD', pid: session.seat, round: before.round, turnCount: before.turnCount,
        cardId: card.id, logN: newLogs.length ? newLogs[newLogs.length - 1] : previousLogN,
        cites: newLogs.slice(-2) };
    } else if (ownAction && action.type === 'END_TURN' && before.canEndTurn &&
        (after.turnCount > before.turnCount || after.turnIndex !== before.turnIndex || after.gameover)) {
      event = { type: 'END_TURN', pid: session.seat, round: before.round, turnCount: before.turnCount,
        eligibleCount: eligibleCount(player(before, session.seat)), logN: newLogs.length ? newLogs[newLogs.length - 1] : previousLogN,
        cites: newLogs.slice(-2) };
    } else if (ownAction && action.type === 'ANSWER' && before.prompt && action.value != null) {
      var options = before.prompt.options || [];
      var chosen = options.filter(function (o) { return String(o.value) === String(action.value); })[0];
      event = { type: 'ANSWER', pid: session.seat, round: before.round, turnCount: before.turnCount,
        prompt: before.prompt.privateOptions ? 'Private card decision' : before.prompt.title,
        cardId: before.prompt.privateOptions ? null : before.prompt.cardId,
        chosen: before.prompt.privateOptions ? 'Private card choice (details omitted)' : (chosen ? chosen.label : String(action.value)),
        available: before.prompt.privateOptions ? [] : options.filter(function (o) { return !o.disabled; }).map(function (o) { return o.label; }),
        privateOptions: before.prompt.privateOptions, logN: newLogs.length ? newLogs[newLogs.length - 1] : previousLogN,
        cites: newLogs };
    }
    if (event) {
      event = sanitizeEvent(event);
      if (event) { session.events.push(event); session.events = session.events.slice(-500); }
    }
    if (after.gameover) session.summary = summarize(after, session);
    return event;
  }

  function countData(milestones, events, seat) {
    var out = { rolls: 0, snakes: 0, ladders: 0, nemoEntries: 0, nemoExits: 0, exactMisses: 0, cardPlays: 0, endTurnsWithPlayable: 0, answers: 0 };
    milestones.forEach(function (m) {
      if (seat != null && Number(m.pid) !== Number(seat)) return;
      if (m.type === 'roll') out.rolls++;
      else if (m.type === 'snake') out.snakes++;
      else if (m.type === 'ladder') out.ladders++;
      else if (m.type === 'nemo_in') out.nemoEntries++;
      else if (m.type === 'nemo_out') out.nemoExits++;
      else if (m.type === 'exact_miss') out.exactMisses++;
    });
    events.forEach(function (e) {
      if (seat != null && Number(e.pid) !== Number(seat)) return;
      if (e.type === 'PLAY_CARD') out.cardPlays++;
      else if (e.type === 'END_TURN' && e.eligibleCount > 0) out.endTurnsWithPlayable++;
      else if (e.type === 'ANSWER') out.answers++;
    });
    return out;
  }
  function resultFor(state) {
    var winner = state.winner == null ? null : Number(state.winner);
    var w = player(state, winner);
    var reason = String(state.endReason || ''), path = 'game over';
    if (state.roomClosed) path = 'closed room';
    else if (!w) path = /vc20/i.test(reason) ? 'no winner (VC20)' : 'no winner';
    else if (w.seq === 3 || /3 → 7 → 13/.test(reason)) path = '3 → 7 → 13';
    else if (/gc10/i.test(reason)) path = 'GC10 card win';
    else if (/vc34|vc35/i.test(reason)) path = 'VC34 + VC35 card win';
    else if (/last player standing/i.test(reason)) path = 'last player standing';
    else if (/tile 100|gc15|gc21/i.test(reason)) path = 'tile 100';
    else if (/eliminat|tile −9|landed on/i.test(reason)) path = 'elimination';
    return { winner: winner, winnerName: w ? w.name : null, reason: reason, path: path,
      headline: state.roomClosed ? 'ROOM CLOSED' : (w ? w.name + ' WINS' : 'NO ONE WINS') };
  }
  function citationNumbers(values, known) {
    var seen = {}, out = [];
    (values || []).forEach(function (n) {
      n = Number(n);
      if (known[n] && !seen[n]) { seen[n] = true; out.push(n); }
    });
    return out;
  }
  function signalFor(key, kind, title, text, cites, lesson, count, habitType, extra) {
    var signal = { key: key, kind: kind, title: title, text: text, cites: cites || [], lesson: lesson || 'lesson6', count: count || 1 };
    if (habitType) { signal.habitKey = key; signal.habitType = habitType; }
    if (extra) Object.keys(extra).forEach(function (k) { signal[k] = extra[k]; });
    return signal;
  }
  function buildSignals(state, snap, milestones, events, seat) {
    var signals = [], mine = milestones.filter(function (m) { return Number(m.pid) === Number(seat); });
    function add(key, kind, title, text, cites, lesson, count, habitType, extra) {
      var known = {};
      (snap.logNumbers || []).forEach(function (n) { known[n] = true; });
      signals.push(signalFor(key, kind, title, text, citationNumbers(cites, known), lesson, count, habitType, extra));
    }
    var misses = mine.filter(function (m) { return m.type === 'exact_miss'; });
    if (misses.length) add('exact_finish', 'review', 'Exact-finish awareness',
      'Exact-finish review: ' + misses.length + ' exact-finish miss' + (misses.length === 1 ? '' : 'es') + ' in this game. Review the exact-roll rule and GC33; this is a review situation, not a certain mistake.',
      misses.map(function (m) { return m.n; }), 'lesson1', misses.length, 'exact_finish');
    var nemoIn = mine.filter(function (m) { return m.type === 'nemo_in'; });
    var nemoOut = mine.filter(function (m) { return m.type === 'nemo_out'; });
    if (nemoIn.length) add('nemo_recovery', 'review', 'Point Nemo recovery',
      'Point Nemo recovery: ' + nemoIn.length + ' entr' + (nemoIn.length === 1 ? 'y' : 'ies') + ' in this game. Review the two-tile drag and exact roll needed to escape onto tile 1.',
      nemoIn.concat(nemoOut).map(function (m) { return m.n; }), 'lesson4', nemoIn.length, 'nemo_recovery');
    var seq = mine.filter(function (m) { return m.type === 'seq'; });
    if (seq.length) {
      var maxStep = seq.reduce(function (n, m) { return Math.max(n, number(m.step, 0)); }, 0);
      add('sequence_planning', 'review', 'Sequence planning',
        'Sequence planning: reached ' + maxStep + '/3 on the 3 → 7 → 13 sequence. Review the final 13 and the separate-turn rule.',
        seq.map(function (m) { return m.n; }), 'lesson1', seq.length, 'sequence_planning', { step: maxStep });
    }
    var endings = events.filter(function (e) { return e.type === 'END_TURN' && Number(e.pid) === Number(seat) && e.eligibleCount > 0; });
    if (endings.length) add('card_decision', 'review', 'Card-decision review',
      'Card decisions: ended ' + endings.length + ' turn' + (endings.length === 1 ? '' : 's') + ' with a playable card in hand. Review playing versus holding; this is a question, not a certain mistake.',
      endings.reduce(function (c, e) { return c.concat(e.cites || (e.logN != null ? [e.logN] : [])); }, []), 'lesson5', endings.length, 'card_decision');
    var answers = events.filter(function (e) { return e.type === 'ANSWER' && Number(e.pid) === Number(seat); });
    if (answers.length) {
      var decisions = answers.slice(-3).map(function (e) { return { prompt: e.prompt || 'Decision', chosen: e.chosen || '—', available: e.available || [] }; });
      add('prompt_decision', 'review', 'Decision review',
        'Decision review: ' + answers.length + ' prompt choice' + (answers.length === 1 ? '' : 's') + '. Compare the chosen and available options; no alternative is guaranteed to win.',
        answers.reduce(function (c, e) { return c.concat(e.cites || (e.logN != null ? [e.logN] : [])); }, []), 'lesson6', answers.length, 'prompt_decision', { decisions: decisions });
    }
    var saves = mine.filter(function (m) { return m.type === 'gc13_save'; });
    if (saves.length) add('strength_gc13', 'strength', 'Strength to reinforce',
      'GC13 saved you from elimination ' + saves.length + ' time' + (saves.length === 1 ? '' : 's') + '. Reinforce the save timing.',
      saves.map(function (m) { return m.n; }), 'lesson6', saves.length);
    var wins = mine.filter(function (m) { return m.type === 'win'; });
    if (wins.length) add('strength_win', 'strength', 'Strength to reinforce',
      'You completed the winning path in this game. Review the cited path and carry the strength into the next practice game.',
      wins.map(function (m) { return m.n; }), 'lesson6', wins.length);
    return signals;
  }
  function summarize(state, session) {
    if (!state || !state.gameover || !session) return null;
    var seat = Number(session.seat), snap = capture(state, seat);
    if (!snap) return null;
    var combined = { milestones: [] };
    var observedSessionMilestones = session.milestones || [];
    var observedSnapMilestones = snap.milestones || [];
    if (session.startLogN != null) {
      var baseline = number(session.startLogN, 0);
      observedSessionMilestones = observedSessionMilestones.filter(function (m) { return number(m.n, 0) > baseline; });
      observedSnapMilestones = observedSnapMilestones.filter(function (m) { return number(m.n, 0) > baseline; });
    }
    addMilestones(combined, observedSessionMilestones);
    addMilestones(combined, observedSnapMilestones);
    var milestones = combined.milestones;
    var events = (session.events || []).map(sanitizeEvent).filter(function (e) { return !!e; });
    var signals = buildSignals(state, snap, milestones, events, seat);
    var next = signals.filter(function (s) { return s.habitKey; })[0] || signals[0];
    return { gameId: session.gameId, seat: seat, completedAt: Date.now(), configKey: configKey(state),
      config: { exactFinish: state.cfg.exactFinish !== false, sequenceWin: state.cfg.sequenceWin !== false, online: !!state.cfg.online },
      result: resultFor(state), rounds: number(state.round, 1), turns: number(state.turnCount, 0),
      finalTiles: snap.players.map(function (p) { return { seat: p.i, name: p.name, tile: p.tile, alive: p.alive, seq: p.seq }; }),
      counts: countData(milestones, events, null), learnerCounts: countData(milestones, events, seat),
      signals: signals, nextLesson: next ? next.lesson : 'lesson6' };
  }
  function publicResult(result) {
    result = result || {};
    var winner = result.winner == null ? null : Number(result.winner);
    if (winner != null && !isFinite(winner)) winner = null;
    return { winner: winner, winnerName: result.winnerName == null ? null : String(result.winnerName),
      reason: String(result.reason || ''), path: String(result.path || 'game over'), headline: String(result.headline || '') };
  }
  function publicConfig(config) {
    config = config || {};
    return { exactFinish: config.exactFinish !== false, sequenceWin: config.sequenceWin !== false, online: !!config.online };
  }
  function publicCounts(counts) {
    var out = {};
    ['rolls', 'snakes', 'ladders', 'nemoEntries', 'nemoExits', 'exactMisses', 'cardPlays', 'endTurnsWithPlayable', 'answers'].forEach(function (key) {
      out[key] = number(counts && counts[key], 0);
    });
    return out;
  }
  function publicSummary(summary) {
    if (!summary) return null;
    return { gameId: String(summary.gameId || ''), seat: Number(summary.seat), completedAt: number(summary.completedAt, 0),
      configKey: String(summary.configKey || ''), config: publicConfig(summary.config), result: publicResult(summary.result),
      rounds: number(summary.rounds, 0), turns: number(summary.turns, 0),
      finalTiles: (summary.finalTiles || []).map(function (p) { return { seat: Number(p.seat), name: String(p.name || ''), tile: Number(p.tile) || 0, alive: !!p.alive, seq: Number(p.seq) || 0 }; }),
      counts: publicCounts(summary.counts), learnerCounts: publicCounts(summary.learnerCounts),
      signals: (summary.signals || []).map(function (s) {
        var out = { key: String(s.key || ''), kind: String(s.kind || 'review'), title: String(s.title || ''), text: String(s.text || ''),
          cites: (s.cites || []).map(Number), lesson: String(s.lesson || 'lesson6'), count: number(s.count, 1) };
        ['habitKey', 'habitType', 'tile', 'step'].forEach(function (k) { if (s[k] != null) out[k] = s[k]; });
        if (s.decisions) out.decisions = s.decisions.map(function (d) { return { prompt: String(d.prompt || ''), chosen: String(d.chosen || ''), available: (d.available || []).map(String) }; });
        return out;
      }), nextLesson: String(summary.nextLesson || 'lesson6') };
  }
  function roomPayload(session) {
    if (!session || !session.enabled) return { enabled: false };
    return { enabled: true, gameId: session.gameId, review: publicSummary(session.summary) };
  }
  function normalizeSession(session) {
    if (!session || !session.enabled) return null;
    var seat = Number(session.seat);
    if (!isFinite(seat) || seat < 0) return null;
    var logNumbers = (session.logNumbers || []).map(Number).filter(function (n) { return isFinite(n) && n > 0; }).slice(-600);
    var baseline = session.startLogN == null ? null : number(session.startLogN, 0);
    var milestones = (session.milestones || []).map(safeMilestone).filter(function (m) {
      return !!m && (baseline == null || number(m.n, 0) > baseline);
    });
    var normalized = { gameId: String(session.gameId || makeId()), seat: seat, enabled: true,
      configKey: String(session.configKey || ''), events: (session.events || []).map(sanitizeEvent).filter(function (e) { return !!e; }).slice(-500),
      milestones: milestones, logNumbers: logNumbers,
      lastLogN: logNumbers.length ? logNumbers[logNumbers.length - 1] : number(session.lastLogN, 0),
      createdAt: number(session.createdAt, Date.now()), summary: publicSummary(session.summary) };
    if (baseline != null) normalized.startLogN = baseline;
    return normalized;
  }
  function normalizeTutor(tutor) {
    var out = {};
    Object.keys(tutor || {}).forEach(function (k) {
      var session = normalizeSession(tutor[k]);
      if (session) out[k] = session;
    });
    return out;
  }

  function chooseRoll(state, seat, drillRoll) {
    if (drillRoll != null) return Number(drillRoll);
    if (!state.cfg || !state.cfg.manualDice) return null;
    var me = player(state, seat);
    if (!me) return null;
    if (me.tile <= 0) {
      var escape = 2 - Number(me.tile);
      return escape >= 1 && escape <= 6 ? escape : null;
    }
    // Engine movement rejects overshoot regardless of the recognition-only
    // exactFinish flag; GC33 is the card that changes that behavior.
    var exact = 100 - Number(me.tile);
    if (exact >= 1 && exact <= 6) return exact;
    var seqTiles = [3, 7, 13], wanted = seqTiles[Number(me.seq) || 0];
    if (wanted && wanted > me.tile && wanted - me.tile <= 6) return wanted - me.tile;
    return null;
  }
  function cardRestriction(cardId) {
    if (Lessons && Lessons.cardRestriction) return Lessons.cardRestriction(cardId);
    return null;
  }
  function chooseCard(hand) {
    var playable = (hand || []).filter(function (c) {
      return !c.sticky && !c.passive && c.playable !== false && !cardRestriction(c.id);
    });
    var instant = playable.filter(function (c) { return String(c.id).toLowerCase() === 'gc10'; })[0];
    if (instant) return instant;
    return playable.filter(function (c) { return c.type === 'Good'; })[0] || null;
  }
  function recommendMove(state, seat, options) {
    options = options || {};
    if (!state || state.gameover || state.phase !== 'turn' || !player(state, seat) || !player(state, seat).alive) return null;
    if (state.yourSeat != null && Number(state.yourSeat) !== Number(seat)) return null;
    var me = player(state, seat);
    if (state.prompt) {
      if (Number(state.prompt.forPid) !== Number(seat)) return null;
      if (isPrivatePrompt(state.prompt)) return null;
      if (cardRestriction(state.prompt.cardId)) return null;
      var choices = (state.prompt.options || []).filter(function (o) { return !o.disabled; });
      if (!choices.length) return null;
      var op = state.prompt.data && state.prompt.data.op;
      var choice = op === 'outcome' ? choices.filter(function (o) { return o.value === 'ok'; })[0] || choices[0] : choices[0];
      return { action: { type: 'ANSWER', value: choice.value, seat: seat }, label: 'CHOOSE ' + choice.label,
        reason: 'This is a legal option. Compare the table consequences before choosing; no alternative is guaranteed to win.' };
    }
    if (state.reveal) {
      if (Number(state.reveal.pid) !== Number(seat)) return null;
      return { action: { type: 'ACK', seat: seat }, label: 'CONTINUE', reason: 'Read the draw, then continue when you are ready.' };
    }
    if (state.waiting) return null;
    if (state.banner) {
      if (!state.canAckBanner) return null;
      return { action: { type: 'ACK_BANNER', seat: seat }, label: 'CONTINUE', reason: 'Review the notice, then continue.' };
    }
    if (state.banners && state.banners.length) {
      var banner = state.banners[0];
      if ((banner.pendingPids || []).indexOf(Number(seat)) < 0) return null;
      return { action: { type: 'ACK_BANNER', seat: seat }, label: 'CONTINUE', reason: 'Review the notice, then continue.' };
    }
    if ((state.queue && state.queue.length) || state.lastElimination || Number(state.turnIndex) !== Number(seat)) return null;
    if (!state.rolledThisTurn) {
      var roll = chooseRoll(state, seat, options.drillRoll);
      return { action: { type: 'ROLL', value: roll, seat: seat }, label: roll == null ? 'ROLL d6' : 'ROLL ' + roll,
        reason: roll == null ? 'Roll the die when you are ready; the result determines the next decision.' :
          'This is the exact roll for the current drill or manual-dice scenario.' };
    }
    if (state.canEndTurn) {
      var card = chooseCard(me.hand || []);
      if (card) return { action: { type: 'PLAY_CARD', uid: card.uid, seat: seat }, label: 'PLAY ' + String(card.id).toUpperCase(),
        reason: card.text || 'Play this Good card if its effect fits your plan.' };
      return { action: { type: 'END_TURN', seat: seat }, label: 'END TURN',
        reason: 'No clearly beneficial playable Good card is available. Ending the turn avoids voluntarily resolving a Bad card.' };
    }
    return null;
  }
  /* -------------------------------------------------------------------------
   * Bounded scenario drills and public-only lesson watching.
   * The raw catalog retains legacy answer-checking helpers; this flow uses
   * playableDrill definitions and never persists a hand or private prompt.
   */
  function drillDefinition(drill) {
    if (typeof drill === 'string') return playableDrill(drill);
    if (drill && drill.definition) return playableDrill(drill.definition);
    return playableDrill(drill);
  }
  function drillOutcomeText(def, before, after, action) {
    var me = after && after.players ? after.players[0] : null;
    var from = before && before.players && before.players[0] ? Number(before.players[0].tile) : null;
    var to = me ? Number(me.tile) : null;
    var text = String(def.feedback || 'Scenario complete. Review the public result and choose one thing to try differently.');
    if (def.id === 'card-hold-counterfactual' && action && action.type === 'END_TURN' &&
        !(me && (me.hand || []).some(function (card) { return String(card.id).toLowerCase() === 'gc1'; }))) {
      text = 'No GC1 was drawn on this line. Replay with a face that lands on an even tile to compare playing and holding that card.';
    }
    if (action && action.type === 'ROLL' && from != null && to != null && isFinite(from) && isFinite(to)) {
      text += ' You moved from tile ' + from + ' to ' + to + '.';
    }
    return text.slice(0, 360);
  }
  function freshDrillMilestones(before, after, type, pid) {
    var old = {};
    ((before && before.milestones) || []).forEach(function (m) {
      if (m) old[[m.type, m.pid, m.n, m.from, m.to, m.tile].join('|')] = true;
    });
    return ((after && after.milestones) || []).filter(function (m) {
      return m && m.type === type && (pid == null || Number(m.pid) === Number(pid)) &&
        !old[[m.type, m.pid, m.n, m.from, m.to, m.tile].join('|')];
    });
  }
  function rollActionAccepted(before, after, action, seat) {
    if (!after || String(action.type).toUpperCase() !== 'ROLL') return false;
    if (freshDrillMilestones(before, after, 'roll', seat).length) return true;
    return !!(!before.rolledThisTurn && after.rolledThisTurn) ||
      (after.lastDieRaw != null && before.lastDieRaw !== after.lastDieRaw);
  }
  function cardActionAccepted(before, after, action, seat) {
    if (!after || String(action.type).toUpperCase() !== 'PLAY_CARD') return false;
    var p = before && before.players ? before.players[seat] : null;
    var q = after.players ? after.players[seat] : null;
    if (p && Array.isArray(p.hand) && action.uid != null) {
      var had = p.hand.some(function (c) { return c && c.uid === action.uid; });
      var still = !!(q && Array.isArray(q.hand) && q.hand.some(function (c) { return c && c.uid === action.uid; }));
      var logs = (after.log || []).filter(function (l) {
        return l && Number(l.n || 0) > Number((before.log || []).slice(-1)[0] && (before.log || []).slice(-1)[0].n || 0) && / plays /.test(String(l.text || ''));
      });
      return had && (!still || logs.length > 0);
    }
    return after.version !== before.version;
  }
  function endActionAccepted(before, after) {
    if (!after || !before || before.canEndTurn !== true) return false;
    var extraRoll = before.rolledThisTurn && after.turnCount === before.turnCount && after.rolledThisTurn === false;
    return after.turnIndex !== before.turnIndex || after.turnCount !== before.turnCount || after.gameover || extraRoll;
  }
  function answerActionAccepted(before, after) {
    return !!(before && before.prompt && after && after.version !== before.version);
  }
  function drillOutcome(drill, before, after, action) {
    var def = drillDefinition(drill);
    if (!def || !before || !after) return null;
    action = action || {};
    var type = String(action.type || '').toUpperCase();
    var seat = action.seat == null ? 0 : Number(action.seat);
    // Drill Bot may take a normal match turn later, but it cannot complete
    // the learner's bounded scenario for them.
    if (seat !== 0) return null;
    var accepted = false;
    if (def.completeOn === 'answer') accepted = type === 'ANSWER' && answerActionAccepted(before, after);
    else if (def.completeOn === 'roll') accepted = rollActionAccepted(before, after, action, seat);
    else if (def.completeOn === 'decision') {
      if (type === 'ROLL') return null;
      if (type === 'PLAY_CARD') {
        accepted = cardActionAccepted(before, after, action, seat);
        // A card such as GC5 creates a real target decision.  Finish only
        // after that public answer, rather than cutting the scenario short.
        if (accepted && after.prompt) accepted = false;
      } else if (type === 'END_TURN') accepted = endActionAccepted(before, after);
      else if (type === 'ANSWER') accepted = answerActionAccepted(before, after) && !!before.prompt;
    }
    if (!accepted) return null;
    var me = after.players ? after.players[seat] : null;
    var won = !!(after.gameover && after.winner != null && Number(after.winner) === Number(seat));
    var lost = !!(after.gameover && !won);
    var success = !after.gameover || won;
    if (def.id === 'exact-finish' || def.id === 'endgame-winning-face' || def.id === 'sequence-final') success = won;
    if (def.id === 'nemo-recovery' || def.id === 'nemo-escape-zero') success = !lost && !!(me && Number(me.tile) === 1);
    if (def.id === 'snake-risk') success = !lost && !!(me && Number(me.tile) === 14);
    return { completed: true, success: success, kind: def.completeOn,
      text: drillOutcomeText(def, before, after, action), tile: me ? Number(me.tile) : null };
  }
  function createLessonWatch(drill, options) {
    var def = drillDefinition(drill);
    if (!def) return null;
    options = options || {};
    return { drillId: def.id, lessonKey: def.lessonKey, title: def.title,
      seat: options.seat == null ? 0 : Number(options.seat), status: 'watching',
      evidence: 'Watching public moves only; private hands and choices stay hidden.',
      version: options.version == null ? 0 : Number(options.version) || 0,
      gameId: options.gameId || '', updates: 0, metCount: 0, reviewCount: 0,
      sawDraw: false, completedAt: 0, matchOver: false };
  }
  function watchHandCount(p) {
    if (!p) return null;
    if (p.handCount != null && isFinite(Number(p.handCount))) return Number(p.handCount);
    return Array.isArray(p.hand) ? p.hand.length : null;
  }
  function publicWatchSnapshot(state, seat) {
    if (!state) return null;
    seat = Number(seat);
    var timeline = Array.isArray(state.publicMilestones) ? state.publicMilestones : (state.milestones || []);
    var prompt = null;
    if (state.prompt && Number(state.prompt.forPid) === seat) {
      // The watch only needs to know whether a prompt exists and whether it
      // was private. Titles, labels, choices, card data, and peeks never do.
      prompt = { forPid: seat, privateOptions: isPrivatePrompt(state.prompt) };
    }
    return {
      version: number(state.version, 0), phase: String(state.phase || ''), gameover: !!state.gameover,
      winner: state.winner == null ? null : Number(state.winner),
      turnIndex: state.turnIndex == null ? null : Number(state.turnIndex),
      lastDieRaw: state.lastDieRaw == null ? null : Number(state.lastDieRaw),
      cfg: { sequenceWin: !state.cfg || state.cfg.sequenceWin !== false },
      players: (state.players || []).map(function (p, i) {
        return { i: i, tile: number(p && p.tile, 0), seq: number(p && p.seq, 0),
          alive: !p || p.alive !== false, handCount: watchHandCount(p) };
      }),
      prompt: prompt,
      publicMilestones: publicMilestones({ milestones: timeline })
    };
  }
  function publicWatchAction(action) {
    action = action || {};
    var type = String(action.type || '').toUpperCase(), out = { type: type };
    if (action.seat != null && isFinite(Number(action.seat))) out.seat = Number(action.seat);
    if (action.pid != null && isFinite(Number(action.pid))) out.pid = Number(action.pid);
    // A die value is public. ANSWER values, card UIDs, chosen labels, and all
    // other action payloads are deliberately not copied into the watch.
    if (type === 'ROLL' && action.value != null && isFinite(Number(action.value))) out.value = Number(action.value);
    return out;
  }
  function watchMilestones(state) {
    if (!state) return [];
    // A public online snapshot carries the whitelist instead of raw engine
    // milestones. Local scenarios already have the raw public timeline.
    return Array.isArray(state.publicMilestones) ? state.publicMilestones : (state.milestones || []);
  }
  function watchFreshMilestones(before, after) {
    var old = {};
    watchMilestones(before).forEach(function (m) {
      if (m) old[[m.type, m.pid, m.n, m.from, m.to, m.tile].join('|')] = true;
    });
    return watchMilestones(after).filter(function (m) {
      return m && !old[[m.type, m.pid, m.n, m.from, m.to, m.tile].join('|')];
    });
  }
  function watchPrivatePrompt(prompt) {
    if (!prompt) return false;
    // publicWatchSnapshot has already reduced a prompt to this one flag.
    // Never inspect raw prompt data or selected action values here.
    return !!prompt.privateOptions;
  }
  function observeLessonWatch(watch, before, after, action) {
    if (!watch || !after) return watch || null;
    // This is the public-only boundary. Callers may pass a full engine state
    // and action; only the explicit whitelist below reaches observations.
    before = publicWatchSnapshot(before, watch.seat == null ? 0 : watch.seat);
    after = publicWatchSnapshot(after, watch.seat == null ? 0 : watch.seat);
    action = publicWatchAction(action);
    var seat = Number(watch.seat == null ? 0 : watch.seat);
    // Do not copy arbitrary caller properties: a watch is a small public
    // record, not a container for a previously attached engine snapshot.
    var next = {
      drillId: String(watch.drillId || ''), lessonKey: String(watch.lessonKey || ''),
      title: String(watch.title || ''), seat: seat, active: watch.active === true,
      status: String(watch.status || 'watching'), evidence: String(watch.evidence || ''),
      version: number(watch.version, 0), gameId: String(watch.gameId || ''),
      updates: number(watch.updates, 0), metCount: number(watch.metCount, 0),
      reviewCount: number(watch.reviewCount, 0), sawDraw: !!watch.sawDraw,
      completedAt: number(watch.completedAt, 0), matchOver: !!watch.matchOver
    };
    var version = Number(after.version || 0);
    if (!action.type && version <= Number(watch.version || 0)) return watch;
    next.version = version;
    var actor = action.seat != null ? Number(action.seat) : (action.pid != null ? Number(action.pid) :
      (before && before.turnIndex != null ? Number(before.turnIndex) : seat));
    var own = actor === seat;
    var type = String(action.type || '').toUpperCase();
    var beforeMe = before && before.players ? before.players[seat] : null;
    var afterMe = after.players ? after.players[seat] : null;
    var fresh = watchFreshMilestones(before, after).filter(function (m) { return Number(m.pid) === seat; });
    var handBefore = watchHandCount(beforeMe), handAfter = watchHandCount(afterMe);
    var draw = fresh.some(function (m) { return m.type === 'draw'; }) ||
      (handBefore != null && handAfter != null && handAfter > handBefore);
    if (draw) next.sawDraw = true;
    next.lastPublicTile = afterMe && afterMe.tile != null ? Number(afterMe.tile) : next.lastPublicTile;
    next.lastActionType = type || next.lastActionType;
    if (after.gameover) { next.matchOver = true; next.completedAt = Date.now(); }
    function result(status, evidence) {
      next.status = status;
      next.evidence = String(evidence || '').slice(0, 240);
      next.updates = Number(watch.updates || 0) + 1;
      if (status === 'met') next.metCount = Number(watch.metCount || 0) + 1;
      if (status === 'practice' || status === 'review') next.reviewCount = Number(watch.reviewCount || 0) + 1;
      return next;
    }
    if (!own && !fresh.length) return next;
    var key = watch.lessonKey;
    if (key === 'lesson1') {
      if (fresh.some(function (m) { return m.type === 'win' || m.type === 'seq' || m.type === 'sequence_win'; }) ||
          (afterMe && Number(afterMe.tile) === 100) || (afterMe && beforeMe && Number(afterMe.seq || 0) > Number(beforeMe.seq || 0))) {
        return result('met', 'You completed a winning-path decision. Name the tile or sequence cue you used.');
      }
      if (fresh.some(function (m) { return m.type === 'exact_miss'; })) {
        return result('practice', 'The exact finish was missed. Check the face that lands exactly on 100 before rolling.');
      }
      if (type === 'ROLL') return result('observed', 'You rolled from tile ' + (beforeMe ? beforeMe.tile : '—') + ' to ' + (afterMe ? afterMe.tile : '—') + '. Compare the next winning-path cue.');
    } else if (key === 'lesson2') {
      if ((type === 'PLAY_CARD' || type === 'END_TURN') && (next.sawDraw || draw)) {
        return result(type === 'PLAY_CARD' ? 'met' : 'practice', type === 'PLAY_CARD'
          ? 'You chose to play a card after the draw. Name why now was better than holding it.'
          : 'You chose to hold after the draw. Decide whether that was for defence or a future line.');
      }
      if (draw) return result('observed', 'An even-tile draw was observed. Read the card before making the next play-versus-hold decision.');
    } else if (key === 'lesson3') {
      var snake = fresh.some(function (m) { return m.type === 'snake'; });
      var ladder = fresh.some(function (m) { return m.type === 'ladder'; });
      if (snake || ladder) return result('practice', 'A ' + (snake ? 'snake' : 'ladder') + ' resolved on your landing. Compare the other die faces next time.');
      var raw = type === 'ROLL' && action.value != null ? Number(action.value) : (after.lastDieRaw == null ? null : Number(after.lastDieRaw));
      if (type === 'ROLL' && raw >= 1 && raw <= 6 && beforeMe && Number(beforeMe.tile) > 0 && Lessons && Lessons.boardOutcomes) {
        var outcomes = Lessons.boardOutcomes(Number(beforeMe.tile), { seq: Number(beforeMe.seq || 0), sequenceWin: !(before && before.cfg) || before.cfg.sequenceWin !== false });
        var chosen = outcomes[raw - 1];
        var risky = outcomes.some(function (o) { return (o.events || []).indexOf('snake') >= 0 || (o.events || []).indexOf('ladder') >= 0; });
        var chosenRisk = chosen && ((chosen.events || []).indexOf('snake') >= 0 || (chosen.events || []).indexOf('ladder') >= 0);
        if (risky && !chosenRisk) return result('met', 'You chose a face that avoided the board risk. Name the snake or ladder you avoided.');
        if (chosenRisk) return result('practice', 'Your face hit a snake or ladder. Compare the other faces before your next roll.');
      }
    } else if (key === 'lesson4') {
      if (fresh.some(function (m) { return m.type === 'nemo_out'; }) || (type === 'ROLL' && beforeMe && Number(beforeMe.tile) <= 0 && afterMe && Number(afterMe.tile) === 1)) {
        return result('met', 'You escaped Point Nemo with the exact roll. Count the drag before your next recovery.');
      }
      if (fresh.some(function (m) { return m.type === 'nemo_in'; }) || (type === 'ROLL' && beforeMe && Number(beforeMe.tile) <= 0)) {
        return result(afterMe && Number(afterMe.tile) <= -9 ? 'practice' : 'observed', 'Point Nemo changed your position. Check the two-tile drag and the exact escape roll.');
      }
    } else if (key === 'lesson5') {
      if (type === 'PLAY_CARD') return result('met', 'You chose to play a card. Name the immediate benefit and the value of holding it.');
      if (type === 'END_TURN' && handBefore > 0) return result('practice', 'You ended with cards in hand. Was that a deliberate hold for defence or a future line?');
      if (type === 'ANSWER' && before && before.prompt && !watchPrivatePrompt(before.prompt)) return result('observed', 'You reviewed a public card decision. Compare play, hold, and counter-play.');
    } else if (key === 'lesson6') {
      if (type === 'ANSWER' && before && before.prompt) {
        if (watchPrivatePrompt(before.prompt)) return result('observed', 'A private choice was not inspected. Keep hidden information unknown.');
        return result('met', 'You made a public decision. Separate what was known, inferred, and still unknown.');
      }
      if (type === 'ROLL' || type === 'PLAY_CARD' || type === 'END_TURN') return result('observed', 'Public move recorded. Review the decision process separately from the outcome.');
    }
    if (after.gameover && own) return result('observed', 'The match ended. Review the public result and choose one lesson to carry forward.');
    return next;
  }

  function chooseLesson(history, state, seat, preferredKey) {
    var preferred = lessonByKey(preferredKey);
    if (preferred) return preferred;
    var scores = {}, latest = {};
    (history || []).forEach(function (summary) {
      (summary && summary.signals || []).forEach(function (signal) {
        if (!signal || signal.kind !== 'review') return;
        var key = signal.habitType || signal.key || '';
        if (!key) return;
        scores[key] = (scores[key] || 0) + number(signal.count, 1);
        latest[key] = number(summary.completedAt, 0);
      });
    });
    var me = player(state, seat);
    if (me) {
      if (me.tile <= 0) return lessonByKey('lesson4');
      if ((me.seq || 0) > 0 || me.tile >= 90) return lessonByKey('lesson1');
      if ((me.hand || []).some(function (c) { return !c.sticky && !c.passive && c.playable !== false; })) return lessonByKey('lesson5');
    }
    var keys = Object.keys(scores).sort(function (a, b) { return (scores[b] - scores[a]) || ((latest[b] || 0) - (latest[a] || 0)); });
    var map = { exact_finish: 'lesson1', sequence_planning: 'lesson1', snake: 'lesson3', ladder: 'lesson3',
      nemo_recovery: 'lesson4', card_decision: 'lesson5', prompt_decision: 'lesson6' };
    for (var i = 0; i < keys.length; i++) {
      var lesson = lessonByKey(map[keys[i]]);
      if (lesson) return lesson;
    }
    return LESSONS[0];
  }
  function publicObservation(state) {
    var logs = state && state.log ? state.log : [];
    for (var i = logs.length - 1; i >= 0; i--) {
      var text = String(logs[i] && logs[i].text || '').replace(/\s*\[[0-9]+\]/g, '').trim();
      if (!text) continue;
      // Do not turn a private draw, hand, or card choice into a tutor narrative.
      if (/private|secret|kept in hand|\bhand\b|looked at|received|gave |paid |discard|drew |\bcard\b|(?:bc|gc|vc)[0-9]+|\bchoos(?:e|es|ing)\b|\bchose\b|\bchoice\b|\bpicked\b|\bselected\b/i.test(text)) continue;
      if (/rolled|moved|\btile\b|snake|ladder|Point Nemo|is out|wins|game ends|last player standing|— Round/i.test(text)) return text;
    }
    return '';
  }
  function guidance(state, seat, options) {
    options = options || {};
    seat = Number(seat);
    var drillOption = options.drill;
    var drill = drillOption ? ((drillOption.scenario || drillOption.assessment === false || drillOption.definition) ? drillDefinition(drillOption) : drillById(drillOption.id || drillOption)) : null;
    var lesson = chooseLesson(options.history || [], state, seat, options.lessonKey || (drill && drill.lessonKey));
    if (drill && drill.assessment) {
      return { note: drill.title + ': ' + drill.question, hint: 'Choose an answer in the lesson drill; try again if you want another pass.',
        explanation: lesson.text, move: null, lesson: publicLesson(lesson),
        drill: { id: drill.id, title: drill.title, instruction: drill.instruction, assessment: true },
        canRecommend: false, privacy: PRIVACY_NOTE };
    }
    var promptRestriction = state && state.prompt ? cardRestriction(state.prompt.cardId) : null;
    var me = player(state, seat), move = promptRestriction ? null : recommendMove(state, seat, options);
    var observation = publicObservation(state);
    var note = '', hint = '', explanation = lesson.text;
    if (drill) explanation = drill.instruction + ' ' + explanation;
    if (!state || state.gameover) {
      note = 'The game is over. Open the tutor review to see the result, review signals, and a tailored next lesson.';
      hint = 'Review the game and choose the next lesson.';
    } else if (state.prompt && Number(state.prompt.forPid) === seat) {
      if (promptRestriction) {
        note = 'Card-specific advice is paused for ' + String(state.prompt.cardId || 'this card').toUpperCase() + '.';
        hint = 'Make your own choice from the public prompt; the tutor will not recommend a restricted card action.';
        explanation = (state.prompt.text || explanation) + ' ' + promptRestriction.message;
      } else {
        note = 'Your decision: ' + (state.prompt.title || 'choose an option') + '.';
        hint = move ? move.label + '. ' + move.reason : 'Make your own private choice; the tutor will not inspect private card choices.';
        explanation = state.prompt.text || explanation;
      }
    } else if (state.reveal && Number(state.reveal.pid) === seat) {
      note = 'Read your draw before continuing.';
      hint = move ? move.label : 'Continue when you are ready.';
    } else if (state.prompt || state.reveal || (state.queue && state.queue.length)) {
      note = 'Review the current card or table resolution before taking the next action.';
      hint = move ? move.label + '. ' + move.reason : 'Wait for the current resolution to finish.';
    } else if (state.banner || (state.banners && state.banners.length) || state.lastElimination || state.waiting) {
      note = 'Review the current notice or resolution before taking the next action.';
      hint = move ? move.label + '. ' + move.reason : 'Wait for the current resolution to finish.';
    } else if (Number(state.turnIndex) !== seat) {
      note = 'Watch ' + nameOf(state, state.turnIndex) + '’s turn.' + (observation ? ' Latest public event: ' + observation : ' The tutor can explain public events without seeing their hand.');
      hint = observation ? 'Latest public event: ' + observation + '. No move is recommended for another player.' : 'Watch the public log; no move is recommended for another player.';
      explanation = (observation ? 'Latest public event: ' + observation + ' ' : '') + lesson.text;
    } else if (!state.rolledThisTurn) {
      note = (drill ? drill.title + ': ' : '') + lesson.text;
      hint = move ? move.label + '. ' + move.reason : 'Roll when you are ready.';
    } else if (move) {
      note = 'Your roll was ' + (state.lastDieRaw == null ? '—' : state.lastDieRaw) + '. ' + move.reason;
      hint = move.label + '. ' + move.reason;
      explanation = lesson.text + ' ' + move.reason;
    } else {
      note = 'Wait for the current card or table resolution to finish.';
      hint = 'Wait for the current resolution, then review your next legal move.';
    }
    return { note: note, hint: hint, explanation: explanation, move: move, lesson: publicLesson(lesson),
      drill: drill ? { id: drill.id, title: drill.title, instruction: drill.instruction } : null,
      canRecommend: !!move && !!move.action, privacy: PRIVACY_NOTE };
  }

  function scenarioCard(state, id) {
    return { uid: state.nextUid++, id: String(id), meta: {} };
  }
  function createDrill(engine, id) {
    var raw = drillById(id);
    var def = playableDrill(raw);
    if (!engine || !def) return null;
    var state = engine.newGame({ players: 2, names: ['You', 'Drill Bot'], practiceBot: true, tutorMode: true,
      manualDice: true, exactFinish: true, sequenceWin: true });
    engine.apply(state, { type: 'START' });
    var me = state.players[0], bot = state.players[1];
    var tile = def.tile == null ? 1 : Number(def.tile);
    me.tile = tile; me.prevTile = tile; me.seq = def.seq || 0;
    me.seqTurn = def.seqTurn == null ? -1 : def.seqTurn;
    me.history = [tile]; me.hand = []; me.lastRoll = 0; me.drewThisTurn = false;
    me.hand = (def.hand || []).map(function (cardId) { return scenarioCard(state, cardId); });
    bot.tile = def.botTile == null ? 1 : Number(def.botTile);
    bot.prevTile = bot.tile; bot.history = [bot.tile]; bot.hand = [];
    bot.hand = (def.botHand || []).map(function (cardId) { return scenarioCard(state, cardId); });
    // A small fixed deck makes even-tile draws observable without exposing a
    // random deck or any other player's hand. GC1 is kept, not auto-played.
    state.deck = (def.deck || ['gc1']).map(function (cardId) { return scenarioCard(state, cardId); });
    state.discard = []; state.queue = []; state.reveal = null; state.prompt = null;
    state.banners = []; state.lastElimination = null; state.gameover = false; state.winner = null;
    state.phase = 'turn'; state.turnIndex = 0; state.turnCount = 0; state.round = 1;
    state.rolledThisTurn = false; state.canEndTurn = false; state.lastDieRaw = null; state.lastDie = null;
    state.turnStartTile = tile; state.history = [];
    if (def.setupPlayCard) {
      engine.apply(state, { type: 'ROLL', value: def.roll == null ? 1 : def.roll, seat: 0 });
      var card = me.hand.filter(function (c) { return c.id === def.setupPlayCard; })[0];
      if (card) engine.apply(state, { type: 'PLAY_CARD', uid: card.uid, seat: 0 });
    }
    return { state: state, definition: def, rawDefinition: raw };
  }

  return { LESSONS: LESSONS, DRILLS: DRILLS, PRIVACY_NOTE: PRIVACY_NOTE,
    makeId: makeId, configKey: configKey, capture: capture, publicMilestones: publicMilestones, createSession: createSession,
    recordAction: recordAction, summarize: summarize, roomPayload: roomPayload, publicSummary: publicSummary,
    normalizeSession: normalizeSession, normalizeTutor: normalizeTutor,
    publicLesson: publicLesson, publicDrill: publicDrill, publicDrills: publicDrills,
    publicScenarioDrill: publicScenarioDrill, playableDrill: playableDrill, checkDrillAnswer: checkDrillAnswer,
    chooseLesson: chooseLesson, guidance: guidance, recommendMove: recommendMove,
    createDrill: createDrill, drillById: drillById, drillDefinition: drillDefinition,
    drillOutcome: drillOutcome, createLessonWatch: createLessonWatch, observeLessonWatch: observeLessonWatch,
    lessonByKey: lessonByKey, cardRestriction: cardRestriction };
});
