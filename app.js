/* VUSAL — browser UI. Pass & play runs the engine locally; online rooms talk to server.js. */
(function () {
  'use strict';
  var E = window.VusalEngine, C = E.CARDS;
  var R = window.VusalTutorReview || null;
  var Coach = window.VusalTutorCoach || null;
  var MoveRecognition = window.VusalMoveRecognition || null;
  var MoveAnalysis = window.VusalMoveAnalysis || null;
  var Dialogue = window.VusalTutorDialogue || null;
  var MatchFirst = window.VusalMatchFirstTutorial || null;
  var Onboarding = window.VusalTutorOnboarding || null;
  var tutorDialogue = null;
  var tutorCompanion = null;
  var matchFirst = null;
  function $(s) { return document.querySelector(s); }
  function $$(s) { return Array.prototype.slice.call(document.querySelectorAll(s)); }
  function getStorage() {
    try { return window.localStorage || null; } catch (e) { return null; }
  }
  function storageGet(key) {
    try { var storage = getStorage(); return storage ? storage.getItem(key) : null; } catch (e) { return null; }
  }
  function storageSet(key, value) {
    try { var storage = getStorage(); if (storage) storage.setItem(key, value); } catch (e) {}
  }
  function reducedMotion() {
    try {
      if (document.body && document.body.classList && (document.body.classList.contains('reduce-motion') || document.body.classList.contains('reduced-motion') || document.body.classList.contains('tutor-reduced-motion'))) return true;
      return !!(typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) { return false; }
  }
  function pawnRectSnapshot() {
    var rects = {};
    $$('#board [data-pawn]').forEach(function (el) {
      if (!el.getAttribute || !el.getBoundingClientRect) return;
      var pid = Number(el.getAttribute('data-pawn'));
      if (!isFinite(pid)) return;
      var r = el.getBoundingClientRect();
      if (r.width && r.height) rects[pid] = { left: r.left, top: r.top, width: r.width, height: r.height };
    });
    return rects;
  }
  function animatePawnTransitions(previous, next, beforeRects) {
    if (reducedMotion() || !beforeRects) return;
    Object.keys(next).forEach(function (pid) {
      if (previous[pid] == null || Number(previous[pid]) === Number(next[pid])) return;
      var oldRect = beforeRects[pid], pawn = $('#board [data-pawn="' + pid + '"]');
      if (!oldRect || !pawn || !pawn.getBoundingClientRect || typeof pawn.animate !== 'function') return;
      var newRect = pawn.getBoundingClientRect();
      var dx = oldRect.left - newRect.left, dy = oldRect.top - newRect.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      pawn.classList.add('flip-animating');
      pawn.classList.remove('moved');
      try {
        var transition = pawn.animate([
          { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.92)' },
          { transform: 'translate(0,0) scale(1.08)', offset: .72 },
          { transform: 'translate(0,0) scale(1)' }
        ], { duration: 520, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'both' });
        // Do not leave the marker behind: later Tutor effects and ordinary
        // pawn transitions must be able to run on this same element.
        var clearMarker = function () { pawn.classList.remove('flip-animating'); };
        transition.onfinish = function () {
          clearMarker();
          // The last keyframe is the identity transform. Do not leave a
          // finished fill animation masking the Tutor's CSS pawn glide.
          transition.cancel();
        };
        transition.oncancel = clearMarker;
      } catch (e) {
        pawn.classList.remove('flip-animating');
        pawn.classList.add('moved');
      }
    });
  }
  function resetInteractionVisuals() {
    ui.pawnPositions = {};
    ui.lastDieVisual = '';
    ui.lastHereVisual = '';
    ui.lastTurnVisual = '';
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function img(id) { return C[id] ? C[id].img : ''; }

  var ui = {
    screen: 'setup', mode: 'menu', localState: null, privacySeat: null,
    confirmCard: null, localPlayers: 2, onlinePlayers: 4,
    cardFilter: 'All', cardQuery: '', light: false, noPrivacy: false, toastTimer: null,
    prevState: null, practiceBot: false, botBusy: false, botTimer: null, autoBotTurns: true,
    winScenario: null, winScenarioAttempted: false,
    tutorMode: false, practiceMode: 'bots', tutorNote: '', tutorNoteVersion: -1, tutorLesson: 0, tutorLessonManual: false,
    tutorialMode: false, tutorLevel: 'beginner', tutorExperience: '', tutorIntroDone: false, tutorial: null,
    tutorProfile: null, tutorSettings: null, tutorProficiency: 3, tutorialDebriefChoice: null,
    tutorSession: null, tutorReview: null, tutorReviewOpen: false, drill: null, drillMenuOpen: false, localAnalysis: null,
    lessonWatch: null, pendingLessonWatch: null,
    tutorWelcomeKey: '', tutorWelcomePending: false, tutorReactionAt: null, tutorAnimationTimer: null,
    onlineTutorNote: '', onlineTutorNoteVersion: -1, onlineTutorReviewOpen: false, onlineTutorLesson: 0, onlineTutorLessonManual: false,
    pawnPositions: {}, lastDieVisual: '', lastHereVisual: '', lastTurnVisual: '', overlaySignature: '', cardBannerSignature: '',
    cardBannerQueue: [], logModalOpen: false, logFilter: 'All', logQuery: '',
    logReverse: true, highlightedCite: null, lastSeenLogN: 0
  };
  var online = { code: '', seat: 0, token: '', version: 0, state: null, jazz: null, analysis: null, tutor: { enabled: false } };
  var pollGeneration = 0;
  var rendering = false;

  // Tutor copy lives here so it can be rewritten without touching game logic.
  var TUTOR_DIALOGUE = {
    botSetup: 'Computer opponents.',
    tutorSetup: 'You vs Tutor Bot · hints, lessons, and answer drills.',
    humanRoll: 'Your turn. You are on tile {tile}. Roll the die to move forward.',
    humanEnd: 'Your roll was {roll}. You can play an eligible card from your hand or end your turn.',
    botTurn: '{name} is taking their turn. Watch the pawn and the public log; prompt me if you want an explanation.',
    resolving: 'The game is resolving movement or a card. Prompt me when you want an explanation.',
    reveal: 'A card was drawn. Read its text before deciding whether to keep it or resolve it.',
    banner: 'A card or table notice is waiting. Review it before continuing.',
    waiting: '{name} is reviewing a private card. I will keep its contents hidden.',
    elimination: '{name} is out: {reason}. Review the log before continuing.',
    prompt: 'A decision is waiting. Choose an available option; I can explain what it does.',
    win: 'You reached a winning condition. Review the log to see the exact sequence.',
    loss: 'This round ended. Review the log, then try another tutor game.',
    hintRoll: 'Hint: use ROLL d6. Moving forward is a good way to reach tile 100.',
    hintEnd: 'Hint: check your hand first. If you do not want to play a card, use END TURN.',
    hintCard: 'Hint: {card} can be played now. Its text is: {text}',
    hintWait: 'Hint: wait for the current player or card resolution to finish.',
    noHint: 'I do not have a specific recommendation right now. Review the current card text and the log.',
    explainRoll: 'You can reach tile 100, or complete 3 → 7 → 13 on separate turns. Your current tile is {tile}.',
    explainEnd: 'After rolling, you may play one eligible card or end your turn. Ongoing and passive cards stay in your hand.',
    explainWait: 'Snakes move you backward and ladders move you forward. Cards can also move you, so read the latest log entry.',
    lesson1: 'Lesson 1: Map all six die faces before rolling. Win by tile 100, a card win, last player standing, or 3 → 7 → 13 on separate turns.',
    lesson2: 'Lesson 2: Even positive tiles normally draw after landing resolution. Compare playing, holding for defence, and holding for a future line.',
    lesson3: 'Lesson 3: Snakes and ladders resolve once and do not chain. From tile 10, roll 3 hits the snake at 13; roll 4 takes the ladder to 40.',
    lesson4: 'Lesson 4: Point Nemo includes 0. In this engine the drag happens during roll resolution; from 0, roll 2 escapes to tile 1. Flag the rules-text timing difference.',
    lesson5: 'Lesson 5: Compare play, hold, and counter-play. GC11, GC13, and VC25 have defensive uses, but holding has a cost; restricted cards stay paused.',
    lesson6: 'Lesson 6: Separate public knowledge, inference, and unknown hidden hands. Review process separately from outcome and keep table play respectful.',
    leftLocal: 'You left the match. Your local game is saved and can be resumed from the menu.',
    leaveError: 'Could not leave the match. Check your connection and try again.'
  };
  var TUTOR_LESSONS = ['lesson1', 'lesson2', 'lesson3', 'lesson4', 'lesson5', 'lesson6'];

  function stripLogCitations(text) {
    return String(text || '').replace(/\s*\[[0-9]+\]/g, '');
  }

  function observeSimulation(state, stats) {
    (state.log || []).forEach(function (entry) {
      if (entry.n <= stats.lastLogN) return;
      var text = String(entry.text || '');
      if (text.indexOf('— Round') === 0) {
        state.players.forEach(function (p, i) {
          if (text.indexOf(p.name + '’s turn') >= 0) stats.turns[i] = (stats.turns[i] || 0) + 1;
        });
      }
      stats.lastLogN = Math.max(stats.lastLogN, entry.n);
    });
  }

  function eliminationCard(reason) {
    var match = String(reason || '').match(/(bc|gc|vc)[0-9]+/i);
    return match ? match[0].toUpperCase() : '';
  }

  function naturalList(items) {
    if (!items.length) return '';
    if (items.length === 1) return items[0];
    if (items.length === 2) return items[0] + ' and ' + items[1];
    return items.slice(0, -1).join(', ') + ', and ' + items[items.length - 1];
  }

  function describeElimination(state, milestone) {
    var player = state.players[milestone.pid];
    var name = player ? player.name : 'A player';
    var reason = stripLogCitations(milestone.reason || 'was eliminated');
    if (/^chosen by /i.test(reason)) {
      return name + ' is chosen by ' + reason.replace(/^chosen by /i, '') + ' to lose with them';
    }
    if (/^(bc|gc|vc)[0-9]+$/i.test(reason)) {
      return name + ' is eliminated by ' + reason.toUpperCase();
    }
    if (/^was eliminated$/i.test(reason)) return name + ' is eliminated';
    return name + ' is out — ' + reason;
  }

  function eliminationCondition(state, milestone) {
    var player = state.players[milestone.pid];
    var name = player ? player.name : 'A player';
    var reason = stripLogCitations(milestone.reason || 'was eliminated');
    if (/^failed a card-type prediction$/i.test(reason)) return name + ' fails a card-type prediction';
    if (/^failed a table call$/i.test(reason)) return name + ' fails a table call';
    if (/^drew the same card type twice in a row while holding bc7$/i.test(reason)) {
      return name + ' draws the same card type twice in a row while holding BC7';
    }
    if (/^could not discard good cards \(bc22\)$/i.test(reason)) return name + ' could not discard Good cards (BC22)';
    if (/^landed on tile −9$/i.test(reason)) return name + ' lands on tile −9';
    if (/^bc11$/i.test(reason)) return name + ' is eliminated by BC11';
    if (/^bc30 — you lose\.?$/i.test(reason)) return name + ' loses to BC30';
    if (/^removed by the table$/i.test(reason)) return name + ' is removed by the table';
    if (/^left the match$/i.test(reason)) return name + ' leaves the match';
    return describeElimination(state, milestone);
  }

  function eliminationConditions(state, elims) {
    return elims.map(function (m) { return eliminationCondition(state, m); });
  }

  function naturalScenarioExplanation(state, elims, stats, phrase, prefix, bc11Only) {
    var winner = state.players[state.winner];
    var turns = stats.turns[state.winner] || 0;
    var rolls = stats.rolls[state.winner] || 0;
    if (bc11Only && elims.length === 2 && state.players.length === 3 && turns > 0 && rolls > 0) {
      return (prefix || '') + "BC11 eliminates two players at once when drawn. Assuming you're in a three-player game, you would win if whoever drew the card chooses not to eliminate you.";
    }
    var conditions = eliminationConditions(state, elims);
    if (!winner || !conditions.length) return '';
    if (turns === 0) conditions.unshift('you never take a turn');
    else if (rolls === 0) conditions.unshift('you never roll a die');
    else if (phrase.indexOf('winning after just ') === 0) {
      conditions.unshift('you only roll ' + (rolls === 1 ? 'once' : rolls === 2 ? 'twice' : rolls + ' times'));
    }
    return 'If ' + naturalList(conditions) + ', you’d be the last player standing, so you’d win!';
  }

  function scenarioFromSimulation(state, stats) {
    // Ordinary board and instant-card wins are intentionally excluded. The
    // bizarre category is an elimination-driven last-player-standing game.
    if (!state || !state.gameover || state.winner == null ||
        !/last player standing/i.test(state.endReason || '')) return null;
    var story;
    try { story = E.buildWinStory(state); } catch (e) { return null; }
    if (!story || !story.parts || !story.parts.length) return null;

    var rolls = stats.rolls[state.winner] || 0;
    var turns = stats.turns[state.winner] || 0;
    var elims = (state.milestones || []).filter(function (m) { return m.type === 'elim'; });
    var bc11Only = elims.length > 0 && elims.every(function (m) {
      return /bc11|chosen by bc11/i.test(m.reason || '');
    });
    var phrase;
    if (turns === 0) {
      phrase = 'never taking your turn';
    } else if (rolls === 0) {
      phrase = 'never rolling a die';
    } else if (bc11Only) {
      phrase = 'letting BC11 clear the table';
    } else {
      var cards = elims.map(function (m) { return eliminationCard(m.reason); });
      var uniqueCards = cards.filter(function (card, i) { return card && cards.indexOf(card) === i; });
      if (cards.every(Boolean) && uniqueCards.length === 1) {
        phrase = 'letting ' + uniqueCards[0] + ' clear the table';
      } else if (elims.length && elims.every(function (m) {
        return /failed|could not|landed on tile|point nemo|card-type|bc[0-9]+|gc[0-9]+|vc[0-9]+/i.test(m.reason || '');
      })) {
        phrase = 'outlasting everyone else’s bad luck';
      } else if (cards.some(Boolean)) {
        phrase = 'letting the cards clear the table';
      } else if (rolls <= 2 && elims.length) {
        phrase = 'winning after just ' + rolls + ' roll' + (rolls === 1 ? '' : 's');
      } else {
        return null;
      }
    }
    var explanation = naturalScenarioExplanation(state, elims, stats, phrase + '.', '', bc11Only);
    if (!explanation) return null;
    return { phrase: phrase + '.', explanation: explanation };
  }

  function simulationCardUid(card) {
    return card && (card.uid != null ? card.uid : (card.card && card.card.uid));
  }

  function simulationSignature(state) {
    // Include the state that can block or advance a turn, but not undo snapshots
    // or card artwork. This is only for detecting a stalled simulation.
    return JSON.stringify({
      phase: state.phase, over: state.gameover, winner: state.winner,
      turn: state.turnCount, round: state.round, index: state.turnIndex, direction: state.direction,
      rolled: state.rolledThisTurn, canEnd: state.canEndTurn,
      prompt: state.prompt ? [state.prompt.title, state.prompt.forPid,
        state.prompt.data && state.prompt.data.op,
        (state.prompt.options || []).map(function (o) { return o.value; })] : null,
      queue: (state.queue || []).map(function (q) { return [q.t, q.pid, simulationCardUid(q.card)]; }),
      banners: (state.banners || []).map(function (b) { return [b.id, b.kind, b.pendingPids]; }),
      reveal: state.reveal ? [state.reveal.pid, (state.reveal.cards || []).map(simulationCardUid)] : null,
      logN: state.nextLogN, players: state.players.map(function (p) {
        return [p.i, p.tile, p.alive, p.hand.map(function (c) { return c.uid; }), p.seq, p.status, p.history];
      }),
      flags: state.flags, watchers: state.watchers, lastElimination: state.lastElimination,
      deck: state.deck.length, discard: state.discard.length
    });
  }

  function simulationProgressSignature(state) {
    // Turn numbers and log entries always change, so they do not count as
    // progress. This catches a game stuck repeating the same board state.
    return JSON.stringify({
      direction: state.direction,
      players: state.players.map(function (p) {
        return [p.i, p.tile, p.alive, p.hand.map(function (c) { return c.uid; }), p.seq, p.status];
      }),
      deck: state.deck.map(function (c) { return c.uid; }),
      discard: state.discard.map(function (c) { return c.uid; }),
      curses: Object.keys(state.curses || {}).map(function (key) {
        return [key, state.curses[key] && state.curses[key].uid];
      }),
      flags: state.flags, watchers: state.watchers
    });
  }

  function nextSimulationAction(state, attempt) {
    attempt = Number(attempt) || 0;
    if (state.banners && state.banners.length) return { type: 'ACK_BANNER' };
    if (state.reveal) return { type: 'ACK' };
    if (state.prompt) {
      var choices = (state.prompt.options || []).filter(function (o) { return !o.disabled; });
      if (!choices.length) return null;
      var prompt = state.prompt, op = prompt.data && prompt.data.op;
      var choice = choices[(Math.floor(Math.random() * choices.length) + attempt) % choices.length];
      if (op === 'outcome') {
        choice = choices.filter(function (o) { return o.value === 'fail'; })[0] || choice;
      } else if (op === 'bc11_target' && prompt.data && typeof prompt.data.pid === 'number') {
        var target = (prompt.data.pid + 1) % state.players.length;
        choice = choices.filter(function (o) { return o.value === target; })[0] || choice;
      }
      return { type: 'ANSWER', value: choice.value, seat: prompt.forPid };
    }
    if (state.lastElimination) return { type: 'ACK_ELIM' };

    var player = state.players[state.turnIndex];
    if (!player || !player.alive) return { type: 'END_TURN', seat: state.turnIndex };
    if (!state.rolledThisTurn) {
      return { type: 'ROLL', value: 1 + ((Math.floor(Math.random() * 6) + attempt) % 6), seat: state.turnIndex };
    }
    if (state.canEndTurn) {
      var playable = player.hand.filter(function (c) {
        return !c.sticky && !c.passive && c.playable !== false && c.id !== 'gc10' && c.id !== 'vc20';
      });
      var bad = playable.filter(function (c) { return C[c.id] && C[c.id].type === 'Bad'; });
      var pool = bad.length ? bad : playable;
      if (pool.length && Math.random() < 0.65) {
        return { type: 'PLAY_CARD', uid: pool[Math.floor(Math.random() * pool.length)].uid, seat: state.turnIndex };
      }
    }
    return { type: 'END_TURN', seat: state.turnIndex };
  }

  function simulateWinningScenario() {
    // Each attempt is isolated from the player's saved/local/online state. The
    // action and attempt caps keep a pathological game from blocking the menu.
    // Vary legal choices between attempts so a constrained random source cannot
    // replay the same non-winning game on every retry.
    for (var attempt = 0; attempt < 12; attempt++) {
      var state = null;
      var stats = { turns: {}, rolls: {}, lastLogN: 0 };
      try {
        state = E.newGame({
          players: 3, exactFinish: true, sequenceWin: true, practiceBot: true
        });
        E.apply(state, { type: 'START' });
        observeSimulation(state, stats);
        var actions = 0, lastTurn = -1, lastProgress = '', quietTurns = 0;
        while (!state.gameover && actions < 900) {
          if (state.turnCount !== lastTurn) {
            var progress = simulationProgressSignature(state);
            if (progress === lastProgress) quietTurns++;
            else { lastProgress = progress; quietTurns = 0; }
            lastTurn = state.turnCount;
            if (quietTurns >= 10) break;
          }
          var action = nextSimulationAction(state, attempt);
          if (!action) break;
          var before = simulationSignature(state);
          var rollingSeat = action.type === 'ROLL' ? state.turnIndex : null;
          var wasRolled = state.rolledThisTurn;
          E.apply(state, action);
          if (rollingSeat != null && !wasRolled && state.rolledThisTurn) {
            stats.rolls[rollingSeat] = (stats.rolls[rollingSeat] || 0) + 1;
          }
          observeSimulation(state, stats);
          state.history = [];
          actions++;
          if (simulationSignature(state) === before) break;
        }
      } catch (e) { continue; }
      try {
        var scenario = scenarioFromSimulation(state, stats);
        if (scenario) return scenario;
      } catch (e) {}
    }
    return null;
  }

  function renderWinningScenario() {
    var el = $('#winScenario');
    if (!el) return;
    if (!ui.winScenarioAttempted) {
      ui.winScenario = simulateWinningScenario();
      ui.winScenarioAttempted = true;
    }
    // Do not invent a scenario when the bounded simulation cannot produce one.
    if (!ui.winScenario) {
      el.hidden = true;
      el.innerHTML = '';
      return;
    }
    el.hidden = false;
    el.innerHTML = '<div class="kicker">Technically, you could win by...</div>' +
      '<p class="win-prose">' + esc(ui.winScenario.phrase) + '</p>' +
      '<details class="scenario-how"><summary>How?</summary><p>' +
      esc(ui.winScenario.explanation) + '</p></details>';
  }
  function tutorSay(key, vars) {
    var text = TUTOR_DIALOGUE[key] || TUTOR_DIALOGUE.noHint;
    Object.keys(vars || {}).forEach(function (name) {
      text = text.split('{' + name + '}').join(String(vars[name]));
    });
    return text;
  }

  /* ---------------- match-first visual novel, recap, and public overview ---------------- */
  // Automatic explanations belong to Tutor-enabled matches. Ordinary games
  // keep their normal flow; the explicit recap and overview buttons still work.
  function matchFirstEnabled() {
    if (ui.tutorialMode || ui.drill) return false;
    if (ui.screen !== 'game' || !currentView()) return false;
    // A post-drill match keeps the tutorial's presentation while the tutor
    // watches the selected lesson, even when the chosen match is pass & play
    // or a bot lobby rather than a full Tutor session.
    if (ui.lessonWatch && ui.lessonWatch.active) return true;
    if (ui.mode === 'local') return !!(ui.localState && ui.practiceBot && ui.tutorMode);
    if (ui.mode === 'online') return !!(online.tutor && online.tutor.enabled);
    return false;
  }
  function lessonWatchActive() {
    return !!(ui.lessonWatch && ui.lessonWatch.active);
  }
  function legacyTutorSidebarSuppressed() {
    // A post-drill watch is compact and public-only in every mode. Ordinary
    // online Tutor keeps its existing opt-in panel outside that watch flow.
    if (lessonWatchActive()) return true;
    return ui.mode === 'local' && matchFirstEnabled();
  }
  function matchFirstContext(active) {
    var seat = ui.mode === 'online' ? online.seat : 0;
    var gameId = ui.mode === 'online'
      ? String(online.code || '') + ':' + String(online.analysis && online.analysis.summary && online.analysis.summary.gameId || 'active')
      : String(ui.localState && (ui.localState.analysisGameId || ui.localState.tutorReviewGameId) || 'active');
    return { seat: seat, mode: ui.mode, active: active == null ? matchFirstEnabled() : !!active, gameId: gameId };
  }
  function ensureMatchFirst() {
    if (!MatchFirst) return null;
    if (!matchFirst) {
      matchFirst = MatchFirst.create({
        document: document, window: window,
        onAnimate: animateTutorBoard,
        onClear: clearTutorBoardAnimation,
        onClose: function () { if (ui.screen === 'game') renderOverlay(currentView()); }
      });
    }
    return matchFirst;
  }
  function matchFirstSnapshot(state, detailed) {
    if (!MatchFirst || !state) return null;
    return MatchFirst.snapshot(state, ui.mode === 'online' ? online.seat : 0, !!detailed);
  }
  function syncMatchFirst(before, after, action, analysisEvent) {
    var controller = ensureMatchFirst();
    if (!controller) return;
    controller.observe(before, after, action || null, analysisEvent || null, matchFirstContext());
  }
  function startMatchFirst(state, resume) {
    var controller = ensureMatchFirst();
    if (!controller || !state) return;
    var newLocalTutorSession = !resume && ui.mode === 'local' && ui.practiceBot && ui.tutorMode;
    controller.startMatch(matchFirstContext(matchFirstEnabled()), { replay: newLocalTutorSession });
    var after = matchFirstSnapshot(state, true);
    if (resume) controller.lastSnapshot = after;
    else controller.observe(null, after, { type: 'START' }, null, matchFirstContext(matchFirstEnabled()));
  }
  function openMatchOverview() {
    var controller = ensureMatchFirst();
    if (!controller) return;
    var seat = ui.mode === 'online' ? online.seat : 0, payload = null;
    try {
      if (ui.mode === 'local' && MoveAnalysis && ui.localState) {
        var summary = MoveAnalysis.summarize(ui.localState, ensureLocalAnalysis());
        payload = summary ? MoveAnalysis.publicSummary(summary, { seat: seat }) : null;
      } else if (ui.mode === 'online') payload = online.analysis;
    } catch (e) { payload = null; }
    controller.openOverview(payload, matchFirstContext());
  }

  /* ---------------- Tutor onboarding profile and accessibility ---------------- */
  function fallbackTutorSettings() {
    return { textSpeed: 32, instantText: false, muteBleeps: false, muteClicks: false,
      muteGame: false, bleepVolume: 0.35, clickVolume: 0.25, gameVolume: 0.5, reduceMotion: false,
      highContrast: false, fontScale: 'medium', dyslexiaFriendly: false, plainLanguage: false };
  }
  function normalizeTutorSettings(value) {
    if (Onboarding) return Onboarding.normalizeSettings(value);
    return Object.assign(fallbackTutorSettings(), value || {});
  }
  function getTutorProfile() {
    if (ui.tutorProfile) return ui.tutorProfile;
    var profile;
    if (Onboarding) profile = Onboarding.loadProfile(getStorage());
    else profile = { proficiency: 3, level: 'intermediate', experience: 'a-bit', tutorialAccepted: null,
      tutorialBeat: 'welcome', onboardingDone: false, settings: fallbackTutorSettings() };
    ui.tutorProfile = profile;
    ui.tutorSettings = normalizeTutorSettings(profile.settings);
    ui.tutorProficiency = Onboarding ? Onboarding.normalizeProficiency(profile.proficiency) : Number(profile.proficiency) || 3;
    ui.tutorLevel = profile.level || (Onboarding ? Onboarding.proficiencyToLevel(ui.tutorProficiency) : 'intermediate');
    ui.tutorExperience = profile.experience || '';
    ui.tutorIntroDone = !!profile.onboardingDone;
    return profile;
  }
  function saveTutorProfile(patch, renderControls) {
    var current = getTutorProfile();
    var next = Object.assign({}, current, patch || {});
    next.settings = normalizeTutorSettings(next.settings || ui.tutorSettings);
    if (next.proficiency != null) {
      next.proficiency = Onboarding ? Onboarding.normalizeProficiency(next.proficiency) : Number(next.proficiency) || 3;
      next.level = Onboarding ? Onboarding.proficiencyToLevel(next.proficiency) : (next.proficiency <= 2 ? 'beginner' : (next.proficiency === 3 ? 'intermediate' : 'advanced'));
      if (Onboarding) {
        var lesson = Onboarding.proficiencyProfile(next.proficiency);
        next.lessonProfile = lesson.profile;
        next.lessonKey = lesson.lessonKey;
        if (next.tutorialDirector) next.tutorialDirector = Object.assign({}, next.tutorialDirector, { proficiency: next.proficiency });
      }
    }
    ui.tutorProfile = Onboarding ? Onboarding.saveProfile(getStorage(), next) : next;
    ui.tutorSettings = normalizeTutorSettings(ui.tutorProfile.settings);
    ui.tutorProficiency = Number(ui.tutorProfile.proficiency) || 3;
    ui.tutorLevel = ui.tutorProfile.level || 'intermediate';
    ui.tutorExperience = ui.tutorProfile.experience || '';
    ui.tutorIntroDone = !!ui.tutorProfile.onboardingDone;
    applyTutorSettings(ui.tutorSettings);
    if (renderControls) renderTutorAccessibility();
    return ui.tutorProfile;
  }
  function applyTutorSettings(settings) {
    var s = normalizeTutorSettings(settings);
    ui.tutorSettings = s;
    document.body.classList.toggle('tutor-reduced-motion', !!s.reduceMotion);
    document.body.classList.toggle('tutor-high-contrast', !!s.highContrast);
    document.body.classList.toggle('tutor-font-small', s.fontScale === 'small');
    document.body.classList.toggle('tutor-font-large', s.fontScale === 'large');
    document.body.classList.toggle('tutor-dyslexia-friendly', !!s.dyslexiaFriendly);
    if (tutorDialogue && tutorDialogue.updateSettings) tutorDialogue.updateSettings(s, true);
    if (tutorCompanion && tutorCompanion.updateSettings) tutorCompanion.updateSettings(s, true);
    if (jazzAudio) { jazzAudio.volume = s.gameVolume; jazzAudio.muted = !!s.muteGame; }
  }
  function tutorSettingCheck(key, label, checked) {
    return '<label class="tutor-setting-check"><input type="checkbox" data-tutor-setting="' + key + '"' + (checked ? ' checked' : '') + '> ' + label + '</label>';
  }
  function tutorSettingRange(key, label, value, min, max, step, display) {
    var shown = display == null ? value : display;
    return '<label class="tutor-setting-range">' + label + ' <output>' + esc(shown) + '</output><input type="range" min="' + min + '" max="' + max + '" step="' + step + '" data-tutor-setting="' + key + '" value="' + esc(value) + '"></label>';
  }
  function renderTutorAccessibility() {
    var box = $('#tutorAccessibilityControls');
    if (!box) return;
    var s = normalizeTutorSettings(ui.tutorSettings || (getTutorProfile().settings));
    box.innerHTML = tutorSettingRange('textSpeed', 'TEXT SPEED', s.textSpeed, 12, 60, 1, s.textSpeed + ' chars/s') +
      tutorSettingCheck('instantText', 'Instant text', s.instantText) +
      tutorSettingCheck('muteBleeps', 'Mute dialogue bleeps', s.muteBleeps) +
      tutorSettingCheck('muteClicks', 'Mute UI clicks', s.muteClicks) +
      tutorSettingCheck('muteGame', 'Mute game audio', s.muteGame) +
      tutorSettingRange('bleepVolume', 'Dialogue volume', s.bleepVolume, 0, 1, 0.05) +
      tutorSettingRange('clickVolume', 'Click volume', s.clickVolume, 0, 1, 0.05) +
      tutorSettingRange('gameVolume', 'Game audio volume', s.gameVolume, 0, 1, 0.05) +
      tutorSettingCheck('reduceMotion', 'Reduce motion', s.reduceMotion) +
      tutorSettingCheck('highContrast', 'High contrast', s.highContrast) +
      '<label class="tutor-setting-select">FONT SCALE <select data-tutor-setting="fontScale"><option value="small"' + (s.fontScale === 'small' ? ' selected' : '') + '>Small</option><option value="medium"' + (s.fontScale === 'medium' ? ' selected' : '') + '>Medium</option><option value="large"' + (s.fontScale === 'large' ? ' selected' : '') + '>Large</option></select></label>' +
      tutorSettingCheck('dyslexiaFriendly', 'Dyslexia-friendly font', s.dyslexiaFriendly) +
      tutorSettingCheck('plainLanguage', 'Plain-language tutorial summaries', s.plainLanguage) +
      '<p class="muted">Proficiency changes explanation depth, never text speed. Bleeps, clicks, and game audio have separate controls.</p>';
    var speed = box.querySelector('[data-tutor-setting="textSpeed"]');
    if (speed) {
      var output = speed.parentElement.querySelector('output');
      if (output) output.textContent = s.textSpeed + ' chars/s';
      speed.value = s.textSpeed;
    }
  }
  function handleTutorSettingInput(event) {
    var input = event.target;
    if (!input || !input.getAttribute) return;
    var key = input.getAttribute('data-tutor-setting');
    if (!key) return;
    var value = input.type === 'checkbox' ? input.checked : input.value;
    var settings = Object.assign({}, normalizeTutorSettings(ui.tutorSettings), ui.tutorProfile && ui.tutorProfile.settings);
    settings[key] = value;
    saveTutorProfile({ settings: settings });
    var output = input.parentElement && input.parentElement.querySelector('output');
    if (output) output.textContent = key === 'textSpeed' ? value + ' chars/s' : value;
  }

  /* ---------------- compact Tutor Bot introduction and speech ---------------- */
  function ensureTutorDialogue() {
    if (!Dialogue) return null;
    if (!tutorDialogue) {
      tutorDialogue = Dialogue.create({
        settings: getTutorProfile().settings,
        onFocus: function (focus) { applyTutorialFocus(focus); },
        onSettingsChange: function (settings) { saveTutorProfile({ settings: settings }); },
        onClose: function () {
          clearTutorBoardAnimation();
          if (ui.mode === 'local' && ui.screen === 'game' && !rendering) render();
        }
      });
    }
    return tutorDialogue;
  }
  function tutorCompanionEnabled(v) {
    if (!v || ui.screen !== 'game' || v.phase === 'lobby') return false;
    // The post-drill watch is deliberately public and compact. It may remain
    // visible over the tutorial-style match without restoring the old panel.
    if (ui.lessonWatch && ui.lessonWatch.active) return true;
    // Local match-first explanations replace the compact companion welcome and
    // the legacy in-match coaching controls. Explicit drills keep their flow.
    if (legacyTutorSidebarSuppressed()) return false;
    if (ui.mode === 'local') return !!(ui.practiceBot && ui.tutorMode);
    if (ui.mode === 'online') return !!(online.tutor && online.tutor.enabled);
    return false;
  }
  function ensureTutorCompanion() {
    if (!Dialogue || !Dialogue.createCompanion) return null;
    if (!tutorCompanion) {
      tutorCompanion = Dialogue.createCompanion({
        root: $('#tutorCompanion'),
        settings: getTutorProfile().settings,
        onSettingsChange: function (settings) { saveTutorProfile({ settings: settings }); },
        onTalk: function () {
          var v = currentView();
          var welcome = !!ui.tutorWelcomePending;
          if (welcome) ui.tutorWelcomePending = false;
          if (ui.lessonWatch && ui.lessonWatch.active) return {
            text: lessonWatchMessage(ui.lessonWatch), animation: currentTutorAnimation(v, { selector: '#turnPanel' }),
            autoHide: 6500
          };
          return {
            text: welcome ? "Hi, I'm Tutor Bot! Call me if you need me!" : tutorHint(v),
            animation: currentTutorAnimation(v, { selector: '#turnPanel' }),
            autoHide: welcome ? 3500 : undefined
          };
        },
        onAnimate: animateTutorBoard
      });
    }
    return tutorCompanion;
  }
  function stopTutorDialogue() {
    if (tutorDialogue) tutorDialogue.stop();
    if (tutorCompanion) tutorCompanion.stop();
    clearTutorBoardAnimation();
  }
  function currentTutorAnimation(v, focus) {
    var pid = ui.mode === 'online' ? online.seat : 0;
    var player = v && v.players && v.players[pid];
    var animation = { pid: pid, tile: player ? player.tile : 1 };
    if (focus && focus.tile != null) animation.tile = Number(focus.tile);
    if (focus && focus.selector && focus.selector !== '#board') animation.selector = focus.selector;
    return animation;
  }
  function eventTutorAnimation(event, before, after, action) {
    var pid = Number(event && event.pid);
    var beforePlayer = before && before.players ? before.players.filter(function (p) { return Number(p.i) === pid; })[0] : null;
    var afterPlayer = after && after.players ? after.players.filter(function (p) { return Number(p.i) === pid; })[0] : null;
    var animation = { pid: pid, tile: afterPlayer ? afterPlayer.tile : (beforePlayer ? beforePlayer.tile : 1) };
    if (beforePlayer && afterPlayer && Number(beforePlayer.tile) !== Number(afterPlayer.tile)) animation.fromTile = beforePlayer.tile;
    if (action && action.type === 'PLAY_CARD') animation.selector = '#handPanel';
    else if (action && action.type === 'END_TURN') animation.selector = '#turnPanel';
    return animation;
  }
  function clearTutorialFocus() {
    if (typeof document === 'undefined') return;
    document.body.classList.remove('tutorial-focus-active');
    var board = $('#board');
    if (board) {
      board.classList.remove('tutorial-camera-board', 'tutorial-camera-tile', 'tutorial-camera-dice', 'tutorial-camera-hand', 'tutorial-camera-turn', 'tutorial-camera-nemo', 'tutorial-camera-sequence', 'tutorial-camera-endgame');
      if (board.style) board.style.removeProperty('transform');
    }
    $$('.tutorial-focus-target').forEach(function (el) { el.classList.remove('tutorial-focus-target'); });
  }
  function clearTutorBoardAnimation() {
    if (ui.tutorAnimationTimer != null) clearTimeout(ui.tutorAnimationTimer);
    ui.tutorAnimationTimer = null;
    if (typeof document === 'undefined') return;
    $$('.tutor-tile-glow, .tutor-pawn-glide, .tutor-pawn-origin, .tutor-element-glow').forEach(function (el) {
      el.classList.remove('tutor-tile-glow', 'tutor-pawn-glide', 'tutor-pawn-origin', 'tutor-element-glow');
      if (el.style && el.style.removeProperty) {
        el.style.removeProperty('--tutor-from-x');
        el.style.removeProperty('--tutor-from-y');
      }
    });
    clearTutorialFocus();
  }
  function applyTutorialFocus(focus) {
    clearTutorBoardAnimation();
    if (!focus || !ui.tutorialMode || typeof document === 'undefined') return;
    var name = String(focus.focus || focus.type || 'board');
    var selector = focus.selector;
    if (!selector) {
      if (name === 'tile' && focus.tile != null) selector = '#board [data-tile="' + Number(focus.tile) + '"]';
      else if (name === 'dice') selector = '#turnPanel .die';
      else if (name === 'hand') selector = '#handPanel';
      else if (name === 'turn') selector = '#playersPanel';
      else if (name === 'nemo') selector = '#board .nemo';
      else if (name === 'sequence') selector = '#board [data-tile="3"]';
      else if (name === 'endgame') selector = '#board [data-tile="99"]';
      else selector = '#board';
    }
    var target = $(selector) || $('#board');
    if (!target) return;
    document.body.classList.add('tutorial-focus-active');
    target.classList.add('tutorial-focus-target', 'tutor-element-glow');
    if (target.hasAttribute('data-tile')) target.classList.add('tutor-tile-glow');
    var board = $('#board');
    if (board) {
      board.classList.add('tutorial-camera-' + name);
      var reduced = ui.tutorSettings.reduceMotion || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      if (!reduced) {
        board.style.transform = name === 'board' ? 'scale(1.025)' : 'scale(1.045)';
        board.style.transformOrigin = name === 'nemo' ? '50% 100%' : '50% 50%';
      }
    }
  }
  function animateTutorBoard(animation) {
    clearTutorBoardAnimation();
    // The match-first controller refreshes this hook after renderBoard() has
    // replaced the pawn/tile DOM. Keep the same effect attached to those new
    // nodes; the controller clears it on the next beat, not a fixed timer.
    if (matchFirst && matchFirst.currentAnimation && matchFirst.animationHold &&
        (!matchFirst.panelMode || matchFirst.panelMode === 'recap')) {
      applyTutorBoardAnimation(animation);
      return;
    }
    if (!animation || typeof document === 'undefined') return;
    applyTutorBoardAnimation(animation);
    ui.tutorAnimationTimer = setTimeout(clearTutorBoardAnimation, 900);
  }
  function applyTutorBoardAnimation(animation) {
    if (!animation || typeof document === 'undefined') return;
    var tile = animation.tile != null ? $('#board [data-tile="' + Number(animation.tile) + '"]') : null;
    var target = animation.selector ? $(animation.selector) : null;
    if (tile) tile.classList.add('tutor-tile-glow');
    if (target && target !== tile && target.id !== 'board') target.classList.add('tutor-element-glow');
    var pawn = animation.pid != null ? $('#board [data-pawn="' + Number(animation.pid) + '"]') : null;
    var manifestPawn = animation && Array.isArray(animation.effects) && animation.effects.some(function (name) {
      return ['pawn-glide', 'pawn-climb', 'pawn-slide', 'dragback'].indexOf(name) >= 0;
    });
    if (pawn && (manifestPawn || !(pawn.classList && pawn.classList.contains('flip-animating')))) {
      if (animation.fromTile != null && animation.tile != null && Number(animation.fromTile) !== Number(animation.tile)) {
        var from = $('#board [data-tile="' + Number(animation.fromTile) + '"]');
        if (from && from.getBoundingClientRect && pawn.getBoundingClientRect) {
          var a = from.getBoundingClientRect(), b = pawn.getBoundingClientRect();
          if (a.width && b.width) {
            pawn.style.setProperty('--tutor-from-x', (a.left + a.width / 2 - b.left - b.width / 2) + 'px');
            pawn.style.setProperty('--tutor-from-y', (a.top + a.height / 2 - b.top - b.height / 2) + 'px');
          }
        }
      }
      pawn.classList.add('tutor-pawn-glide');
      var pawnTile = pawn.closest ? pawn.closest('.tile') : null;
      if (pawnTile) pawnTile.classList.add('tutor-pawn-origin');
    }
  }
  function openTutorMessage(text, focus, illustration, image) {
    var v = currentView();
    if (!tutorCompanionEnabled(v)) return false;
    var companion = ensureTutorCompanion();
    if (!companion) return false;
    return companion.say(text, { animation: currentTutorAnimation(v, focus) });
  }
  // Retain the old helper for setup callers. In a match, speech always uses
  // the compact companion rather than reopening the introduction panel.
  function openTutorDialogue(lines, options) {
    lines = Array.isArray(lines) ? lines : [];
    if (!lines.length) return false;
    if (ui.screen === 'setup') {
      var dialogue = ensureTutorDialogue();
      if (!dialogue) return false;
      dialogue.start(lines, options || {});
      return dialogue.active;
    }
    var line = lines[lines.length - 1] || {};
    return openTutorMessage(line.text, line.focus, line.illustration, line.image);
  }
  function startTutorOnboarding() {
    var profile = getTutorProfile();
    var dialogue = ensureTutorDialogue();
    if (!dialogue || !dialogue.root) { startPracticeGame(false, ui.tutorLevel); return; }
    // An explicit replay is an active onboarding session too; do not let the
    // previously completed flag hide it after a reload.
    saveTutorProfile({ onboardingDone: false });
    ui.tutorIntroDone = false;
    stopBots();
    stopTutorDialogue();
    ui.tutorialMode = false;
    ui.tutorial = null;
    // The supplied recording ends after the retained yes response. Keep that
    // introduction and lead into the ordinary random-dice match. The current
    // tutorial is event-driven; the superseded fixed lesson director is not
    // started from this introduction.
    var start = dialogue.startRetainedOnboarding || dialogue.startOnboarding;
    if (!start) { startPracticeGame(false, ui.tutorLevel); return; }
    start.call(dialogue, {
      profile: profile,
      settings: ui.tutorSettings,
      onExperience: function (value, level, option) {
        // Choosing an answer is not completion. Keep the introduction open and
        // persist the answer without hiding it on the next page load.
        saveTutorProfile({ proficiency: option && option.proficiency != null ? option.proficiency : ui.tutorProficiency, experience: value });
      },
      onTutorialChoice: function (choice) {
        saveTutorProfile({ tutorialAccepted: choice === 'yes' });
      },
      onDecline: function () {
        // Return to ordinary practice setup without starting a Tutor match.
        ui.practiceMode = 'bots';
        renderPracticeMode();
      },
      onDone: function (result) {
        var previous = getTutorProfile();
        var accepted = result.tutorial == null ? previous.tutorialAccepted : result.tutorial === 'yes';
        var saved = saveTutorProfile({
          proficiency: result.proficiency, experience: result.experience,
          tutorialAccepted: accepted, tutorialBeat: 'welcome',
          onboardingDone: true, settings: result.settings
        });
        ui.tutorIntroDone = true;
        ui.tutorWelcomeKey = '';
        ui.tutorWelcomePending = false;
        ui.tutorReactionAt = null;
        if (result.exit) {
          // EXIT is a real exit, not an accidental match start. Keep the
          // completed profile so the introduction does not auto-open again.
          if (matchFirst) matchFirst.stop();
          go('setup');
          return;
        }
        // Skip and the retained FINISH action both lead into the same ordinary
        // local match; startMatchFirst() then supplies the visual-novel beats.
        startPracticeGame(false, saved.level);
      }
    });
  }
  function tutorLevelText(level, beginner, intermediate, advanced) {
    return level === 'beginner' ? beginner : (level === 'advanced' ? advanced : intermediate);
  }
  function tutorDefaultLessonKey() {
    if (ui.tutorProfile && ui.tutorProfile.lessonKey) return ui.tutorProfile.lessonKey;
    if (ui.tutorProficiency >= 5) return 'lesson6';
    if (ui.tutorProficiency === 4) return 'lesson5';
    if (ui.tutorProficiency === 3) return 'lesson2';
    return 'lesson1';
  }
  function showTutorMatchWelcome() {
    if (ui.tutorialMode || (ui.lessonWatch && ui.lessonWatch.active) || legacyTutorSidebarSuppressed()) return false;
    var v = currentView();
    if (!tutorCompanionEnabled(v) || v.phase === 'gameover') return false;
    var key;
    if (ui.mode === 'local') key = 'local:' + String(ui.localState.analysisGameId || ui.localState.tutorReviewGameId || 'active');
    else key = 'online:' + online.code + ':' + String(online.analysis && online.analysis.summary && online.analysis.summary.gameId || 'active');
    if (ui.tutorWelcomeKey === key) return false;
    ui.tutorWelcomeKey = key;
    // Arm the welcome without speaking. The match starts with only the TB
    // icon; the first icon click emits the exact compact welcome line.
    ui.tutorWelcomePending = true;
    var companion = ensureTutorCompanion();
    if (!companion) return false;
    companion.clearMessage();
    companion.setVisible(true);
    return true;
  }
  function lessonWatchMessage(watch) {
    if (!watch) return '';
    var status = watch.status === 'met' ? 'lesson fulfilled' :
      (watch.status === 'practice' ? 'a useful practice cue' : 'watching public moves');
    return 'Lesson watch · ' + watch.title + ': ' + status + '. ' + (watch.evidence || '');
  }
  function lessonWatchBadgeHtml() {
    var watch = ui.lessonWatch;
    if (!watch || !watch.active) return '';
    var status = watch.status === 'met' ? 'LESSON FULFILLED' :
      (watch.status === 'practice' ? 'PRACTICE CUE' : 'WATCHING PUBLIC MOVES');
    return '<div class="lesson-watch-badge" role="status" aria-live="polite"><b>TUTOR WATCH · ' + esc(watch.title) + '</b>' +
      '<span>' + esc(status) + '</span><p>' + esc(watch.evidence || '') + '</p></div>';
  }
  function activatePendingLessonWatch() {
    if (!Coach || !ui.pendingLessonWatch) return null;
    var state = ui.mode === 'local' ? ui.localState : (ui.mode === 'online' ? online.state : null);
    if (!state || (ui.mode === 'online' && state.phase === 'lobby')) return null;
    var seat = ui.mode === 'online' ? online.seat : 0;
    var gameId = ui.mode === 'online' ? String(online.code || '') : String(ui.localState && (ui.localState.analysisGameId || ui.localState.tutorReviewGameId) || 'active');
    var watch = Coach.createLessonWatch(ui.pendingLessonWatch.drillId, { seat: seat, version: state.version, gameId: gameId });
    if (!watch) return null;
    watch.active = true;
    ui.lessonWatch = watch;
    ui.pendingLessonWatch = null;
    ui.tutorWelcomeKey = ''; ui.tutorWelcomePending = false;
    var v = currentView(), companion = ensureTutorCompanion();
    if (companion && v) {
      companion.setVisible(true);
      companion.say(lessonWatchMessage(watch), { animation: currentTutorAnimation(v, { selector: '#turnPanel' }), autoHide: 6500 });
    }
    return watch;
  }
  function updateLessonWatch(before, after, action) {
    if (!Coach || !ui.lessonWatch || !ui.lessonWatch.active || !after) return;
    var previous = ui.lessonWatch;
    var next = Coach.observeLessonWatch(previous, before, after, action || {});
    if (!next || next === previous) return;
    var changed = next.status !== previous.status || next.evidence !== previous.evidence || next.matchOver !== previous.matchOver;
    ui.lessonWatch = next;
    if (changed) {
      var v = currentView(), companion = ensureTutorCompanion();
      if (companion && v && tutorCompanionEnabled(v)) companion.say(next.evidence, {
        animation: currentTutorAnimation(v, { selector: '#turnPanel' }), autoHide: 5000
      });
    }
  }
  function clearLessonWatch() {
    ui.lessonWatch = null;
    if (tutorCompanion) tutorCompanion.clearMessage();
  }
  function renderTutorCompanion(v) {
    // Do not construct the legacy companion in an ordinary match-first game.
    // A post-drill lesson watch is the one intentional compact exception.
    if (legacyTutorSidebarSuppressed() && !(ui.lessonWatch && ui.lessonWatch.active)) {
      if (tutorCompanion) tutorCompanion.setVisible(false);
      return;
    }
    var companion = ensureTutorCompanion();
    if (companion) companion.setVisible(tutorCompanionEnabled(v));
  }
  function cleanAnalysisEvent(event) {
    if (!MoveAnalysis || !event) return null;
    try { return MoveAnalysis.sanitizeEvent(event); }
    catch (e) { return null; }
  }
  function tutorReactionText(event) {
    var label = event.chosen && event.chosen.label ? event.chosen.label : 'that move';
    var tier = String(event.tier || '');
    var why = event.why || 'Review the public situation at this decision point and name the trade-off you would choose next time.';
    if (tier === 'forced') return 'Forced move: ' + label + '. ' + why;
    return String(event.tierLabel || 'Move review') + ': ' + label + '. ' + why;
  }
  function maybeTutorMoveReaction(event, before, after, action, fromBot) {
    if (lessonWatchActive()) return false;
    if (fromBot || !action || (matchFirst && matchFirst.isBusy())) return false;
    event = cleanAnalysisEvent(event);
    if (!event || !event.scored || event.privateOptions || event.tier === 'unscored' || event.pid == null) return false;
    var seat = ui.mode === 'online' ? online.seat : 0;
    if (Number(event.pid) !== Number(seat) || !tutorCompanionEnabled(currentView())) return false;
    var now = Date.now();
    if (ui.tutorReactionAt != null && now - Number(ui.tutorReactionAt) < 8000) return false;
    // Reactions are deliberately rare. The existing rating/tier is the only
    // input to the copy; private choices and unscored actions never speak.
    if (Math.random() >= 0.14) return false;
    ui.tutorReactionAt = now;
    var companion = ensureTutorCompanion();
    if (!companion) return false;
    return companion.say(tutorReactionText(event), { animation: eventTutorAnimation(event, before, after, action), autoHide: 4500 });
  }

  /* ---------------- jazz playlist (optional) ---------------- */
  // The recordings live in assets/jazz and are unpacked from assets.zip. Keep
  // this list as data, rather than embedding 19 MP3s in the standalone HTML.
  var jazzTracks = Array.isArray(window.VUSAL_JAZZ_TRACKS) ? window.VUSAL_JAZZ_TRACKS : [];
  var jazzAudio = null, jazzOn = false, jazzTrack = null;
  var jazzQueue = [], jazzQueueIndex = -1, jazzRequest = 0;
  var jazzShared = null, jazzSharedKey = '', jazzBlocked = false, jazzStarting = false;

  function jazzById(id) {
    for (var i = 0; i < jazzTracks.length; i++) {
      if (jazzTracks[i].id === String(id)) return jazzTracks[i];
    }
    return null;
  }
  function jazzShuffled() {
    var list = jazzTracks.slice();
    for (var i = list.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = list[i]; list[i] = list[j]; list[j] = tmp;
    }
    return list;
  }
  function jazzNextLocalTrack() {
    if (!jazzTracks.length) return null;
    if (!jazzQueue.length || jazzQueueIndex >= jazzQueue.length - 1) {
      var previous = jazzTrack;
      jazzQueue = jazzShuffled();
      // Do not repeat the last recording when a fresh shuffled bag begins.
      if (jazzQueue.length > 1 && previous && jazzQueue[0].id === previous.id) {
        var swap = 1 + Math.floor(Math.random() * (jazzQueue.length - 1));
        var tmp = jazzQueue[0]; jazzQueue[0] = jazzQueue[swap]; jazzQueue[swap] = tmp;
      }
      jazzQueueIndex = 0;
    } else {
      jazzQueueIndex += 1;
    }
    return jazzQueue[jazzQueueIndex];
  }
  function updateJazzButton() {
    var button = $('#jazzBtn');
    if (!button) return;
    button.style.textDecoration = jazzOn ? 'underline' : 'none';
    button.setAttribute('aria-pressed', jazzOn ? 'true' : 'false');
    button.title = jazzTrack
      ? jazzTrack.artist + ' — ' + jazzTrack.title + (jazzBlocked ? ' · click JAZZ to play' : '')
      : 'Optional recording playlist';
  }
  function jazzPlayFailed(request) {
    if (request !== jazzRequest) return;
    // A different player may have started the shared track without a user
    // gesture on this device. The next JAZZ tap retries playback directly.
    jazzBlocked = true;
    updateJazzButton();
    toast('CLICK JAZZ TO START AUDIO');
  }
  function jazzEnsureAudio() {
    if (jazzAudio) return jazzAudio;
    jazzAudio = document.createElement('audio');
    var audioSettings = normalizeTutorSettings(getTutorProfile().settings);
    jazzAudio.volume = audioSettings.gameVolume;
    jazzAudio.muted = !!audioSettings.muteGame;
    jazzAudio.preload = 'auto';
    jazzAudio.addEventListener('play', function () {
      if (!jazzOn) return;
      jazzBlocked = false;
      updateJazzButton();
    });
    jazzAudio.addEventListener('ended', function () {
      if (!jazzOn || !jazzTrack) return;
      if (ui.mode === 'online' && online.token) {
        // Online rooms deliberately share one recording, not a playlist.
        jazzOn = false;
        jazzBlocked = false;
        updateJazzButton();
        toast('JAZZ ENDED — NO AUTOMATIC NEXT TRACK ONLINE');
        return;
      }
      var next = jazzNextLocalTrack();
      if (next) playJazzTrack(next, { restart: true });
    });
    jazzAudio.addEventListener('error', function () {
      if (!jazzOn || !jazzTrack || jazzAudio.dataset.jazzId !== jazzTrack.id) return;
      jazzBlocked = true;
      updateJazzButton();
      toast('JAZZ FILE COULD NOT BE LOADED — CHECK assets/jazz');
    });
    return jazzAudio;
  }
  function playJazzTrack(track, options) {
    options = options || {};
    if (!track) { toast('JAZZ ASSETS ARE MISSING — UNPACK assets.zip'); return; }
    var audio = jazzEnsureAudio();
    var request = ++jazzRequest;
    jazzTrack = track;
    jazzOn = true;
    jazzBlocked = false;
    audio.dataset.jazzId = track.id;
    if (audio.getAttribute('src') !== track.file) {
      audio.src = track.file;
      audio.load();
    }
    if (options.restart || audio.ended) {
      try { audio.currentTime = 0; } catch (e) {}
    }
    var offset = Math.max(0, Number(options.offset) || 0);
    if (offset > 0) {
      var seek = function () {
        if (request !== jazzRequest) return;
        try {
          if (isFinite(audio.duration)) audio.currentTime = Math.min(offset, Math.max(0, audio.duration));
          else audio.currentTime = offset;
        } catch (e) {}
      };
      if (audio.readyState >= 1) seek();
      else audio.addEventListener('loadedmetadata', seek, { once: true });
    }
    updateJazzButton();
    try {
      var playing = audio.play();
      if (playing && playing.catch) playing.catch(function () { jazzPlayFailed(request); });
    } catch (e) { jazzPlayFailed(request); }
  }
  function stopJazz() {
    jazzRequest += 1;
    jazzOn = false;
    jazzBlocked = false;
    jazzStarting = false;
    jazzSharedKey = '';
    if (jazzAudio) {
      jazzAudio.pause();
      try { jazzAudio.currentTime = 0; } catch (e) {}
    }
    updateJazzButton();
  }
  function applyOnlineJazz(shared) {
    if (ui.mode !== 'online' || !online.token) return;
    jazzShared = shared || null;
    if (!shared || !shared.on) {
      if (jazzOn || (jazzAudio && !jazzAudio.paused)) stopJazz();
      jazzSharedKey = '';
      updateJazzButton();
      return;
    }
    var track = jazzById(shared.track);
    if (!track) {
      stopJazz();
      toast('JAZZ ASSETS ARE MISSING — UNPACK assets.zip');
      return;
    }
    var key = [shared.track, shared.startedAt, shared.revision].join(':');
    if (key === jazzSharedKey) return;
    jazzSharedKey = key;
    var audio = jazzEnsureAudio();
    var alreadyPlaying = jazzOn && jazzTrack && jazzTrack.id === track.id && audio && !audio.paused && !audio.ended;
    if (alreadyPlaying) {
      jazzBlocked = false;
      updateJazzButton();
      return;
    }
    var startedAt = Number(shared.startedAt) || Date.now();
    var offset = Math.max(0, (Date.now() - startedAt) / 1000);
    playJazzTrack(track, { offset: offset, restart: false });
  }
  function toggleJazz(forceOn) {
    var onlineMode = ui.mode === 'online' && !!online.token;
    var want = forceOn === true ? true : !jazzOn;
    if (!onlineMode && jazzBlocked && jazzTrack) {
      playJazzTrack(jazzTrack, { restart: false });
      return;
    }
    if (onlineMode) {
      var shared = jazzShared || online.jazz;
      // If autoplay was blocked, this tap is the required user gesture. Do
      // not accidentally turn the room's shared music off instead.
      if (jazzBlocked && shared && shared.on) {
        var blockedTrack = jazzById(shared.track);
        if (blockedTrack) {
          var blockedAt = Number(shared.startedAt) || Date.now();
          playJazzTrack(blockedTrack, { offset: Math.max(0, (Date.now() - blockedAt) / 1000), restart: false });
          return;
        }
      }
      if (jazzStarting) return;
      if (forceOn === true && jazzOn && jazzTrack && !jazzBlocked) return;
      if (!want) {
        var oldTrack = jazzTrack;
        stopJazz();
        jazzShared = { on: false, track: oldTrack ? oldTrack.id : null, startedAt: 0, revision: 0 };
        online.jazz = jazzShared;
        postAction({ type: 'JAZZ', on: false, track: oldTrack ? oldTrack.id : null });
        toast('JAZZ OFF');
        return;
      }
      if (shared && shared.on) {
        var sharedTrack = jazzById(shared.track);
        if (sharedTrack) {
          var sharedAt = Number(shared.startedAt) || Date.now();
          playJazzTrack(sharedTrack, {
            offset: Math.max(0, (Date.now() - sharedAt) / 1000),
            restart: !!(jazzAudio && jazzAudio.ended)
          });
          return;
        }
      }
      if (!jazzTracks.length) { toast('JAZZ ASSETS ARE MISSING — UNPACK assets.zip'); return; }
      // The server chooses the recording and broadcasts it to every seat.
      // Playback follows that response; no client independently picks a track.
      jazzStarting = true;
      postAction({ type: 'JAZZ', on: true }).then(function () { jazzStarting = false; });
      toast('JAZZ ON');
      return;
    }
    if (want === jazzOn && jazzOn) {
      if (forceOn === true && jazzAudio && jazzAudio.paused && jazzTrack) playJazzTrack(jazzTrack, { restart: false });
      return;
    }
    if (want) {
      var localTrack = jazzNextLocalTrack();
      if (localTrack) playJazzTrack(localTrack, { restart: true });
      else toast('JAZZ ASSETS ARE MISSING — UNPACK assets.zip');
    } else {
      stopJazz();
      toast('JAZZ OFF');
    }
  }
  function savePrefs() {
    try {
      storageSet('vusal.light', ui.light ? '1' : '0');
      storageSet('vusal.noPrivacy', ui.noPrivacy ? '1' : '0');
      storageSet('vusal.autoBotTurns', ui.autoBotTurns ? '1' : '0');
    } catch (e) {}
  }
  function setAutoBotTurns(checked) {
    ui.autoBotTurns = !!checked;
    savePrefs();
    // Do not leave a scheduled timer running after the preference changes.
    stopBots();
    if (ui.screen === 'game') render();
    else renderPracticeMode();
  }
  function toast(msg) {
    var t = $('#toast');
    t.style.background = 'var(--ink)';
    t.style.color = 'var(--paper)';
    t.textContent = msg;
    t.hidden = false;
    t.classList.remove('animate');
    void t.offsetWidth;
    t.classList.add('animate');
    clearTimeout(ui.toastAnimationTimer);
    ui.toastAnimationTimer = setTimeout(function () { t.classList.remove('animate'); }, 220);
    clearTimeout(ui.toastTimer);
    ui.toastTimer = setTimeout(function () { t.hidden = true; }, 1900);
  }
  function cardToast(kind, id, text, actor, imgUrl) {
    var badge = kind === 'draw' ? 'DREW' : kind === 'play' ? 'PLAYED' : kind === 'effect' ? 'EFFECT' : 'CARD';
    var item = {
      kind: kind,
      badge: badge,
      id: id ? String(id).toUpperCase() : '',
      actor: actor || '',
      text: text || '',
      img: imgUrl || (id && C[String(id).toLowerCase()] ? C[String(id).toLowerCase()].img : '')
    };
    var tail = ui.cardBannerQueue[ui.cardBannerQueue.length - 1];
    if (tail && tail.kind === item.kind && tail.id === item.id && tail.actor === item.actor && tail.text === item.text) return;
    ui.cardBannerQueue.push(item);
    if (ui.cardBannerQueue.length > 8) ui.cardBannerQueue.shift();
    renderCardBanner();
  }
  function shiftCardBanner() {
    if (!ui.cardBannerQueue.length) return;
    ui.cardBannerQueue.shift();
    renderCardBanner();
  }
  function clearCardBanners() {
    ui.cardBannerQueue = [];
    renderCardBanner();
  }
  function renderCardBanner(v) {
    var el = $('#cardBanner');
    if (!el) return;
    var ov = $('#overlay');
    if (ui.screen !== 'game' || !ui.cardBannerQueue.length || (ov && !ov.hidden) || (v && (v.banner || v.reveal || v.prompt || v.gameover))) {
      el.hidden = true;
      el.innerHTML = '';
      el.classList.remove('animate');
      ui.cardBannerSignature = '';
      return;
    }
    var b = ui.cardBannerQueue[0];
    var wasHidden = el.hidden;
    var signature = [b.kind, b.id, b.actor, b.text, ui.cardBannerQueue.length].join('|');
    var shouldAnimate = wasHidden || ui.cardBannerSignature !== signature;
    el.className = 'card-banner' + (b.kind === 'effect' ? ' alert' : '');
    el.hidden = false;
    var countTag = ui.cardBannerQueue.length > 1 ? '<span>1 OF ' + ui.cardBannerQueue.length + '</span>' : '';
    var thumb = b.img ? '<img src="' + esc(b.img) + '" alt="' + esc(b.id) + '">' : '';
    var title = (b.actor ? esc(b.actor) + ' · ' : '') + esc(b.badge) + (b.id ? ' ' + esc(b.id) : '');
    el.innerHTML = thumb +
      '<div class="cb-body">' +
      '<div class="cb-kicker"><span>' + title + '</span>' + countTag + '</div>' +
      '<div class="cb-text">' + esc(b.text) + '</div>' +
      '<div class="cb-actions">' +
      '<button type="button" class="primary small" data-dismiss-cb>' + (ui.cardBannerQueue.length > 1 ? 'NEXT (' + (ui.cardBannerQueue.length - 1) + ' MORE)' : 'GOT IT') + '</button>' +
      '<button type="button" class="ghost small" data-openlog>LOG</button>' +
      '</div></div>';
    ui.cardBannerSignature = signature;
    if (shouldAnimate) {
      el.classList.add('animate');
      clearTimeout(ui.cardBannerTimer);
      ui.cardBannerTimer = setTimeout(function () { el.classList.remove('animate'); }, 360);
    }
  }

  /* ---------------- navigation ---------------- */
  function go(screen) {
    if (screen === 'game' && ui.mode === 'menu') screen = 'setup';
    if (screen !== 'game' && matchFirst) matchFirst.stop();
    ui.screen = screen;
    render();
    // Setup can be scrolled before START. Do not carry that offset into the
    // match, where it hides the board rows and their animated pawn targets.
    if (screen === 'game' && typeof window !== 'undefined' && window.scrollTo) window.scrollTo(0, 0);
  }
  function render() {
    if (rendering) return;
    rendering = true;
    try {
      if (ui.mode === 'online' && online.state && online.state.phase !== 'lobby' && ui.screen === 'setup') ui.screen = 'game';
      if (ui.screen !== 'setup') ui.drillMenuOpen = false;
      $$('.screen').forEach(function (s) { s.classList.toggle('active', s.id === 'screen-' + ui.screen); });
      $$('.nav-btn').forEach(function (b) { b.classList.toggle('on', b.dataset.screen === ui.screen); });
      // Never let a game overlay (privacy, reveal, prompt, game over) linger over another screen.
      if (ui.screen !== 'game') {
        var ov = $('#overlay');
        ov.hidden = true; ov.innerHTML = '';
        ov.classList.remove('passive', 'privacy-screen', 'overlay-animate');
        ui.overlaySignature = '';
        ui.confirmCard = null;
        ui.logModalOpen = false;
        $('#mobileBar').hidden = true;
        renderCardBanner();
      }
      $('#leaveMatch').hidden = ui.screen !== 'game' || !(ui.mode === 'local' || ui.mode === 'online');
      $('#modeBadge').textContent = ui.mode === 'local'
        ? (ui.tutorMode ? 'TUTOR' : (ui.practiceBot ? 'PRACTICE' : 'PASS & PLAY'))
        : (ui.mode === 'online' ? 'ROOM ' + online.code + ' · SEAT ' + (online.seat + 1) : 'NO GAME');
      if (ui.screen === 'setup') renderMenu();
      if (ui.screen === 'game') renderGame();
      if (ui.screen === 'cards') renderCards();
      renderDrillMenu();
      if (ui.screen !== 'game' && tutorCompanion) tutorCompanion.setVisible(false);
      if (ui.tutorialMode && ui.tutorial && ui.tutorial.paused && ui.tutorial.currentFocus) applyTutorialFocus(ui.tutorial.currentFocus);
    } finally { rendering = false; }
  }

  /* ---------------- menu ---------------- */
  function renderNames() {
    var box = $('#localNames');
    var html = '';
    for (var i = 0; i < ui.localPlayers; i++) {
      html += '<label class="field">PLAYER ' + (i + 1) + '<input class="localName" data-i="' + i + '" maxlength="24" placeholder="Player ' + (i + 1) + '"></label>';
    }
    box.innerHTML = html;
  }
  function renderMenu() {
    var saved = null;
    try { saved = storageGet('vusal.local'); } catch (e) {}
    $('#resumeLocal').hidden = !saved;
    renderPracticeMode();
    renderWinningScenario();
    if (ui.mode === 'online') renderRoomCard();
  }
  function selectedPlayers(sel) {
    var b = $(sel + ' button.on');
    return b ? Number(b.dataset.n) : 2;
  }
  function renderPracticeMode() {
    var tutor = ui.practiceMode === 'tutor';
    $$('#practiceMode button').forEach(function (b) {
      b.classList.toggle('on', b.dataset.mode === ui.practiceMode);
    });
    var botsLabel = $('#practiceBotsLabel');
    if (botsLabel) botsLabel.hidden = tutor;
    var help = $('#practiceModeHelp');
    if (help) help.textContent = tutor ? TUTOR_DIALOGUE.tutorSetup : TUTOR_DIALOGUE.botSetup;
    var start = $('#startPractice');
    if (start) start.textContent = tutor ? 'START TUTOR' : 'START PRACTICE';
    var decline = $('#declinePracticeTutorial');
    if (decline) decline.hidden = !tutor;
    var autoBotTurns = $('#autoBotTurns');
    if (autoBotTurns) autoBotTurns.checked = ui.autoBotTurns;
    var drills = $('#tutorDrills');
    if (drills) {
      var drillList = tutor && Coach ? (Coach.publicDrills ? Coach.publicDrills() : Coach.DRILLS) : [];
      if (!drillList.length) ui.drillMenuOpen = false;
      drills.hidden = !drillList.length;
      drills.innerHTML = drillList.length
        ? '<button type="button" class="ghost small drill-menu-trigger" data-open-drill-menu aria-haspopup="dialog" aria-controls="drillMenu">GUIDED DRILLS · ' + drillList.length + '</button>'
        : '';
    }
    var accessibility = $('#tutorAccessibility');
    if (accessibility) accessibility.hidden = !tutor;
    if (tutor) renderTutorAccessibility();
  }
  function drillMenuHtml() {
    if (!Coach) return '';
    var drills = Coach.publicDrills ? Coach.publicDrills() : Coach.DRILLS;
    return '<div class="drill-menu-backdrop" data-close-drill-menu></div>' +
      '<section class="drill-menu-card" role="dialog" aria-modal="true" aria-labelledby="drillMenuTitle" tabindex="-1">' +
      '<div class="drill-menu-head"><div><div class="kicker">TUTOR · GUIDED DRILLS</div><h2 id="drillMenuTitle">CHOOSE A SCENARIO</h2></div>' +
      '<button type="button" class="ghost small" data-close-drill-menu aria-label="Close guided drills">CLOSE</button></div>' +
      '<p class="muted">Choose one bounded scenario. The setup menu stays clear while you decide.</p>' +
      '<div class="drill-menu-list">' + drills.map(function (d) {
        return '<button type="button" class="drill-menu-item" data-drill="' + esc(d.id) + '" title="' + esc(d.instruction) + '">' +
          '<b>' + esc(d.title) + '</b><span>' + esc(d.instruction) + '</span></button>';
      }).join('') + '</div>' +
      '<div class="drill-menu-footer"><button type="button" class="ghost small" data-replay-tutor-intro>REPLAY TUTOR INTRO</button>' +
      '<button type="button" class="ghost small" data-close-drill-menu>CLOSE</button></div></section>';
  }
  function renderDrillMenu() {
    var menu = $('#drillMenu');
    if (!menu) return;
    var open = !!(ui.drillMenuOpen && ui.screen === 'setup' && ui.practiceMode === 'tutor' && Coach);
    menu.hidden = !open;
    if (!open) { menu.innerHTML = ''; return; }
    var html = drillMenuHtml();
    if (menu.innerHTML !== html) menu.innerHTML = html;
  }
  function openDrillMenu() {
    if (!Coach || ui.screen !== 'setup' || ui.practiceMode !== 'tutor') return;
    ui.drillMenuOpen = true;
    renderDrillMenu();
    var card = $('#drillMenu .drill-menu-card');
    if (card && card.focus) card.focus();
  }
  function closeDrillMenu(restoreFocus) {
    var wasOpen = ui.drillMenuOpen;
    ui.drillMenuOpen = false;
    renderDrillMenu();
    if (wasOpen && restoreFocus !== false) {
      var trigger = $('#tutorDrills [data-open-drill-menu]');
      if (trigger && trigger.focus) trigger.focus();
    }
  }
  function stopBots() {
    clearTimeout(ui.botTimer);
    ui.botTimer = null;
    ui.botBusy = false;
  }
  function startLocal(resume) {
    stopBots();
    stopTutorDialogue();
    ui.tutorWelcomeKey = ''; ui.tutorWelcomePending = false; ui.tutorReactionAt = null;
    ui.tutorialMode = false;
    ui.tutorial = null;
    ui.drill = null;
    if (!ui.pendingLessonWatch) clearLessonWatch();
    ui.prevState = null;
    clearCardBanners();
    ui.logModalOpen = false;
    ui.highlightedCite = null;
    ui.tutorSession = null;
    ui.tutorReview = null;
    ui.tutorReviewOpen = false;
    ui.localAnalysis = null; ui.analysisPreviewKey = ''; ui.analysisPreview = null;
    ui.tutorNote = ''; ui.tutorNoteVersion = -1;
    if (resume) {
      try {
        var raw = storageGet('vusal.local');
        if (!raw) return;
        ui.localState = JSON.parse(raw);
        ui.localState.history = [];
        ui.practiceBot = !!(ui.localState.cfg && ui.localState.cfg.practiceBot);
        ui.tutorMode = !!(ui.localState.cfg && ui.localState.cfg.tutorMode);
        var legacyTutorial = !!(ui.localState.cfg && ui.localState.cfg.tutorialMode);
        if (legacyTutorial) {
          // Older builds stored a fixed ten-chapter tutorial in the save file.
          // Keep the match, but resume it through the current event-driven
          // Tutor flow instead of reviving the superseded lesson director.
          ui.practiceBot = true;
          ui.tutorMode = true;
          ui.localState.cfg.practiceBot = true;
          ui.localState.cfg.tutorMode = true;
          ui.localState.cfg.tutorialMode = false;
        }
        ui.tutorialMode = false;
        ui.tutorial = null;
        ui.practiceMode = ui.tutorMode ? 'tutor' : 'bots';
        if (ui.practiceBot) ui.noPrivacy = true;
      } catch (e) { toast('SAVED GAME UNREADABLE'); return; }
    } else {
      var names = $$('.localName').map(function (i) { return i.value.trim(); });
      var cfg = {
        players: ui.localPlayers, names: names,
        manualDice: $('#optManual').checked, exactFinish: $('#optExact').checked,
        sequenceWin: $('#optSequence').checked, showMarkers: $('#optMarkers').checked,
        practiceBot: false, tutorMode: false
      };
      ui.noPrivacy = $('#optPrivacy').checked;
      ui.practiceBot = false;
      ui.tutorMode = false;
      ui.practiceMode = 'bots';
      savePrefs();
      ui.localState = E.newGame(cfg);
      E.apply(ui.localState, { type: 'START' });
    }
    ui.mode = 'local';
    ui.privacySeat = ui.noPrivacy ? focusSeat() : null;
    ui.confirmCard = null;
    if (ui.practiceBot && ui.tutorMode && !lessonWatchActive()) ensureTutorSession();
    ensureLocalAnalysis();
    activatePendingLessonWatch();
    saveLocal();
    go('game');
    startMatchFirst(ui.localState, resume);
    if (!resume) showTutorMatchWelcome();
  }
  function startPractice(refuseTutorial) {
    if (refuseTutorial) {
      ui.practiceMode = 'bots';
      renderPracticeMode();
    }
    if (ui.practiceMode === 'tutor' && !ui.tutorIntroDone) {
      startTutorOnboarding();
      return;
    }
    startPracticeGame(false, ui.tutorLevel);
  }
  function sanitizeTutorialDeck(state) {
    if (!state) return;
    var excluded = ['gc10', 'bc30', 'vc20'];
    function allowed(card) { return card && excluded.indexOf(String(card.id || '').toLowerCase()) < 0; }
    if (Array.isArray(state.deck)) state.deck = state.deck.filter(allowed);
    if (Array.isArray(state.discard)) state.discard = state.discard.filter(allowed);
    if (Array.isArray(state.queue)) state.queue = state.queue.filter(allowed);
    (state.players || []).forEach(function (player) {
      if (Array.isArray(player.hand)) player.hand = player.hand.filter(allowed);
    });
  }
  function startPracticeGame(tutorial, level, options) {
    // Keep the legacy call signature, but retire its fixed-scenario mode. Any
    // remaining caller gets the ordinary Tutor match and event-driven lines.
    tutorial = false;
    stopBots();
    resetInteractionVisuals();
    stopTutorDialogue();
    ui.tutorWelcomeKey = ''; ui.tutorWelcomePending = false; ui.tutorReactionAt = null;
    ui.drill = null;
    if (!ui.pendingLessonWatch) clearLessonWatch();
    ui.prevState = null;
    clearCardBanners();
    ui.logModalOpen = false;
    ui.highlightedCite = null;
    var name = $('#practiceName').value.trim() || 'Player 1';
    var tutor = ui.practiceMode === 'tutor';
    // The core tutorial has one gentle opponent. Tutor Bot is an overlay coach,
    // never a participant in the match.
    var nBots = tutor ? 1 : selectedPlayers('#practiceBots');
    var totalPlayers = 1 + nBots;
    var names = [name];
    for (var i = 1; i <= nBots; i++) names.push(tutor ? 'Tutor Bot' : 'Bot ' + (i + 1));
    var cfg = {
      players: totalPlayers, names: names,
      manualDice: false, exactFinish: $('#optPracticeExact').checked,
      sequenceWin: $('#optPracticeSequence').checked, showMarkers: $('#optPracticeMarkers').checked,
      practiceBot: true, tutorMode: tutor, tutorialMode: false,
      tutorProficiency: getTutorProfile().proficiency
    };
    ui.localState = E.newGame(cfg);
    E.apply(ui.localState, { type: 'START' });
    ui.mode = 'local';
    ui.privacySeat = null;
    ui.noPrivacy = true;
    ui.confirmCard = null;
    ui.practiceBot = true;
    ui.tutorMode = tutor;
    ui.tutorialMode = false;
    ui.tutorLevel = level || ui.tutorLevel || 'beginner';
    ui.tutorProficiency = getTutorProfile().proficiency;
    ui.tutorial = null;
    ui.tutorLesson = 0;
    ui.tutorLessonManual = false;
    ui.tutorNote = ''; ui.tutorNoteVersion = -1;
    ui.tutorSession = null;
    ui.tutorReview = null;
    ui.tutorReviewOpen = false;
    ui.localAnalysis = null; ui.analysisPreviewKey = ''; ui.analysisPreview = null;
    if (tutor && R && !lessonWatchActive()) {
      ui.localState.tutorReviewGameId = R.makeId();
      ui.tutorSession = R.createSession(ui.localState, ui.localState.tutorReviewGameId);
      saveTutorSession();
    }
    ensureLocalAnalysis();
    activatePendingLessonWatch();
    saveLocal();
    go('game');
    startMatchFirst(ui.localState, false);
    showTutorMatchWelcome();
  }
  /* ---------------- guided tutorial director ---------------- */
  function cloneTutorialState(state) {
    if (!state) return null;
    try { return JSON.parse(JSON.stringify(state)); } catch (e) { return null; }
  }
  function saveTutorialProgress() {
    if (!ui.tutorialMode || !ui.tutorial || !ui.tutorial.director) return;
    var director = ui.tutorial.director;
    saveTutorProfile({
      tutorialAccepted: !director.finished,
      tutorialBeat: director.current ? director.current.id : 'welcome',
      tutorialDirector: director.toJSON(),
      onboardingDone: true
    });
  }
  function tutorialEventFor(action, before, after) {
    action = action || {};
    after = after || {};
    var actionType = String(action.type || '').toUpperCase();
    var event = { type: actionType.toLowerCase() };
    var eventTile = null;
    var seat = action.seat == null ? 0 : Number(action.seat);
    var beforePlayer = before && before.players ? before.players[seat] : null;
    var afterPlayer = after && after.players ? after.players[seat] : null;
    if (afterPlayer && beforePlayer) {
      var handBefore = beforePlayer.handCount != null ? beforePlayer.handCount : (beforePlayer.hand || []).length;
      var handAfter = afterPlayer.handCount != null ? afterPlayer.handCount : (afterPlayer.hand || []).length;
      if (handAfter > handBefore || after.reveal) event.type = 'draw';
      if (afterPlayer.tile <= 0) { event.type = 'nemo'; eventTile = afterPlayer.tile; }
      if (Number(afterPlayer.seq || 0) > Number(beforePlayer.seq || 0)) { event.type = 'sequence'; eventTile = afterPlayer.tile; }
      if (afterPlayer.tile >= 88) { event.type = 'endgame'; eventTile = afterPlayer.tile; }
      if (actionType === 'ROLL' && beforePlayer.tile > 0) {
        var target = beforePlayer.tile + Number(action.value || after.lastDieRaw || after.lastDie || 0);
        if (E.SNAKES && E.SNAKES[target] != null) { event.type = 'snake'; eventTile = target; }
        else if (E.LADDERS && E.LADDERS[target] != null) { event.type = 'ladder'; eventTile = target; }
      }
    }
    if (actionType === 'PLAY_CARD') event.type = 'play_card';
    if (actionType === 'END_TURN' && afterPlayer && (afterPlayer.hand || []).some(function (card) { return card && !card.sticky && !card.passive && card.playable !== false; })) event.type = 'hold';
    if (seat > 0) event.type = 'opponent_turn';
    var oldMilestones = before && before.milestones ? before.milestones.length : 0;
    (after.milestones || []).slice(oldMilestones).forEach(function (milestone) {
      var type = String(milestone.type || '').toLowerCase();
      if (type === 'snake' || type === 'ladder') {
        event.type = type;
        eventTile = milestone.to != null ? milestone.to : (afterPlayer ? afterPlayer.tile : eventTile);
      } else if (type === 'seq' || type === 'sequence') {
        event.type = 'sequence';
        eventTile = milestone.tile != null ? milestone.tile : (afterPlayer ? afterPlayer.tile : eventTile);
      } else if (type === 'nemo' || type === 'nemo_in' || type === 'nemo_out') {
        event.type = 'nemo';
        eventTile = afterPlayer ? afterPlayer.tile : eventTile;
      }
    });
    if (eventTile == null && afterPlayer) eventTile = afterPlayer.tile;
    event.tile = eventTile;
    return event;
  }
  function tutorialEventBeat(event) {
    return ({
      roll: 'first-roll', snake: 'snakes-ladders', ladder: 'snakes-ladders', draw: 'card-draw',
      play_card: 'play-hold', hold: 'play-hold', opponent_turn: 'opponent-turn', nemo: 'point-nemo',
      sequence: 'sequence', endgame: 'endgame'
    })[String(event && event.type || '').toLowerCase()] || null;
  }
  function queueTutorialEvent(event) {
    if (!ui.tutorial || !ui.tutorial.director) return;
    var beatId = tutorialEventBeat(event);
    if (!beatId) return;
    var director = ui.tutorial.director;
    var targetIndex = -1;
    for (var i = 0; i < director.beats.length; i++) if (director.beats[i].id === beatId) targetIndex = i;
    // Past events have already had their chapter; only queue future lessons.
    if (targetIndex < 0 || targetIndex <= director.index) return;
    var pending = (ui.tutorial.pendingEvents || []).filter(function (item) { return item.beatId !== beatId; });
    pending.push({ beatId: beatId, event: event });
    ui.tutorial.pendingEvents = pending;
  }
  function discardPendingTutorialBeat(beatId) {
    if (!ui.tutorial) return;
    ui.tutorial.pendingEvents = (ui.tutorial.pendingEvents || []).filter(function (item) { return item.beatId !== beatId; });
  }
  function consumePendingTutorialEvent() {
    if (!ui.tutorialMode || !ui.tutorial || !ui.tutorial.director) return false;
    var director = ui.tutorial.director;
    if (!director.active || director.finished || director.debriefing || !director.current) return false;
    var pending = ui.tutorial.pendingEvents || [];
    var index = -1;
    for (var i = 0; i < pending.length; i++) if (pending[i].beatId === director.current.id) index = i;
    if (index < 0) return false;
    var item = pending[index];
    ui.tutorial.pendingEvents = pending.filter(function (_, i) { return i !== index; });
    var beat = director.event(director.current, { live: true, event: item.event });
    if (beat.focus === 'tile' && item.event.tile != null) beat = Object.assign({}, beat, { tile: item.event.tile });
    showTutorialBeat(beat, { live: true });
    return true;
  }
  function observeTutorial(action, before) {
    if (!ui.tutorialMode || !ui.tutorial || !ui.tutorial.director || ui.tutorial.paused) return null;
    if (tutorDialogue && tutorDialogue.active) return null;
    var director = ui.tutorial.director, after = ui.localState;
    if (!director || !after) return null;
    if (after.gameover) {
      var debrief = director.debrief();
      if (debrief) showTutorialBeat(debrief, { debrief: true });
      return debrief;
    }
    var event = tutorialEventFor(action, before, after);
    var eventBeat = tutorialEventBeat(event);
    var found = director.observe({ state: after, before: before, action: action, event: event, playerSeat: 0 });
    if (eventBeat && director.current) {
      if (eventBeat === director.current.id) {
        // The event belongs to the current chapter even if classification
        // produced only a fallback or no beat.
        if (!found || found.fallback) found = director.event(director.current, { live: true, event: event });
      } else queueTutorialEvent(event);
    }
    saveTutorialProgress();
    if (found) {
      if (found.focus === 'tile' && event.tile != null) found = Object.assign({}, found, { tile: event.tile });
      showTutorialBeat(found, { live: !!found.live, fallback: !!found.fallback });
    }
    return found;
  }
  function resumeTutorialDirector() {
    if (!ui.tutorialMode || !ui.tutorial || !ui.tutorial.director) return;
    var director = ui.tutorial.director;
    if (!director.active || director.finished) { showTutorialDebrief(); return; }
    if (director.current && director.current.id === 'debrief') {
      showTutorialBeat(director.debrief(), { debrief: true });
      return;
    }
    var beat = director.event(director.current, { resumed: true, fallback: !!director.fallbackShown[director.current.id] });
    showTutorialBeat(beat, { resumed: true });
  }
  function showTutorialBeat(beat, options) {
    options = options || {};
    if (!beat || !ui.tutorialMode) return;
    if (beat.debrief && beat.remaining && beat.remaining.length) {
      var remaining = beat.remaining.map(function (item) { return item.id.replace(/-/g, ' '); }).join(', ');
      beat = Object.assign({}, beat, { text: beat.text + ' Still to review: ' + remaining + '.' });
    }
    if (beat.id === 'snakes-ladders' && beat.event && String(beat.event.type || '').toLowerCase() === 'ladder') {
      beat = Object.assign({}, beat, { illustration: 'ladder' });
    }
    ui.tutorial.paused = true;
    ui.tutorial.currentBeat = beat.id;
    ui.tutorial.currentFocus = beat;
    ui.tutorial.replayBeat = !!options.replay;
    stopBots();
    saveTutorialProgress();
    var dialogue = ensureTutorDialogue();
    if (!dialogue) { ui.tutorial.paused = false; return; }
    dialogue.startTutorial(beat, {
      settings: ui.tutorSettings,
      onDone: function (result) { finishTutorialBeat(result, beat); }
    });
  }
  function finishTutorialBeat(result, beat) {
    if (!ui.tutorialMode || !ui.tutorial || !ui.tutorial.director) { ui.tutorial && (ui.tutorial.paused = false); return; }
    if (result.exit) { exitTutorialToMenu(); return; }
    var director = ui.tutorial.director;
    var wasReplay = !!ui.tutorial.replayBeat;
    ui.tutorial.paused = false;
    ui.tutorial.replayBeat = false;
    if (!wasReplay) {
      if (result.skipped) {
        director.skipChapter();
        if (beat) discardPendingTutorialBeat(beat.id);
      } else director.complete();
    }
    saveTutorialProgress();
    saveLocal();
    if (director.active && director.current && director.current.id === 'debrief') {
      showTutorialBeat(director.debrief(), { debrief: true });
      return;
    }
    if (!director.active || director.finished) { showTutorialDebrief(); return; }
    render();
    if (result.skipped && beat) openTutorMessage('Skipped: ' + beat.text, { selector: '#tutorPanel' }, 'coach');
    if (!wasReplay && consumePendingTutorialEvent()) return;
  }
  function resumeSavedTutorial() {
    getTutorProfile();
    try {
      var raw = storageGet('vusal.local');
      var saved = raw ? JSON.parse(raw) : null;
      if (saved && saved.cfg && saved.cfg.tutorialMode) { startLocal(true); return; }
    } catch (e) { /* Fall through to a fresh match at the saved beat. */ }
    startPracticeGame(true, ui.tutorLevel, { resume: true });
  }
  function exitTutorialToMenu() {
    saveTutorialProgress();
    saveLocal();
    stopBots();
    clearTutorBoardAnimation();
    ui.tutorialMode = false;
    ui.tutorial = null;
    ui.mode = 'menu';
    ui.screen = 'setup';
    ui.practiceBot = false;
    ui.tutorMode = false;
    ui.localState = null;
    render();
    toast('TUTORIAL PAUSED — RESUME FROM THE MENU');
  }
  function showTutorialDebrief() {
    if (!ui.tutorialMode) return;
    ui.tutorial.paused = true;
    ui.tutorial.currentFocus = null;
    ui.tutorial.pendingEvents = [];
    clearTutorBoardAnimation();
    stopBots();
    var dialogue = ensureTutorDialogue();
    if (!dialogue) { ui.tutorial.paused = false; return; }
    ui.tutorialDebriefChoice = null;
    dialogue.start([{
      text: 'Tutorial recap. You can replay a chapter, return to ordinary practice, or choose the menu. Understanding matters more than finishing a scripted win.',
      illustration: 'flag',
      options: [
        { label: 'Replay tutorial', value: 'replay' },
        { label: 'Normal practice', value: 'normal' },
        { label: 'Menu', value: 'menu' }
      ]
    }], {
      mode: 'tutorial-debrief', settings: ui.tutorSettings,
      onChoice: function (line, option) { ui.tutorialDebriefChoice = option.value; return null; },
      onDone: function () {
        ui.tutorial.paused = false;
        var choice = ui.tutorialDebriefChoice;
        if (choice === 'replay') startPracticeGame(true, ui.tutorLevel, { resume: false });
        else if (choice === 'normal') startPracticeGame(false, ui.tutorLevel);
        else {
          ui.tutorialMode = false;
          ui.tutorial = null;
          go('setup');
        }
      }
    });
  }
  function tutorialControlsHtml() {
    if (!ui.tutorialMode || !ui.tutorial || !ui.tutorial.director) return '';
    var director = ui.tutorial.director;
    var beat = director.current;
    return '<div class="tutorial-controls"><b>TUTORIAL · ' + (beat ? beat.number : 10) + ' / 10</b><span>' + esc(beat ? beat.id : 'debrief') + '</span><div class="row"><button type="button" class="ghost small" data-tutorial-replay>REPLAY BEAT</button><button type="button" class="ghost small" data-tutorial-skip>SKIP CHAPTER</button><button type="button" class="ghost small" data-tutorial-debrief>DEBRIEF</button></div></div>';
  }
  function replayTutorialBeat() {
    if (!ui.tutorialMode || !ui.tutorial || !ui.tutorial.director || !ui.tutorial.director.current) return;
    var director = ui.tutorial.director;
    showTutorialBeat(director.event(director.current, { replay: true }), { replay: true });
  }
  function skipTutorialChapter() {
    if (tutorDialogue && tutorDialogue.active) { tutorDialogue.skipChapter(); return; }
    if (!ui.tutorialMode || !ui.tutorial || !ui.tutorial.director) return;
    var result = ui.tutorial.director.skipChapter();
    if (result && result.beat) discardPendingTutorialBeat(result.beat.id);
    saveTutorialProgress(); saveLocal(); render();
    if (result && result.summary) openTutorMessage(result.summary, { selector: '#tutorPanel' }, 'coach');
    if (ui.tutorial.director.active && ui.tutorial.director.current && ui.tutorial.director.current.id === 'debrief') {
      showTutorialBeat(ui.tutorial.director.debrief(), { debrief: true });
      return;
    }
    if (!ui.tutorial.director.active || ui.tutorial.director.finished) { showTutorialDebrief(); return; }
    consumePendingTutorialEvent();
  }

  function startDrill(id) {
    if (!Coach || !R) return;
    if (ui.mode === 'online') { toast('LEAVE THE ONLINE ROOM BEFORE STARTING A LOCAL DRILL'); return; }
    var drill = Coach.createDrill(E, id);
    if (!drill) { toast('DRILL NOT AVAILABLE'); return; }
    ui.drillMenuOpen = false;
    stopBots();
    resetInteractionVisuals();
    stopTutorDialogue();
    if (matchFirst) matchFirst.stop();
    ui.tutorWelcomeKey = ''; ui.tutorWelcomePending = false; ui.tutorReactionAt = null;
    ui.tutorialMode = false;
    ui.tutorial = null;
    clearLessonWatch();
    ui.pendingLessonWatch = null;
    clearCardBanners();
    ui.localState = drill.state;
    ui.mode = 'local'; ui.screen = 'game'; ui.practiceMode = 'tutor';
    ui.practiceBot = true; ui.tutorMode = true; ui.noPrivacy = true; ui.privacySeat = null;
    ui.prevState = null; ui.logModalOpen = false; ui.highlightedCite = null; ui.confirmCard = null;
    ui.drill = { id: drill.definition.id, definition: drill.definition, scenario: true,
      completeOn: drill.definition.completeOn, roll: drill.definition.roll == null ? null : drill.definition.roll, used: false,
      assessment: false, answer: null, feedback: null, attempts: 0, completed: false, choiceOpen: false, outcome: null };
    ui.tutorLesson = Math.max(0, TUTOR_LESSONS.indexOf(drill.definition.lessonKey));
    ui.tutorLessonManual = false; ui.tutorNote = ''; ui.tutorNoteVersion = -1;
    ui.tutorReview = null; ui.tutorReviewOpen = false; ui.localAnalysis = null;
    ui.analysisPreviewKey = ''; ui.analysisPreview = null;
    ui.localState.tutorReviewGameId = R.makeId();
    ui.tutorSession = R.createSession(ui.localState, ui.localState.tutorReviewGameId);
    ensureLocalAnalysis();
    saveTutorSession(); saveLocal(); go('game');
    toast('DRILL: ' + drill.definition.title.toUpperCase());
    showTutorMatchWelcome();
    ui.tutorWelcomePending = false;
    var companion = ensureTutorCompanion(), v = currentView();
    if (companion && v) companion.say(drill.definition.instruction, {
      animation: currentTutorAnimation(v, { selector: '#turnPanel' }), autoHide: 9000
    });
  }
  function completeDrill(outcome) {
    if (!ui.drill || ui.drill.completed || !outcome) return;
    ui.drill.completed = true;
    ui.drill.outcome = outcome;
    ui.drill.choiceOpen = true;
    stopBots();
    clearCardBanners();
    ui.confirmCard = null;
    ui.logModalOpen = false;
  }
  function postDrillChoiceHtml() {
    var drill = ui.drill, def = drill && (drill.definition || Coach.playableDrill(drill.id));
    if (!drill || !def) return '';
    var lesson = Coach.lessonByKey(def.lessonKey);
    var outcome = drill.outcome && drill.outcome.text ? drill.outcome.text : def.feedback;
    return '<div class="kicker">SCENARIO COMPLETE · TUTOR BOT</div><h2>' + esc(def.title) + '</h2>' +
      '<p class="drill-outcome">' + esc(outcome || def.feedback) + '</p>' +
      '<div class="tutor-post-drill-watch"><b>TUTOR WILL WATCH THE LESSON</b><p>' +
      esc(lesson ? lesson.title : def.lessonKey) + '. I will use public moves only; private hands, decks, and choices stay hidden.</p></div>' +
      '<div class="tutor-post-drill-options" role="group" aria-label="Choose a normal match">' +
      '<button type="button" class="tutor-dialogue-option" data-post-drill="pass">PASS &amp; PLAY</button>' +
      '<button type="button" class="tutor-dialogue-option" data-post-drill="tutor">TUTOR SANDBOX</button>' +
      '<button type="button" class="tutor-dialogue-option" data-post-drill="bots">BOT LOBBY</button>' +
      '<button type="button" class="tutor-dialogue-option" data-post-drill="online">ONLINE</button></div>' +
      '<div class="actions"><button type="button" class="ghost small" data-drill-replay>REPLAY SCENARIO</button></div>';
  }
  function choosePostDrill(mode) {
    if (!ui.drill || !ui.drill.completed || ['pass', 'tutor', 'bots', 'online'].indexOf(mode) < 0) return;
    var def = ui.drill.definition || Coach.playableDrill(ui.drill.id);
    ui.pendingLessonWatch = { drillId: ui.drill.id, lessonKey: def && def.lessonKey, title: def && def.title };
    ui.drill.choiceOpen = false;
    stopBots(); stopTutorDialogue(); clearCardBanners();
    if (matchFirst) matchFirst.stop();
    if (mode === 'online') {
      ui.drill = null; ui.localState = null; ui.mode = 'menu'; ui.screen = 'setup';
      ui.practiceBot = false; ui.tutorMode = false;
      go('setup');
      $('#onlineForms').hidden = false; $('#roomCard').hidden = true;
      toast('CREATE OR JOIN A ROOM · YOUR TUTOR WATCH WILL FOLLOW');
      var name = $('#createName'); if (name && name.focus) name.focus();
      return;
    }
    ui.drill = null;
    if (mode === 'pass') {
      ui.practiceMode = 'bots';
      ui.localPlayers = Math.max(2, Number(ui.localPlayers) || 2);
      startLocal(false);
      return;
    }
    ui.practiceMode = mode === 'tutor' ? 'tutor' : 'bots';
    startPracticeGame(false, ui.tutorLevel);
  }
  function hasBlockingBanner(s) {
    if (!s || !s.banners || !s.banners.length) return false;
    var b = s.banners[0];
    return !b.pendingPids || b.pendingPids.indexOf(0) >= 0;
  }
  function automaticBotTurns() {
    return !!ui.autoBotTurns;
  }
  function drillBlocksBotTurn() {
    return !!(ui.drill && (ui.drill.completed || ui.drill.assessment));
  }
  function manualBotPrompt() {
    if (tutorDialogue && tutorDialogue.active) return false;
    if (ui.tutorialMode && ui.tutorial && ui.tutorial.paused) return false;
    if (drillBlocksBotTurn()) return false;
    if (!ui.practiceBot || ui.mode !== 'local' || ui.screen !== 'game' || !ui.localState) return false;
    if (automaticBotTurns()) return false;
    var v = ui.localState;
    if (v.phase !== 'turn' || v.gameover || v.lastElimination || ui.confirmCard || ui.logModalOpen || hasBlockingBanner(v)) return false;
    var actorSeat = focusSeat();
    return actorSeat > 0 && !!v.players[actorSeat];
  }
  function promptBot() {
    if (!manualBotPrompt()) return false;
    ui.botBusy = true;
    botAct();
    return true;
  }
  function botPromptButtonHtml() {
    var label = ui.tutorMode ? 'PROMPT TUTOR BOT' : 'PROMPT BOT';
    return manualBotPrompt() ? '<button type="button" class="primary" data-bot-next>' + label + '</button>' : '';
  }
  function maybeBotTurn() {
    if (tutorDialogue && tutorDialogue.active) return;
    if (ui.tutorialMode && ui.tutorial && ui.tutorial.paused) return;
    if (drillBlocksBotTurn()) return;
    if (ui.botBusy || !ui.practiceBot || ui.mode !== 'local' || ui.screen !== 'game' || !ui.localState) return;
    if (!automaticBotTurns()) return;
    var v = ui.localState;
    if (v.phase !== 'turn' || v.gameover || v.lastElimination || hasBlockingBanner(v) || ui.confirmCard || ui.logModalOpen) return;
    var actorSeat = focusSeat();
    if (actorSeat <= 0 || !v.players[actorSeat]) return;
    ui.botBusy = true;
    ui.botTimer = setTimeout(botAct, 900);
  }
  function botAct() {
    if (tutorDialogue && tutorDialogue.active) { ui.botBusy = false; return; }
    if (ui.tutorialMode && ui.tutorial && ui.tutorial.paused) { ui.botBusy = false; return; }
    if (drillBlocksBotTurn()) { ui.botBusy = false; return; }
    if (!ui.practiceBot || ui.mode !== 'local' || ui.screen !== 'game' || !ui.localState) {
      ui.botBusy = false; return;
    }
    var v = ui.localState;
    if (v.phase !== 'turn' || v.gameover || v.lastElimination || hasBlockingBanner(v) || ui.confirmCard || ui.logModalOpen) {
      ui.botBusy = false; return;
    }
    var actorSeat = focusSeat();
    var p = v.players[actorSeat];
    if (actorSeat <= 0 || !p) { ui.botBusy = false; return; }

    if (v.reveal) {
      act({ type: 'ACK', seat: actorSeat }, true);
    } else if (v.banners && v.banners.length) {
      act({ type: 'ACK_BANNER', seat: actorSeat }, true);
    } else if (v.prompt) {
      botAnswer(actorSeat);
    } else if (!p.alive) {
      if (v.canEndTurn) act({ type: 'END_TURN', seat: actorSeat }, true);
      else { ui.botBusy = false; return; }
    } else if (!v.rolledThisTurn) {
      act({ type: 'ROLL', seat: actorSeat }, true);
    } else if (v.canEndTurn) {
      var card = (p.hand || []).find(function (c) {
        if (c.sticky || c.passive || c.playable === false) return false;
        if (ui.tutorialMode && ['gc10', 'bc30', 'vc20'].indexOf(String(c.id || '').toLowerCase()) >= 0) return false;
        return true;
      });
      // The tutorial bot may make an ordinary suboptimal choice, but it never
      // plays an instant-result card during the core lesson.
      if (card && (!ui.tutorialMode || Math.random() < 0.35)) act({ type: 'PLAY_CARD', uid: card.uid, seat: actorSeat }, true);
      else act({ type: 'END_TURN', seat: actorSeat }, true);
    } else {
      ui.botBusy = false;
      return;
    }
    if (!automaticBotTurns()) {
      // A manual prompt advances exactly one bot action. The next action waits
      // for another prompt instead of chaining into an automatic timer.
      ui.botBusy = false;
      render();
      return;
    }
    ui.botTimer = setTimeout(function () {
      ui.botBusy = false;
      maybeBotTurn();
    }, 600);
  }
  function botAnswer(actorSeat) {
    if (!ui.practiceBot || !ui.localState || !ui.localState.prompt) return;
    var opts = ui.localState.prompt.options || [];
    var pick = opts.find(function (o) { return !o.disabled; });
    if (pick == null) return;
    act({ type: 'ANSWER', value: pick.value, seat: actorSeat }, true);
  }
  /* Local tutor review is intentionally separate from the live game save.
   * Only the review module's compact session/summary data is persisted here. */
  function tutorActive() {
    if (ui.drill || lessonWatchActive()) return false;
    return !!(R && ui.mode === 'local' && ui.practiceBot && ui.tutorMode && ui.localState && R.eligible(ui.localState));
  }
  function readTutorJSON(key, fallback) {
    try {
      var raw = storageGet(key);
      if (!raw) return fallback;
      var value = JSON.parse(raw);
      return value == null ? fallback : value;
    } catch (e) { return fallback; }
  }
  function writeTutorJSON(key, value) {
    try { storageSet(key, JSON.stringify(value)); } catch (e) {}
  }
  function saveLocalAnalysis() {
    if (!MoveAnalysis || !ui.localAnalysis) return;
    try { writeTutorJSON(MoveAnalysis.SESSION_KEY, MoveAnalysis.normalizeSession(ui.localAnalysis)); }
    catch (e) { /* malformed analysis must not block the local game */ }
  }
  function ensureLocalAnalysis() {
    if (!MoveAnalysis || !ui.localState) return null;
    try {
      var id = ui.localState.analysisGameId;
      if (!id) {
        id = MoveAnalysis.makeId();
        ui.localState.analysisGameId = id;
      }
      if (!ui.localAnalysis || ui.localAnalysis.gameId !== id) {
        var stored = readTutorJSON(MoveAnalysis.SESSION_KEY, null);
        ui.localAnalysis = stored && stored.gameId === id ? MoveAnalysis.normalizeSession(stored) : null;
        if (!ui.localAnalysis) ui.localAnalysis = MoveAnalysis.createSession(ui.localState, { gameId: id });
        saveLocalAnalysis();
      }
      return ui.localAnalysis;
    } catch (e) {
      ui.localAnalysis = null;
      return null;
    }
  }
  function readTutorArchive() {
    var value = readTutorJSON(R ? R.ARCHIVE_KEY : '', []);
    if (!Array.isArray(value)) return [];
    return value.filter(function (s) {
      return s && s.gameId && s.result && Array.isArray(s.signals) && s.configKey;
    }).slice(-(R ? R.MAX_ARCHIVE : 50));
  }
  var ONLINE_TUTOR_ARCHIVE_KEY = 'vusal.onlineTutorArchive.v1';
  function readOnlineTutorArchive() {
    var value = readTutorJSON(ONLINE_TUTOR_ARCHIVE_KEY, []);
    if (!Array.isArray(value)) return [];
    return value.filter(function (s) {
      return s && s.gameId && s.result && Array.isArray(s.signals) && s.configKey;
    }).slice(-20);
  }
  function rememberOnlineTutorReview(payload) {
    if (!payload || !payload.review || !payload.review.gameId || !payload.review.result) return;
    var summary = Coach && Coach.publicSummary ? Coach.publicSummary(payload.review) : payload.review;
    var archive = readOnlineTutorArchive().filter(function (s) { return s.gameId !== summary.gameId; });
    archive.push(summary);
    writeTutorJSON(ONLINE_TUTOR_ARCHIVE_KEY, archive.slice(-20));
  }
  function forgetOnlineTutorReview(payload) {
    if (!payload || !payload.review || !payload.review.gameId) return;
    var id = String(payload.review.gameId);
    var archive = readOnlineTutorArchive().filter(function (s) { return String(s.gameId) !== id; });
    writeTutorJSON(ONLINE_TUTOR_ARCHIVE_KEY, archive);
  }
  function cleanTutorEvents(events) {
    return (Array.isArray(events) ? events : []).map(function (e) { return R.sanitizeEvent(e); }).filter(function (e) { return !!e; });
  }
  function cleanTutorMilestones(milestones) {
    return (Array.isArray(milestones) ? milestones : []).map(function (m) { return R.sanitizeMilestone(m); }).filter(function (m) { return !!m; });
  }
  function saveTutorSession() {
    if (!tutorActive() || !ui.tutorSession) return;
    var s = ui.tutorSession;
    // No checkpoints, hands, deck, discard, logs, or undo snapshots are stored.
    writeTutorJSON(R.SESSION_KEY, {
      version: 1, gameId: s.gameId, configKey: s.configKey, createdAt: s.createdAt,
      events: cleanTutorEvents(s.events), milestones: cleanTutorMilestones(s.milestones), archived: !!s.archived
    });
  }
  function ensureTutorSession() {
    if (!tutorActive()) return null;
    if (!ui.tutorSession) {
      var stored = readTutorJSON(R.SESSION_KEY, null);
      var id = ui.localState.tutorReviewGameId || null;
      if (stored && stored.gameId && id && stored.gameId === id && Array.isArray(stored.events)) {
        ui.tutorSession = {
          gameId: stored.gameId, configKey: stored.configKey || R.configKey(ui.localState),
          events: cleanTutorEvents(stored.events), milestones: cleanTutorMilestones(stored.milestones),
          checkpoints: [], archived: !!stored.archived, createdAt: stored.createdAt || Date.now()
        };
      } else {
        ui.tutorSession = R.createSession(ui.localState, id || undefined);
      }
      ui.localState.tutorReviewGameId = ui.tutorSession.gameId;
    }
    saveTutorSession();
    return ui.tutorSession;
  }
  function removeArchivedTutorGame() {
    if (!R || !ui.tutorSession) return;
    var id = ui.tutorSession.gameId;
    var archive = readTutorArchive().filter(function (s) { return s.gameId !== id; });
    writeTutorJSON(R.ARCHIVE_KEY, archive);
    ui.tutorSession.archived = false;
    ui.tutorReview = null;
  }
  function archiveTutorGame() {
    if (!tutorActive()) return;
    var session = ensureTutorSession();
    if (!ui.localState.gameover) {
      if (session && session.archived) removeArchivedTutorGame();
      ui.tutorReview = null;
      return;
    }
    if (ui.tutorReview && ui.tutorReview.gameId === session.gameId && session.archived) return;
    var summary = R.summarize(ui.localState, session);
    if (!summary) return;
    if (MoveRecognition) {
      var recognition = MoveRecognition.summarize(ui.localState, session, 0);
      if (recognition) summary.recognition = recognition;
    }
    if (MoveAnalysis) {
      try {
        var analysisSummary = MoveAnalysis.summarize(ui.localState, ensureLocalAnalysis());
        if (analysisSummary) summary.analysis = MoveAnalysis.publicSummary(analysisSummary, { allMoves: true });
      } catch (e) { /* keep the existing tutor review if analysis is unavailable */ }
    }
    var existingArchive = readTutorArchive();
    var existingSummary = existingArchive.filter(function (s) { return s.gameId === summary.gameId; })[0];
    if (existingSummary && existingSummary.completedAt) summary.completedAt = existingSummary.completedAt;
    var archive = existingArchive.filter(function (s) { return s.gameId !== summary.gameId; });
    archive.push(summary);
    archive = archive.slice(-R.MAX_ARCHIVE);
    writeTutorJSON(R.ARCHIVE_KEY, archive);
    session.archived = true;
    ui.tutorReview = summary;
    saveTutorSession();
  }
  function saveLocal() {
    if (!ui.localState) return;
    if (ui.localState.cfg) {
      ui.localState.cfg.practiceBot = ui.practiceBot;
      ui.localState.cfg.tutorMode = ui.tutorMode;
      ui.localState.cfg.tutorialMode = ui.tutorialMode;
      ui.localState.cfg.tutorProficiency = ui.tutorProficiency;
    }
    try {
      var s = JSON.parse(JSON.stringify(ui.localState));
      delete s.history;
      storageSet('vusal.local', JSON.stringify(s));
    } catch (e) {}
  }

  /* ---------------- online rooms ---------------- */
  function exitOnlineToMenu(errMsg) {
    stopTutorDialogue();
    if (matchFirst) matchFirst.stop();
    ui.tutorWelcomeKey = ''; ui.tutorWelcomePending = false; ui.tutorReactionAt = null;
    ui.tutorialMode = false;
    ui.tutorial = null;
    stopJazz();
    jazzShared = null;
    pollGeneration++;
    online = { code: '', seat: 0, token: '', version: 0, state: null, jazz: null, analysis: null, tutor: { enabled: false } };
    ui.mode = 'menu';
    ui.screen = 'setup';
    ui.prevState = null;
    ui.practiceBot = false;
    ui.tutorMode = false;
    ui.onlineTutorNote = ''; ui.onlineTutorNoteVersion = -1; ui.onlineTutorReviewOpen = false;
    ui.onlineTutorLesson = 0; ui.onlineTutorLessonManual = false;
    ui.drill = null;
    ui.pendingLessonWatch = null; clearLessonWatch();
    clearCardBanners();
    ui.logModalOpen = false;
    ui.highlightedCite = null;
    $('#onlineForms').hidden = false;
    $('#roomCard').hidden = true;
    setRoomQuery('');
    renderShareLine();
    if (errMsg) {
      $('#onlineError').textContent = errMsg;
      toast(errMsg);
    }
    render();
  }
  function renderRoomCard() {
    if (!online.state) return;
    $('#onlineForms').hidden = true;
    $('#roomCard').hidden = false;
    $('#roomCodeText').textContent = online.code;
    var v = online.state;
    var you = v.players[online.seat];
    $('#roomSeatLine').textContent = 'You are seat ' + (online.seat + 1) + ' (' + (you ? you.name : '') + '). Share the game link or the room code.';
    var rl = $('#roomLinkText');
    if (rl) { rl.hidden = !isHosted(); rl.textContent = isHosted() ? linkFor(online.code) : ''; }
    var taken = v.takenSeats || [];
    var seatsFull = v.players.every(function (p) { return taken.indexOf(p.i) >= 0; });
    var isHost = online.seat === 0;
    $('#partySizeLabel').style.display = isHost ? 'block' : 'none';
    var curN = v.players.length;
    $$('#partySize button').forEach(function (b) { b.classList.toggle('on', Number(b.dataset.n) === curN); });
    $('#roomSeats').innerHTML = v.players.map(function (p) {
      var tag = p.i === online.seat ? 'YOU' : (p.i === 0 ? 'HOST' : (taken.indexOf(p.i) >= 0 ? 'JOINED' : 'OPEN'));
      var kick = isHost && p.i !== online.seat && p.i !== 0 && taken.indexOf(p.i) >= 0 ? '<button class="kick" data-kick="' + p.i + '">KICK</button>' : '';
      return '<li><b>' + (p.i + 1) + '</b><span>' + esc(p.name) + '</span><em>' + tag + '</em>' + kick + '</li>';
    }).join('');
    $('#startOnline').hidden = online.seat !== 0 || !seatsFull;
    var tutorOpt = $('#onlineTutorOptIn');
    var allPlayersTutor = !!(v.tutorAllPlayers || (online.tutor && online.tutor.allPlayers));
    if (tutorOpt) {
      tutorOpt.checked = !!(online.tutor && online.tutor.enabled);
      tutorOpt.title = allPlayersTutor ? 'Room-wide tutor default; you can still opt out for this seat.' : 'Opt in for this seat.';
    }
    var tutorPrivacy = $('#roomCard .online-tutor-privacy');
    if (tutorPrivacy) tutorPrivacy.textContent = allPlayersTutor
      ? 'Room-wide tutor default is on. Opting out removes this seat’s observation and saved review. Private hands, decks, and other players’ private choices stay hidden.'
      : 'Opt in for your seat to watch the match with tailored coaching. Private hands, decks, and other players’ private choices stay hidden.';
  }
  function isHosted() { return /^https?:$/.test(location.protocol); }
  function gameUrl() { return location.href.split('#')[0].split('?')[0]; }
  function linkFor(code) { return gameUrl() + '?room=' + encodeURIComponent(code); }
  function copyText(t) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = t; ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px;top:0';
      document.body.appendChild(ta); ta.select();
      var ok = false;
      try { ok = document.execCommand && document.execCommand('copy'); } catch (e) {}
      document.body.removeChild(ta);
      toast(ok ? 'LINK COPIED' : t);
    }
    if (navigator.clipboard && window.isSecureContext) {
      try {
        navigator.clipboard.writeText(t).then(function () { toast('LINK COPIED'); }, fallback);
      } catch (e) { fallback(); }
    } else fallback();
  }
  function renderShareLine() {
    var line = $('#shareLine');
    if (!line) return;
    var web = isHosted();
    line.hidden = !web;
    var t = $('#gameLinkText');
    if (t) t.textContent = web ? gameUrl() : '';
    var rl = $('#roomLinkText');
    if (rl) rl.hidden = !web;
  }
  function setRoomQuery(code) {
    try { history.replaceState(null, '', code ? '?room=' + encodeURIComponent(code) : location.pathname); } catch (e) {}
  }
  async function api(path, payload) {
    var r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload || {}) });
    return r.json();
  }
  async function createRoom() {
    stopBots();
    stopTutorDialogue();
    ui.tutorWelcomeKey = ''; ui.tutorWelcomePending = false; ui.tutorReactionAt = null;
    ui.tutorialMode = false;
    ui.tutorial = null;
    stopJazz();
    ui.practiceBot = false;
    ui.prevState = null;
    clearCardBanners();
    ui.logModalOpen = false;
    ui.highlightedCite = null;
    $('#onlineError').textContent = '';
    var name = $('#createName').value.trim() || 'Player 1';
    ui.onlinePlayers = selectedPlayers('#onlinePlayers');
    try {
      var d = await api('/api/rooms', {
        name: name, players: ui.onlinePlayers, manualDice: $('#onlineManual').checked,
        tutorAllPlayers: !!($('#onlineTutorAll') && $('#onlineTutorAll').checked)
      });
      if (d.error) { $('#onlineError').textContent = d.error; return; }
      online = { code: d.code, seat: d.seat, token: d.token, version: d.version, state: d.state, jazz: d.jazz || null,
        analysis: d.analysis || null, tutor: d.tutor || { enabled: false } };
      ui.mode = 'online';
      activatePendingLessonWatch();
      setRoomQuery(d.code);
      renderRoomCard(); applyOnlineJazz(d.jazz); startPoll();
      toast('ROOM ' + d.code + ' CREATED');
    } catch (e) { $('#onlineError').textContent = 'Could not reach the server.'; }
  }
  async function joinRoom() {
    stopBots();
    stopTutorDialogue();
    ui.tutorWelcomeKey = ''; ui.tutorWelcomePending = false; ui.tutorReactionAt = null;
    ui.tutorialMode = false;
    ui.tutorial = null;
    stopJazz();
    ui.practiceBot = false;
    ui.prevState = null;
    clearCardBanners();
    ui.logModalOpen = false;
    ui.highlightedCite = null;
    $('#onlineError').textContent = '';
    var code = $('#joinCode').value.trim().toUpperCase();
    var name = $('#joinName').value.trim() || 'Player';
    if (!code) { $('#onlineError').textContent = 'Enter a room code.'; return; }
    try {
      var d = await api('/api/rooms/' + code + '/join', { name: name });
      if (d.error) { $('#onlineError').textContent = d.error; return; }
      online = { code: d.code, seat: d.seat, token: d.token, version: d.version, state: d.state, jazz: d.jazz || null,
        analysis: d.analysis || null, tutor: d.tutor || { enabled: false } };
      ui.mode = 'online';
      activatePendingLessonWatch();
      setRoomQuery(d.code);
      renderRoomCard(); applyOnlineJazz(d.jazz); startPoll();
      toast('JOINED AS SEAT ' + (d.seat + 1));
    } catch (e) { $('#onlineError').textContent = 'Could not reach the server.'; }
  }
  async function setOnlineTutor(enabled) {
    if (!online.token) return;
    var gen = pollGeneration, code = online.code, seat = online.seat, token = online.token;
    var previousTutor = online.tutor;
    try {
      var d = await api('/api/rooms/' + code + '/tutor', { seat: seat, token: token, enabled: !!enabled });
      if (gen !== pollGeneration || ui.mode !== 'online' || online.code !== code || online.seat !== seat || online.token !== token) return;
      if (d.error) { toast(d.error); render(); return; }
      online.version = d.version; online.state = d.state;
      online.jazz = d.jazz || online.jazz;
      online.analysis = d.analysis || null;
      online.tutor = d.tutor || { enabled: false };
      if (!enabled) {
        forgetOnlineTutorReview(previousTutor);
        ui.onlineTutorNote = ''; ui.onlineTutorNoteVersion = -1; ui.onlineTutorReviewOpen = false;
      }
      rememberOnlineTutorReview(online.tutor);
      render();
    } catch (e) { toast('COULD NOT UPDATE TUTOR OPT-IN'); }
  }
  function startPoll() {
    var gen = ++pollGeneration;
    (async function loop() {
      while (gen === pollGeneration && ui.mode === 'online' && online.token) {
        // Snapshot the request: a delayed reply from an older room or an older
        // game must never roll the current screen back to a stale GAME OVER.
        var code = online.code, seat = online.seat, token = online.token, requestVersion = online.version;
        try {
          var r = await fetch('/api/rooms/' + code + '/state?seat=' + seat + '&token=' + token + '&version=' + requestVersion);
          var d = await r.json();
          if (gen !== pollGeneration || ui.mode !== 'online' || online.code !== code || online.seat !== seat || online.token !== token) continue;
          if (d.error) {
            var msg = r.status === 401 ? 'You were removed from the room.' : d.error;
            exitOnlineToMenu(msg);
            break;
          }
          if (d.state && d.state.phase === 'lobby' && d.state.takenSeats && d.state.takenSeats.indexOf(seat) < 0) {
            exitOnlineToMenu('You were removed from the room.');
            break;
          }
          if (!online.state || (d.version >= requestVersion && d.version >= online.version)) {
            var previousOnlineState = online.state;
            online.version = d.version; online.state = d.state;
            online.jazz = d.jazz || online.jazz;
            online.analysis = d.analysis || null;
            if (d.tutor) online.tutor = d.tutor;
            rememberOnlineTutorReview(online.tutor);
            applyOnlineJazz(online.jazz);
            var watchedBefore = ui.lessonWatch && ui.lessonWatch.active ? previousOnlineState : null;
            activatePendingLessonWatch();
            if (watchedBefore) updateLessonWatch(watchedBefore, d.state, null);
            var startedOnline = onlineMatchStarted(previousOnlineState, d.state);
            var joiningWatchedMatch = lessonWatchActive() && ui.screen === 'setup' && d.state.phase !== 'lobby' && d.state.phase !== 'gameover';
            if (startedOnline || joiningWatchedMatch) {
              // The room card is still on screen here. Enter the game screen
              // before starting match-first so its context is actually active.
              ui.screen = 'game';
              resetInteractionVisuals();
              if (matchFirstEnabled()) startMatchFirst(d.state, false);
            }
            if (ui.screen === 'setup' && d.state.phase === 'lobby') renderRoomCard();
            else render();
            syncMatchFirst(matchFirstSnapshot(previousOnlineState, false), matchFirstSnapshot(d.state, false), null, null);
            if (startedOnline) showTutorMatchWelcome();
          }
        } catch (e) { /* transient; retry */ }
        await new Promise(function (res) { setTimeout(res, 250); });
      }
    })();
  }
  function onlineMatchStarted(before, after) {
    return !!(before && after &&
      (before.phase === 'lobby' || before.phase === 'gameover' || before.gameover) &&
      after.phase !== 'lobby' && after.phase !== 'gameover' && !after.gameover);
  }
  function onlineAnalysisMoves(payload) {
    return payload && payload.summary && Array.isArray(payload.summary.moves) ? payload.summary.moves : [];
  }
  function onlineEventKey(event) {
    return [event.logN == null ? '' : event.logN, event.actionType, event.pid,
      event.chosen && event.chosen.label, event.rating, event.referenceRating].join('|');
  }
  function onlineReactionEvent(beforePayload, afterPayload, action) {
    var before = onlineAnalysisMoves(beforePayload), after = onlineAnalysisMoves(afterPayload);
    if (!after.length) return null;
    var known = {};
    before.forEach(function (event) { known[onlineEventKey(event)] = true; });
    var fresh = after.filter(function (event) { return !known[onlineEventKey(event)]; });
    if (fresh.length) return fresh[fresh.length - 1];
    // A missing prior payload can happen after joining mid-match. In that
    // case only the latest event matching this action is eligible; an
    // unchanged payload never causes a repeated reaction.
    if (beforePayload && before.length) return null;
    var matching = after.filter(function (event) { return !action || event.actionType === action.type; });
    var candidates = matching.length ? matching : after;
    return candidates[candidates.length - 1] || null;
  }
  async function postAction(action) {
    if (!online.token) return;
    if (action && (action.type === 'START' || action.type === 'RESET')) {
      ui.tutorWelcomeKey = ''; ui.tutorWelcomePending = false; ui.tutorReactionAt = null;
    }
    var gen = pollGeneration, code = online.code, seat = online.seat, token = online.token;
    var beforeState = online.state, beforeAnalysis = online.analysis;
    try {
      var d = await api('/api/rooms/' + code + '/action', { seat: seat, token: token, action: action });
      if (d.error) { toast(d.error); return; }
      if (gen !== pollGeneration || ui.mode !== 'online' || online.code !== code || online.seat !== seat || online.token !== token) return;
      var accepted = false;
      if (!online.state || d.version >= online.version) {
        online.version = d.version; online.state = d.state;
        online.jazz = d.jazz || online.jazz;
        online.analysis = d.analysis || null;
        if (d.tutor) online.tutor = d.tutor;
        rememberOnlineTutorReview(online.tutor);
        applyOnlineJazz(online.jazz);
        var watchedBefore = ui.lessonWatch && ui.lessonWatch.active ? beforeState : null;
        activatePendingLessonWatch();
        if (watchedBefore) updateLessonWatch(watchedBefore, d.state, action || null);
        var startedOnline = onlineMatchStarted(beforeState, d.state);
        var joiningWatchedMatch = lessonWatchActive() && ui.screen === 'setup' && d.state.phase !== 'lobby' && d.state.phase !== 'gameover';
        if (startedOnline || joiningWatchedMatch) {
          ui.screen = 'game';
          resetInteractionVisuals();
          if (matchFirstEnabled()) startMatchFirst(d.state, false);
        }
        render();
        if (startedOnline) showTutorMatchWelcome();
        accepted = true;
      }
      if (accepted) {
        var reactionEvent = action ? onlineReactionEvent(beforeAnalysis, d.analysis, action) : null;
        syncMatchFirst(matchFirstSnapshot(beforeState, false), matchFirstSnapshot(d.state, false), action || null, reactionEvent);
        if (reactionEvent) maybeTutorMoveReaction(reactionEvent, beforeState, d.state, action, false);
      }
    } catch (e) { toast('CONNECTION ISSUE — RETRYING'); }
  }
  function leaveMatch() {
    if (ui.mode === 'online') { leaveRoom(); return; }
    if (ui.mode !== 'local' || !ui.localState) return;
    stopBots();
    stopTutorDialogue();
    if (matchFirst) matchFirst.stop();
    if (ui.tutorialMode) saveTutorialProgress();
    saveLocal();
    ui.tutorialMode = false;
    ui.tutorial = null;
    pollGeneration++;
    clearCardBanners();
    ui.logModalOpen = false;
    ui.highlightedCite = null;
    ui.confirmCard = null;
    ui.mode = 'menu';
    ui.screen = 'setup';
    ui.prevState = null;
    ui.practiceBot = false;
    ui.tutorMode = false;
    ui.tutorSession = null;
    ui.tutorReview = null;
    ui.tutorReviewOpen = false;
    ui.localState = null;
    ui.drill = null;
    ui.pendingLessonWatch = null; clearLessonWatch();
    render();
    toast(TUTOR_DIALOGUE.leftLocal);
  }
  function leaveRoom() {
    stopBots();
    if (!online.token) { exitOnlineToMenu(''); return; }
    var code = online.code, seat = online.seat, token = online.token;
    api('/api/rooms/' + code + '/leave', { seat: seat, token: token }).then(function (d) {
      if (ui.mode !== 'online' || online.code !== code || online.seat !== seat || online.token !== token) return;
      if (d.error) {
        if (d.error === 'Invalid seat or token.') { exitOnlineToMenu(''); toast('LEFT MATCH'); }
        else toast(d.error);
        return;
      }
      exitOnlineToMenu('');
      toast('LEFT MATCH');
    }).catch(function () { toast(TUTOR_DIALOGUE.leaveError); });
  }
  function kickPlayer(kickSeat) {
    if (!online.token) return;
    postAction({ type: 'KICK', seatToKick: kickSeat });
  }

  /* ---------------- actions ---------------- */
  function act(action, fromBot) {
    if (tutorDialogue && tutorDialogue.active && ui.tutorialMode) return false;
    if (ui.tutorialMode && ui.tutorial && ui.tutorial.paused) return false;
    var drillGameplayAction = !!(action && ['ROLL', 'PLAY_CARD', 'END_TURN', 'ANSWER', 'ACK', 'ACK_BANNER', 'ACK_ELIM'].indexOf(action.type) >= 0);
    if (ui.drill && action && action.type === 'UNDO') { toast('REPLAY THE SCENARIO INSTEAD OF UNDOING'); return false; }
    if (ui.drill && action && !drillGameplayAction) {
      toast(ui.drill.completed ? 'SCENARIO COMPLETE · CHOOSE A NORMAL MATCH' : 'REPLAY THE SCENARIO INSTEAD OF CHANGING ITS SETUP');
      return false;
    }
    if (ui.drill && ui.drill.completed && drillGameplayAction) return false;
    if (!fromBot && (!ui.practiceBot || focusSeat() === 0 || (action && (action.type === 'ACK_BANNER' || action.type === 'ACK_ELIM')))) {
      if (action && ['ROLL', 'PLAY_CARD', 'END_TURN', 'ANSWER', 'ACK', 'ACK_BANNER', 'ACK_ELIM'].indexOf(action.type) >= 0) {
        shiftCardBanner();
      }
    }
    if (action && action.type === 'RESET') {
      clearCardBanners();
      ui.logModalOpen = false;
      ui.highlightedCite = null;
    }
    if (ui.mode === 'local') {
      if (ui.practiceBot && !fromBot && action && action.seat == null && action.type && action.type.indexOf('DM_') !== 0 && action.type !== 'UNDO') {
        action = Object.assign({ seat: 0 }, action);
      }
      var reviewBefore = null, recognitionBefore = null, analysisBefore = null, analysisEvent = null;
      var tutorialBefore = ui.tutorialMode && ui.tutorial ? cloneTutorialState(ui.localState) : null;
      if (MoveAnalysis && !lessonWatchActive()) {
        ensureLocalAnalysis();
        var analysisSeat = action && action.seat != null ? Number(action.seat) : focusSeat();
        analysisBefore = MoveAnalysis.capture(ui.localState, analysisSeat);
      }
      if (tutorActive()) {
        ensureTutorSession();
        reviewBefore = R.capture(ui.localState);
        if (MoveRecognition) recognitionBefore = MoveRecognition.capture(ui.localState);
      }
      var matchFirstBefore = matchFirstSnapshot(ui.localState, true);
      var drillBefore = ui.drill && !ui.drill.completed ? cloneTutorialState(ui.localState) : null;
      var lessonWatchBefore = ui.lessonWatch && ui.lessonWatch.active ? cloneTutorialState(ui.localState) : null;
      E.apply(ui.localState, action);
      if (ui.drill && drillBefore && Coach) {
        var drillResult = Coach.drillOutcome(ui.drill.definition || ui.drill, drillBefore, ui.localState, action || {});
        if (drillResult) completeDrill(drillResult);
      }
      if (lessonWatchBefore) updateLessonWatch(lessonWatchBefore, ui.localState, action || {});
      if (analysisBefore && ui.localAnalysis) {
        try { analysisEvent = MoveAnalysis.recordAction(ui.localAnalysis, analysisBefore, ui.localState, action || {}); }
        catch (e) { /* analysis must never block the engine action */ }
        saveLocalAnalysis();
      }
      if (ui.drill && action && action.type === 'ROLL') ui.drill.used = true;
      if (reviewBefore) {
        var reviewAfter = R.capture(ui.localState);
        var recognition = recognitionBefore ? MoveRecognition.classifyAction(recognitionBefore, action || {}, ui.localState) : null;
        R.recordAction(ui.tutorSession, reviewBefore, reviewAfter, action || {}, recognition);
        if (action && action.type === 'UNDO') removeArchivedTutorGame();
        archiveTutorGame();
        saveTutorSession();
      }
      saveLocal();
      observeTutorial(action, tutorialBefore);
      render();
      syncMatchFirst(matchFirstBefore, matchFirstSnapshot(ui.localState, true), action, analysisEvent);
      if (analysisEvent) maybeTutorMoveReaction(analysisEvent, analysisBefore, ui.localState, action, fromBot);
    } else if (ui.mode === 'online') postAction(action);
  }
  function focusSeat() {
    var s = ui.localState;
    if (!s) return 0;
    if (s.reveal) return s.reveal.pid;
    if (s.banners && s.banners.length && s.banners[0].pendingPids && s.banners[0].pendingPids.length) {
      return s.banners[0].pendingPids[0];
    }
    if (s.prompt) return s.prompt.forPid;
    return s.turnIndex;
  }
  function currentView() {
    if (ui.mode === 'local') {
      if (!ui.localState) return null;
      return E.view(ui.localState, ui.practiceBot ? 0 : focusSeat());
    }
    if (ui.mode === 'online') return online.state;
    return null;
  }

  /* ---------------- game rendering ---------------- */
  var POS = ['N', 'E', 'S', 'W'];
  function renderGame() {
    var v = currentView();
    if (!v) {
      $('#board').innerHTML = '<div class="empty-note">Start a game from the menu.</div>';
      $('#turnPanel').innerHTML = '<h3>NO GAME</h3><p class="muted">Choose PASS &amp; PLAY or an ONLINE ROOM.</p>';
      $('#tutorPanel').hidden = true;
      $('#mobileBar').hidden = true;
      renderTutorCompanion(null);
      renderOverlay(null);
      renderCardBanner(null);
      return;
    }
    $('#roundInfo').textContent = 'ROUND ' + v.round + ' · TURN ' + (v.turnIndex + 1) + ' · ' + (v.direction === 1 ? 'CLOCKWISE' : 'COUNTER-CLOCKWISE');
    $('#boardHint').textContent = v.cfg.showMarkers ? 'S = SNAKE · L = LADDER · × = CURSED TILE' : 'NO SNAKES OR LADDERS PRINTED HERE — LOOK IN THE RULES';
    renderBoard(v);
    renderTurn(v);
    renderTutor(v);
    renderPlayers(v);
    renderHand(v);
    renderDeck(v);
    renderCardActivity(v);
    renderDM(v);
    renderLog(v);
    checkCardActivity(v);
    renderOverlay(v);
    renderCardBanner(v);
    renderMobileBar(v);
    renderTutorCompanion(v);
    if (ui.practiceBot && ui.mode === 'local' && ui.localState && ui.localState.phase === 'turn' && !ui.localState.gameover) maybeBotTurn();
  }
  function revealItems(r) {
    if (!r) return [];
    if (r.cards && r.cards.length) return r.cards;
    if (r.card) return [{ card: r.card, text: r.text, kept: r.kept, public: r.public, jazz: r.jazz }];
    return [];
  }
  function revealKey(r) {
    if (!r) return '';
    return r.pid + ':' + revealItems(r).map(function (it) { return it.card ? it.card.uid : 'secret'; }).join(',');
  }
  function checkCardActivity(v) {
    if (!v || (ui.mode !== 'online' && !ui.practiceBot)) { ui.prevState = null; return; }
    if (v.phase === 'lobby') { ui.prevState = cloneView(v); return; }
    var prev = ui.prevState;
    if (!prev || v.version < prev.version || (v.turnCount === 0 && v.discardCount === 0 && prev.discardCount > 0)) {
      ui.prevState = cloneView(v);
      return;
    }
    // When a blocking banner or personal draw modal is already waiting for the user, don't duplicate it.
    if ((v.banner && v.canAckBanner) || (v.reveal && v.reveal.pid === (ui.mode === 'online' ? v.yourSeat : 0))) {
      ui.prevState = cloneView(v);
      return;
    }

    var newLogs = (v.log || []).filter(function (l) { return l.n > prev.lastLogN; });
    var actor = findActorByChange(v, prev, newLogs);
    var mySeat = ui.mode === 'online' ? v.yourSeat : 0;
    var curYou = v.players[mySeat] || null;
    var prevYou = prev.players ? prev.players[mySeat] : null;
    var actedByOther = actor ? actor.i !== mySeat : prev.turnIndex !== mySeat;

    var addedStatuses = [];
    if (curYou && prevYou) {
      (curYou.statuses || []).forEach(function (st) {
        if ((prevYou.statuses || []).indexOf(st) < 0) addedStatuses.push(st);
      });
    }
    var eliminatedMe = !!(curYou && prevYou && prevYou.alive && !curYou.alive);
    var lostCardsFromOther = !!(curYou && prevYou && actedByOther && curYou.handCount < prevYou.handCount);
    var movedByOther = !!(curYou && prevYou && actedByOther && curYou.tile !== prevYou.tile);
    var movedBackByCard = !!(curYou && prevYou && v.discardCount > prev.discardCount && curYou.tile < prevYou.tile && (!actor || actor.i === mySeat));
    var badStatusHit = addedStatuses.some(function (st) {
      return st !== 'POINT NEMO' && st.indexOf('3→7→13') !== 0 && st !== 'SNAKE IMMUNE' && st !== 'LOSE-PROOF';
    }) && (actedByOther || v.discardCount > prev.discardCount);

    var effectReason = '';
    if (eliminatedMe) {
      effectReason = (v.lastElimination && v.lastElimination.pid === mySeat && v.lastElimination.reason) || 'You were eliminated.';
    } else if (movedByOther) {
      effectReason = 'Moved from tile ' + prevYou.tile + ' to tile ' + curYou.tile + '.';
    } else if (lostCardsFromOther) {
      effectReason = 'Lost ' + (prevYou.handCount - curYou.handCount) + ' card(s) from your hand.';
    } else if (badStatusHit) {
      effectReason = addedStatuses[0];
    } else if (movedBackByCard && v.discardTop) {
      effectReason = v.discardTop.text;
    }

    if (effectReason) {
      var effCard = v.discardCount > prev.discardCount && v.discardTop
        ? v.discardTop.id.toUpperCase()
        : findLastCardId(newLogs) || 'CARD';
      var logDetail = findReasonLog(newLogs);
      var msg = logDetail && v.discardTop && v.discardTop.text ? v.discardTop.text + ' (' + effectReason + ')' : (logDetail || effectReason);
      cardToast('effect', effCard, msg, actor ? actor.name : '', v.discardTop ? v.discardTop.img : '');
    } else if (v.discardCount > prev.discardCount && v.discardTop) {
      var last = v.discardTop;
      cardToast('play', last.id.toUpperCase(), last.text, actor ? actor.name : '', last.img);
    } else if (v.reveal && (!prev.reveal || prev.reveal.key !== revealKey(v.reveal))) {
      var drawer = v.players[v.reveal.pid];
      var items = revealItems(v.reveal);
      var pubCards = items.filter(function (it) { return !!it.card; });
      if (items.length > 1) {
        var desc = pubCards.length
          ? 'drew ' + items.length + ' cards (' + pubCards.map(function (it) { return it.card.id.toUpperCase(); }).join(', ') + (pubCards.length < items.length ? ' + secret' : '') + ')'
          : 'drew ' + items.length + ' cards';
        cardToast('draw', pubCards[0] ? pubCards[0].card.id.toUpperCase() : 'CARDS', desc, v.reveal.pid === mySeat ? 'You' : (drawer ? drawer.name : ''), pubCards[0] ? pubCards[0].card.img : '');
      } else if (pubCards[0]) {
        cardToast('draw', pubCards[0].card.id.toUpperCase(), pubCards[0].card.text, v.reveal.pid === mySeat ? 'You' : (drawer ? drawer.name : ''), pubCards[0].card.img);
      } else {
        cardToast('draw', 'CARD', 'drew a secret card', drawer ? drawer.name : '');
      }
    } else if (v.waiting && v.waiting.kind === 'reveal' && (!prev.waiting || prev.waiting.pid !== v.waiting.pid || prev.waiting.kind !== 'reveal')) {
      var wc = v.waiting.count || 1;
      cardToast('draw', 'CARD', 'drew ' + (wc > 1 ? wc + ' secret cards' : 'a secret card'), v.waiting.name);
    } else if (curYou && prevYou && curYou.handCount > prevYou.handCount) {
      var drawn = curYou.handCount - prevYou.handCount;
      cardToast('draw', 'CARD', 'drew ' + drawn + ' card' + (drawn > 1 ? 's' : ''), 'You');
    } else {
      var otherGained = (v.players || []).find(function (p) {
        var pp = prev.players ? prev.players[p.i] : null;
        return pp && p.i !== mySeat && p.handCount > pp.handCount;
      });
      if (otherGained) {
        var d2 = otherGained.handCount - prev.players[otherGained.i].handCount;
        cardToast('draw', 'CARD', 'drew ' + d2 + ' card' + (d2 > 1 ? 's' : ''), otherGained.name);
      } else {
        var elim = (v.players || []).find(function (p) {
          var pp = prev.players ? prev.players[p.i] : null;
          return pp && pp.alive && !p.alive;
        });
        if (elim) cardToast('effect', 'OUT', elim.name + ' is out.', elim.name);
      }
    }

    ui.prevState = cloneView(v);
  }
  function cloneView(v) {
    if (!v) return null;
    var logs = v.log || [];
    return {
      version: v.version || 0,
      turnIndex: v.turnIndex,
      discardCount: v.discardCount,
      discardTop: v.discardTop,
      lastLogN: logs.length ? logs[logs.length - 1].n : 0,
      reveal: v.reveal ? { key: revealKey(v.reveal), pid: v.reveal.pid } : null,
      banner: v.banner ? v.banner.id : 0,
      waiting: v.waiting ? { kind: v.waiting.kind, pid: v.waiting.pid } : null,
      you: v.you ? { handCount: v.you.handCount } : null,
      players: (v.players || []).map(function (p) {
        return { i: p.i, name: p.name, tile: p.tile, alive: p.alive, handCount: p.handCount, statuses: (p.statuses || []).slice() };
      })
    };
  }
  function findActorByChange(v, prev, newLogs) {
    var losers = (v.players || []).filter(function (p) {
      var pp = prev.players ? prev.players[p.i] : null;
      return pp && p.handCount < pp.handCount;
    });
    if (losers.length === 1) return losers[0];
    for (var i = newLogs.length - 1; i >= 0; i--) {
      var txt = newLogs[i].text || '';
      var m = txt.match(/^(.+?)\s+(?:plays|drew)\s+/);
      if (m) {
        var found = (v.players || []).find(function (p) { return p.name === m[1]; });
        if (found) return found;
      }
    }
    return (v.players && v.players[prev.turnIndex]) || (v.players && v.players[v.turnIndex]) || null;
  }
  function findLastCardId(newLogs) {
    for (var i = newLogs.length - 1; i >= 0; i--) {
      if (newLogs[i].cardId) return String(newLogs[i].cardId).toUpperCase();
    }
    return '';
  }
  function findReasonLog(newLogs) {
    for (var i = newLogs.length - 1; i >= 0; i--) {
      var txt = newLogs[i].text || '';
      if (txt.indexOf('— Round') !== 0) return txt;
    }
    return '';
  }
  function renderMobileBar(v) {
    var bar = $('#mobileBar');
    if (ui.screen !== 'game' || v.phase === 'gameover' || v.phase === 'lobby' || (ui.tutorialMode && ui.tutorial && ui.tutorial.paused)) { bar.hidden = true; return; }
    bar.hidden = false;
    var isActor = v.yourSeat === v.turnIndex;
    var blocked = !!(v.reveal || v.prompt || v.waiting || v.banner || v.lastElimination);
    var turnName = v.players[v.turnIndex] ? v.players[v.turnIndex].name : '—';
    var tile = v.players[v.turnIndex] ? v.players[v.turnIndex].tile : '—';
    var latestN = v.log && v.log.length ? v.log[v.log.length - 1].n : 0;
    var hasNew = latestN > ui.lastSeenLogN;
    var h = '<div class="mb-info"><b>' + esc(turnName) + '</b><span>TILE ' + (tile < 0 ? '−' + Math.abs(tile) : tile) + ' · R' + v.round + '</span></div>';
    if (manualBotPrompt()) h += '<button class="mb-btn primary" data-bot-next>PROMPT BOT</button>';
    else if (blocked) h += '<button class="mb-btn" disabled>CARD</button>';
    else if (!isActor) h += '<button class="mb-btn" disabled>WAIT</button>';
    else if (!v.rolledThisTurn) h += '<button class="mb-btn primary" data-roll>ROLL</button>';
    else if (v.canEndTurn) h += '<button class="mb-btn primary" data-end>END TURN</button>';
    else h += '<button class="mb-btn" disabled>•••</button>';
    h += '<button class="mb-btn" data-jumphand>HAND ' + (v.you ? v.you.hand.length : 0) + '</button>';
    h += '<button class="mb-btn' + (hasNew ? ' has-new' : '') + '" data-openlog>LOG' + (latestN ? ' ' + latestN : '') + '</button>';
    bar.innerHTML = h;
  }
  function renderBoard(v) {
    var cursed = v.cursedTiles || [];
    var here = v.players[v.turnIndex] ? v.players[v.turnIndex].tile : -999;
    var previousPawns = ui.pawnPositions || {};
    var previousRects = pawnRectSnapshot();
    var hereKey = [v.turnIndex, here, v.turnCount, v.round].join(':');
    var pulseHere = ui.lastHereVisual !== hereKey;
    ui.lastHereVisual = hereKey;
    var nextPawns = {};
    var html = '';
    E.BOARD_GRID.forEach(function (row) {
      row.forEach(function (t) {
        var cls = ['tile'];
        if (t <= 0) cls.push('nemo');
        if (t === 100) cls.push('finish');
        if (t === here) {
          cls.push('here');
          if (pulseHere) cls.push('here-pulse');
        }
        if (cursed.indexOf(t) >= 0) cls.push('cursed');
        var pawns = v.players.filter(function (p) { return p.alive && p.tile === t; })
          .map(function (p) {
            nextPawns[p.i] = t;
            var moved = previousPawns[p.i] != null && previousPawns[p.i] !== t;
            return '<span class="pawn' + (p.i === v.turnIndex ? ' turn' : '') + (moved ? ' moved' : '') + '" data-pawn="' + p.i + '" title="' + esc(p.name) + '">' + (p.i + 1) + '</span>';
          }).join('');
        var mark = '';
        if (v.cfg.showMarkers && t > 0) {
          if (E.SNAKES[t] != null) mark = 'S ' + E.SNAKES[t];
          else if (E.LADDERS[t] != null) mark = 'L ' + E.LADDERS[t];
        }
        if (t === -9) mark = 'NEMO';
        if (t === 0) mark = 'EXIT';
        if (t === 100) mark = 'WIN';
        var dot = (v.cfg.sequenceWin && (t === 3 || t === 7 || t === 13)) ? '<span class="seqdot"></span>' : '';
        var num = t < 0 ? '−' + Math.abs(t) : String(t);
        html += '<div class="' + cls.join(' ') + '" data-tile="' + t + '" title="Tile ' + t + '">' +
          '<span class="num">' + num + '</span>' + dot +
          '<span class="mark">' + esc(mark) + '</span>' +
          '<span class="pawns">' + pawns + '</span></div>';
      });
    });
    ui.pawnPositions = nextPawns;
    $('#board').innerHTML = html;
    animatePawnTransitions(previousPawns, nextPawns, previousRects);
    // renderBoard() replaces the pawn/tile nodes; retain the visible opening
    // effect on the replacements without advancing or replaying the dialogue.
    if (matchFirst && matchFirst.currentAnimation && matchFirst.animationHold &&
        (!matchFirst.panelMode || matchFirst.panelMode === 'recap')) matchFirst.refreshAnimation();
  }
  function renderTurn(v) {
    var isActor = v.yourSeat === v.turnIndex;
    var turnName = v.players[v.turnIndex] ? v.players[v.turnIndex].name : '—';
    var blocked = !!(v.reveal || v.prompt || v.waiting || v.banner || v.lastElimination);
    var manualPrompt = manualBotPrompt();
    var dieKey = v.lastDieRaw == null ? 'empty' : [v.version, v.turnCount, v.turnIndex, v.lastDieRaw, v.lastDie].join(':');
    var rolling = v.lastDieRaw != null && ui.lastDieVisual !== dieKey;
    ui.lastDieVisual = dieKey;
    var h = '<h3>TURN</h3><div class="turn-line"><b>' + esc(turnName) + '</b><span>SEAT ' + (v.turnIndex + 1) + ' / TILE ' + (v.players[v.turnIndex] ? v.players[v.turnIndex].tile : '—') + '</span></div>';
    h += lessonWatchBadgeHtml();
    h += '<div class="die' + (rolling ? ' is-rolling' : '') + '" aria-live="polite" aria-atomic="true" aria-label="Last roll: ' + esc(v.lastDieRaw == null ? 'none' : v.lastDieRaw) + '">' + (v.lastDieRaw == null ? '–' : v.lastDieRaw) + '</div>';
    if (v.lastDieRaw != null && v.lastDie !== v.lastDieRaw) h += '<p class="muted" style="margin-top:-8px">modified roll → ' + v.lastDie + '</p>';
    if (ui.tutorialMode && ui.tutorial && ui.tutorial.paused) {
      h += '<div class="waiting-note">Tutor Bot is explaining. The match is paused.</div>';
      $('#turnPanel').innerHTML = h;
      return;
    }
    if (ui.drill && ui.drill.completed) {
      h += '<div class="waiting-note drill-complete-note">SCENARIO COMPLETE · CHOOSE A NORMAL MATCH</div>';
      $('#turnPanel').innerHTML = h;
      return;
    }
    if (ui.drill && ui.drill.definition && ui.drill.definition.instruction) {
      h += '<div class="drill-scenario-note"><b>SCENARIO · ' + esc(ui.drill.definition.title) + '</b><p>' + esc(ui.drill.definition.instruction) + '</p></div>';
    }
    if (ui.drill && ui.drill.assessment && !ui.drill.completed) {
      h += '<div class="waiting-note">Answer the lesson drill in Tutor Bot before rolling.</div>';
      $('#turnPanel').innerHTML = h;
      return;
    }
    if (manualPrompt) {
      h += '<div class="waiting-note">' + esc(turnName) + ' is waiting for your prompt.</div>' +
        '<button class="bigbtn secondary" data-bot-next>' + (ui.tutorMode ? 'PROMPT TUTOR BOT' : 'PROMPT BOT') + '</button>';
    } else if (v.phase === 'lobby') h += '<p class="muted">Waiting for the host to start.</p>';
    else if (blocked) h += '<div class="waiting-note">' + (v.banner ? 'Waiting for banner confirmation…' : 'Resolving a card…') + '</div>';
    else if (!isActor) h += '<div class="waiting-note">Waiting for ' + esc(turnName) + '.</div>';
    else if (!v.rolledThisTurn) {
      h += '<button class="bigbtn" data-roll>ROLL d6</button>';
      if (v.cfg.manualDice) {
        h += '<div class="muted" style="font-size:10px;letter-spacing:.12em;margin-bottom:6px">OR ENTER YOUR OWN ROLL</div><div class="manual">' +
          [1, 2, 3, 4, 5, 6].map(function (n) { return '<button data-manual="' + n + '">' + n + '</button>'; }).join('') + '</div>';
      }
    } else if (v.canEndTurn) {
      h += '<button class="bigbtn" data-end>END TURN</button>';
      if ((ui.mode === 'local' || online.seat === 0) && !ui.drill) h += '<button class="bigbtn secondary" data-undo>UNDO LAST ACTION</button>';
    } else h += '<div class="waiting-note">Resolving…</div>';
    $('#turnPanel').innerHTML = h;
  }
  function tutorGuidance(v) {
    if (!v) return { key: 'noHint', vars: {} };
    if (v.phase === 'gameover') return { key: v.winner === 0 ? 'win' : 'loss', vars: {} };
    if (v.reveal) return { key: 'reveal', vars: {} };
    if (v.lastElimination) return { key: 'elimination', vars: { name: v.lastElimination.name, reason: v.lastElimination.reason } };
    if (v.banner) return { key: 'banner', vars: {} };
    if (v.waiting) return { key: 'waiting', vars: { name: v.waiting.name || 'Another player' } };
    if (v.prompt) return { key: 'prompt', vars: {} };
    if (v.turnIndex !== 0) {
      var other = v.players[v.turnIndex];
      return { key: 'botTurn', vars: { name: other ? other.name : 'Tutor Bot' } };
    }
    var me = v.players[0];
    if (!me || !me.alive) return { key: 'loss', vars: {} };
    if (!v.rolledThisTurn) return { key: 'humanRoll', vars: { tile: me.tile } };
    if (v.canEndTurn) {
      var card = v.you && v.you.hand.find(function (c) { return !c.sticky && !c.passive && c.playable !== false; });
      if (card) return { key: 'hintCard', vars: { card: card.id.toUpperCase(), text: card.text } };
      return { key: 'humanEnd', vars: { roll: v.lastDieRaw == null ? '—' : v.lastDieRaw } };
    }
    return { key: 'resolving', vars: {} };
  }
  function coachGuidance(v) {
    if (!Coach) return null;
    if (ui.mode === 'online') {
      if (!v) return null;
      var onlineHistory = readOnlineTutorArchive().filter(function (s) {
        return Number(s.seat) === Number(online.seat);
      });
      if (online.tutor && online.tutor.review) onlineHistory = onlineHistory.concat([online.tutor.review]);
      return Coach.guidance(v, online.seat, { history: onlineHistory,
        lessonKey: ui.onlineTutorLessonManual ? TUTOR_LESSONS[ui.onlineTutorLesson % TUTOR_LESSONS.length] : null });
    }
    if (ui.mode !== 'local' || !ui.localState) return null;
    return Coach.guidance(ui.localState, 0, { history: readTutorArchive(),
      lessonKey: ui.tutorLessonManual ? TUTOR_LESSONS[ui.tutorLesson % TUTOR_LESSONS.length] : (ui.drill ? null : tutorDefaultLessonKey()),
      drill: ui.drill, drillRoll: ui.drill && !ui.drill.used ? ui.drill.roll : null });
  }
  function tutorHint(v) {
    var g = coachGuidance(v);
    return g ? g.hint : tutorSay('hintWait');
  }
  function tutorExplanation(v) {
    var g = coachGuidance(v);
    return g ? g.explanation : tutorSay('explainWait');
  }
  function drillAssessmentHtml() {
    if (!Coach || !ui.drill || !ui.drill.assessment || ui.mode === 'online') return '';
    var drill = Coach.publicDrill(ui.drill.id);
    if (!drill) return '';
    var selected = ui.drill.answer == null ? '' : String(ui.drill.answer);
    var options = drill.options.map(function (option) {
      var value = String(option.value);
      return '<button type="button" class="ghost small tutor-drill-answer' + (selected === value ? ' on' : '') + '" data-drill-answer="' + esc(value) + '" aria-pressed="' + (selected === value ? 'true' : 'false') + '">' + esc(option.label) + '</button>';
    }).join('');
    var feedback = ui.drill.feedback ? '<div class="tutor-drill-feedback ' + (ui.drill.completed ? 'correct' : 'retry') + '" role="status">' + esc(ui.drill.feedback.feedback || '') + '</div>' : '';
    var sources = (drill.sources || []).map(function (s) { return s.artifact + ' · ' + s.locator; }).join('; ');
    return '<div class="tutor-drill-assessment"><b>LESSON DRILL · ' + esc(drill.evidence) + '</b>' +
      '<p>' + esc(drill.question) + '</p><div class="tutor-drill-options">' + options + '</div>' + feedback +
      '<p class="tutor-drill-sources">Sources: ' + esc(sources) + '</p>' +
      '<button type="button" class="ghost small" data-drill-retry>RESET ANSWER</button></div>';
  }
  function answerTutorDrill(value) {
    if (!Coach || !ui.drill || !ui.drill.assessment) return;
    var result = Coach.checkDrillAnswer(ui.drill.id, value);
    ui.drill.answer = String(value == null ? '' : value);
    ui.drill.feedback = result;
    ui.drill.attempts = (ui.drill.attempts || 0) + 1;
    ui.drill.completed = result.correct === true;
    render();
  }
  function resetTutorDrill() {
    if (!ui.drill) return;
    ui.drill.answer = null; ui.drill.feedback = null; ui.drill.completed = false;
    render();
  }
  function coachPanelHtml(g, note, onlineMode) {
    var lesson = g.lesson || Coach.LESSONS[0];
    var move = g.move && g.move.action ? '<div class="tutor-move"><b>SUGGESTED MOVE</b><p><strong>' + esc(g.move.label) + '</strong> — ' + esc(g.move.reason) + '</p>' +
      (g.canRecommend && (g.move.action.type !== 'ROLL' || g.move.action.value != null) ? '<button type="button" class="ghost small" data-tutor-use-move>USE SUGGESTION</button>' : '') + '</div>' : '';
    var drill = !onlineMode && lesson.drillId ? '<button type="button" class="ghost small" data-tutor-drill="' + esc(lesson.drillId) + '">START DRILL</button>' : '';
    var assessment = onlineMode ? '' : drillAssessmentHtml();
    return '<h3>TUTOR BOT' + (onlineMode ? ' · ONLINE' : '') + '</h3>' +
      '<p class="tutor-copy">' + esc(note) + '</p>' + assessment + move +
      '<div class="tutor-lesson"><b>LESSON ' + lesson.number + ' / ' + Coach.LESSONS.length + ' · ' + esc(lesson.title) + '</b><p>' + esc(lesson.text) + '</p>' + drill + '</div>' +
      '<div class="row tutor-actions">' +
      '<button type="button" class="ghost small tutor-talk" data-tutor-talk>BLEEPED DIALOGUE</button>' +
      '<button type="button" class="ghost small" data-tutor-hint>HINT</button>' +
      '<button type="button" class="ghost small" data-tutor-explain>EXPLAIN</button>' +
      '<button type="button" class="ghost small" data-tutor-lesson>NEXT LESSON</button>' +
      (onlineMode ? '<button type="button" class="ghost small" data-online-tutor-off>OPT OUT</button>' : '') + '</div>' +
      (onlineMode ? '<p class="review-privacy">' + esc(g.privacy) + '</p>' : '');
  }
  function recognitionPanelHtml() {
    if (!MoveRecognition || ui.mode !== 'local' || !ui.tutorMode || !ui.localState) return '';
    var moves = MoveRecognition.legalMoves(ui.localState, 0);
    if (!moves.length) return '';
    var labels = { random_roll: 'RANDOM ROLL', manual_roll: 'MANUAL ROLL', card_play: 'CARD PLAY', hold_turn: 'HOLD TURN', prompt_choice: 'PROMPT CHOICE', acknowledgment: 'CONTINUE', other: 'OTHER ACTION' };
    var groups = {}, order = [];
    moves.forEach(function (m) {
      if (!groups[m.category]) { groups[m.category] = 0; order.push(m.category); }
      groups[m.category]++;
    });
    var summary = order.map(function (key) { return (labels[key] || key) + ' ×' + groups[key]; }).join(' · ');
    var examples = moves.filter(function (m) { return m.category !== 'manual_roll' && m.category !== 'random_roll'; }).slice(0, 3).map(function (m) { return m.label; });
    var strategyMove = moves.find(function (m) {
      return m.strategy && m.strategy.keys && m.strategy.keys.length > 1;
    }) || moves[0];
    var strategy = strategyMove && strategyMove.strategy ? strategyMove.strategy.text : '';
    return '<div class="tutor-move move-recognition"><b>MOVE RECOGNITION · LOCAL HEURISTIC</b><p><strong>LEGAL NOW</strong> — ' + esc(summary) + '</p>' +
      (examples.length ? '<p>' + esc(examples.join(' · ')) + '</p>' : '') + (strategy ? '<p>' + esc(strategy) + '</p>' : '') +
      '<p class="muted">Random dice, board events, and card outcomes are review data—not automatic mistakes.</p></div>';
  }
  function renderTutor(v) {
    var panel = $('#tutorPanel');
    if (!panel) return;
    // A local match-first Tutor game is the normal match plus visual-novel
    // subtitles, not the old suggested-move/lesson/drill sidebar.
    if (legacyTutorSidebarSuppressed()) {
      panel.hidden = true;
      panel.innerHTML = '';
      return;
    }
    if (ui.mode === 'online') {
      panel.hidden = !v;
      if (!v) { panel.innerHTML = ''; return; }
      var payload = online.tutor || { enabled: false };
      if (!payload.enabled) {
        panel.innerHTML = '<h3>TUTOR</h3><p class="tutor-copy">Opt in to watch this match with tailored coaching and legal move suggestions for your own turn.</p>' +
          '<p class="review-privacy">Public views only. Private hands, decks, and other players’ private choices stay hidden.</p>' +
          '<button type="button" class="ghost small" data-online-tutor>OPT IN</button>';
        return;
      }
      if (ui.onlineTutorNoteVersion !== v.version) {
        ui.onlineTutorNote = '';
        ui.onlineTutorNoteVersion = v.version;
      }
      var onlineGuidance = coachGuidance(v);
      if (!onlineGuidance) { panel.hidden = true; panel.innerHTML = ''; return; }
      panel.innerHTML = coachPanelHtml(onlineGuidance, '', true) +
        analysisPreviewPanelHtml(online.analysis && online.analysis.preview);
      return;
    }
    var active = ui.mode === 'local' && ui.practiceBot && ui.tutorMode && !!v;
    panel.hidden = !active;
    if (!active) { panel.innerHTML = ''; ui.tutorNote = ''; return; }
    if (ui.tutorNoteVersion !== v.version) {
      ui.tutorNote = '';
      ui.tutorNoteVersion = v.version;
    }
    var guidance = coachGuidance(v), recognitionHtml = recognitionPanelHtml() + analysisPreviewPanelHtml(localAnalysisPreview());
    if (!guidance) {
      panel.hidden = !recognitionHtml;
      panel.innerHTML = tutorialControlsHtml() + recognitionHtml;
      return;
    }
    panel.innerHTML = tutorialControlsHtml() + coachPanelHtml(guidance, '', false) + recognitionHtml;
  }
  function renderPlayers(v) {
    var now = v.serverNow || Date.now();
    var turnKey = [v.turnIndex, v.turnCount, v.round].join(':');
    var turnChanged = ui.lastTurnVisual !== turnKey;
    ui.lastTurnVisual = turnKey;
    var h = '<h3>PAWNS &amp; STATUS</h3><div class="plist">';
    v.players.forEach(function (p) {
      var disc = '';
      var sa = v.seatActive && v.seatActive[String(p.i)];
      if (sa && now - sa > 120000) disc = ' DISCONNECTED';
      else if (sa && now - sa > 60000 && p.i === v.turnIndex) disc = ' IDLE';
      h += '<div class="prow' + (p.i === v.turnIndex ? ' current' + (turnChanged ? ' turn-changed' : '') : '') + (p.alive ? '' : ' dead') + disc + '">' +
        '<span class="pnum">' + (p.i + 1) + '</span>' +
        '<span><span class="pname">' + esc(p.name) + '</span>' +
        '<span class="tags">' + p.statuses.map(function (s) { return '<span class="tag">' + esc(s) + '</span>'; }).join('') +
        '<span class="tag">' + p.handCount + ' CARD' + (p.handCount === 1 ? '' : 'S') + '</span></span></span>' +
        '<span class="ptile">' + (p.tile < 0 ? '−' + Math.abs(p.tile) : p.tile) + '</span></div>';
    });
    h += '</div><div class="seatmap">';
    var seats = { 0: 1, 1: 5, 2: 7, 3: 3 };
    for (var i = 0; i < 9; i++) {
      var pidx = -1;
      Object.keys(seats).forEach(function (k) { if (seats[k] === i) pidx = Number(k); });
      if (i === 4) h += '<div>·</div>';
      else if (pidx >= 0 && pidx < v.players.length) h += '<div class="' + (pidx === v.turnIndex ? 'on' : '') + '">' + POS[pidx] + ' · ' + (pidx + 1) + '</div>';
      else h += '<div>&nbsp;</div>';
    }
    h += '</div>';
    $('#playersPanel').innerHTML = h;
  }
  function renderHand(v) {
    var hand = v.you ? v.you.hand : [];
    var h = '<h3>YOUR HAND' + (v.yourSeat != null ? ' · SEAT ' + (v.yourSeat + 1) : '') + '</h3>';
    if (!hand.length) h += '<div class="empty-note">No cards in hand. Land on an even tile to draw.</div>';
    else {
      h += '<div class="handgrid">' + hand.map(function (c) {
        var flag = c.sticky ? 'ONGOING' : (c.passive ? 'PASSIVE' : '');
        return '<button class="hcard' + (c.sticky ? ' sticky' : '') + '" data-card="' + c.uid + '" title="' + esc(c.text) + '">' +
          (flag ? '<span class="flag">' + flag + '</span>' : '') +
          '<img src="' + c.img + '" alt="' + c.id.toUpperCase() + '" loading="lazy">' +
          '<span class="cid">' + c.id.toUpperCase() + '</span></button>';
      }).join('') + '</div>';
      h += '<p class="muted" style="font-size:10px;margin:8px 0 0">Tap a card to play it. Do not show anyone your hand.</p>';
    }
    $('#handPanel').innerHTML = h;
  }
  function renderDeck(v) {
    var last = v.discardTop || v.lastCard;
    var h = '<h3>DECK / DISCARD</h3><div class="deckrow"><div class="deckstat"><div><b>' + v.deckCount + '</b>FACE DOWN</div><div><b>' + v.discardCount + '</b>PLAYED</div></div>';
    h += last ? '<img class="lastcard" src="' + last.img + '" alt="' + last.id.toUpperCase() + '" title="' + last.id.toUpperCase() + ' — ' + esc(last.text) + '">' : '<div class="lastcard empty">NO CARD PLAYED</div>';
    h += '</div>';
    if (v.globalFlags && v.globalFlags.length) h += '<p class="muted" style="font-size:10px;margin:8px 0 0">' + esc(v.globalFlags.join(' · ')) + '</p>';
    $('#deckPanel').innerHTML = h;
  }
  function renderCardActivity(v) {
    var box = $('#cardActivity');
    var face = $('#cardActivityFace');
    var text = $('#cardActivityText');
    if (!box || !face || !text) return;
    var c = v.discardTop || v.lastCard;
    if (!c) {
      box.className = 'card-activity empty';
      face.innerHTML = '<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;color:var(--mute);font-size:10px">—</div>';
      text.textContent = 'No card played yet.';
      return;
    }
    box.className = 'card-activity';
    face.innerHTML = '<img src="' + c.img + '" alt="' + c.id.toUpperCase() + '" title="' + c.id.toUpperCase() + '">';
    text.textContent = c.id.toUpperCase() + ' · ' + c.text;
  }
  function renderDM(v) {
    var allowed = !ui.drill && (ui.mode === 'local' || online.seat === 0);
    $('#dmPanel').hidden = !allowed;
    if (!allowed) return;
    var h = '<select id="dmPlayer">' + v.players.map(function (p) {
      return '<option value="' + p.i + '"' + (p.i === v.turnIndex ? ' selected' : '') + '>Player ' + (p.i + 1) + ' — ' + esc(p.name) + '</option>';
    }).join('') + '</select>';
    h += '<input id="dmTile" type="number" min="-9" max="100" value="1" placeholder="Tile number">';
    h += '<div class="dm-grid">' +
      '<button data-dm="settile">SET TILE</button><button data-dm="nemo">TO POINT NEMO</button>' +
      '<button data-dm="p1">+1</button><button data-dm="m1">−1</button>' +
      '<button data-dm="p5">+5</button><button data-dm="m5">−5</button>' +
      '<button data-dm="draw">DRAW A CARD</button><button data-dm="eliminate">ELIMINATE</button>' +
      '<button data-dm="reshuffle">SHUFFLE DECK</button><button data-dm="reverse">REVERSE ORDER</button>' +
      '<button data-dm="clear">CLEAR RULES</button><button data-dm="end">FORCE END TURN</button>' +
      '</div><button class="dm-wide" data-dm="undo">UNDO LAST ACTION</button>' +
      (v.banner ? '<button class="dm-wide" data-dm="skipbanner">SKIP ACTIVE BANNER</button>' : '') +
      (ui.mode === 'local' && !ui.practiceBot ? '<button class="dm-wide" data-dm="privacy">PASS-THE-DEVICE SCREENS: ' + (ui.noPrivacy ? 'OFF' : 'ON') + '</button>' : '') +
      '<button class="dm-wide" data-dm="new">' + (ui.mode === 'online' ? 'RESET ROOM (HOST)' : 'NEW GAME') + '</button>';
    h += '<p class="muted" style="font-size:10px;margin:8px 0 0">The table has the final say on anything the engine cannot judge.</p>';
    $('#dmControls').innerHTML = h;
  }
  function logCategory(l) {
    var txt = l.text || '';
    if (txt.indexOf('— Round') === 0 || txt.indexOf('rolls again') >= 0 || txt.indexOf('cannot roll') >= 0) return 'Turns';
    if (l.cardId || /\b(bc|gc|vc)\d+\b/i.test(txt) || /card|drew|steals|forfeit|discard/i.test(txt)) return 'Cards';
    return 'Moves';
  }
  function filterLogs(v) {
    var q = ui.logQuery.toLowerCase().trim();
    var arr = (v.log || []).filter(function (l) {
      if (ui.logFilter !== 'All' && logCategory(l) !== ui.logFilter) return false;
      if (q) {
        var hay = ('[' + l.n + '] ' + (l.cardId || '') + ' ' + l.text).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    return ui.logReverse ? arr.slice().reverse() : arr;
  }
  function renderLogLinesHtml(v, interactive) {
    var lines = filterLogs(v);
    if (!lines.length) return '<div class="empty-note" style="padding:12px 0">No matching log entries.</div>';
    return lines.map(function (l) {
      var thumb = l.cardId && C[l.cardId] ? '<img src="' + img(l.cardId) + '" alt="" loading="lazy">' : '';
      var isTurn = l.text.indexOf('— Round') === 0;
      var isHl = ui.highlightedCite === l.n;
      var numEl = interactive
        ? '<span class="ln">[' + l.n + ']</span>'
        : '<button type="button" class="ln-btn" data-openlog-n="' + l.n + '">[' + l.n + ']</button>';
      return '<div class="logline' + (isTurn ? ' turn' : '') + (isHl ? ' hl' : '') + '" data-log-n="' + l.n + '">' +
        numEl + thumb + '<span>' + esc(l.text) + '</span></div>';
    }).join('');
  }
  function renderLog(v) {
    var lines = (v.log || []).slice(-90).reverse();
    $('#logPanel').innerHTML = '<div class="log-head"><h3>LOG</h3><button type="button" class="ghost small" data-openlog>FULL LOG</button></div>' +
      lines.map(function (l) {
        var thumb = l.cardId && C[l.cardId] ? '<img src="' + img(l.cardId) + '" alt="" loading="lazy">' : '';
        return '<div class="logline' + (l.text.indexOf('— Round') === 0 ? ' turn' : '') + '">' +
          '<button type="button" class="ln-btn" data-openlog-n="' + l.n + '">[' + l.n + ']</button>' +
          thumb + '<span>' + esc(l.text) + '</span></div>';
      }).join('');
  }

  /* ---------------- overlays ---------------- */
  function overlayCardFace(c) {
    return '<div class="cardface"><img src="' + c.img + '" alt="' + c.id.toUpperCase() + '"><div class="ftext">' + esc(c.text) + '</div></div>';
  }
  function renderStoryProse(text) {
    var s = String(text || '');
    var out = '', last = 0;
    s.replace(/\[(\d+)\]/g, function (match, num, idx) {
      out += esc(s.slice(last, idx));
      var n = Number(num);
      var on = ui.highlightedCite === n ? ' on' : '';
      out += '<button type="button" class="cite-pill' + on + '" data-cite="' + n + '">[' + n + ']</button>';
      last = idx + match.length;
      return match;
    });
    out += esc(s.slice(last));
    return out;
  }
  function openLogModal(citeN) {
    ui.logModalOpen = true;
    if (citeN != null) {
      ui.highlightedCite = Number(citeN);
      ui.logReverse = false;
      ui.logFilter = 'All';
      ui.logQuery = '';
    }
    var v = currentView();
    if (v && v.log && v.log.length) ui.lastSeenLogN = v.log[v.log.length - 1].n;
    renderOverlay(v);
    renderCardBanner(v);
    if (matchFirst) matchFirst.logOpened(matchFirstContext());
    if (citeN != null) {
      var row = $('#overlay .logline[data-log-n="' + citeN + '"]');
      if (row && row.scrollIntoView) row.scrollIntoView({ block: 'center' });
    }
  }
  function renderLogModalHtml(v) {
    var latestN = v.log && v.log.length ? v.log[v.log.length - 1].n : 0;
    if (latestN > ui.lastSeenLogN) ui.lastSeenLogN = latestN;
    var filters = ['All', 'Turns', 'Cards', 'Moves'];
    return '<div class="kicker"><span>MATCH LOG · ' + (v.log ? v.log.length : 0) + ' ENTRIES</span><span>ROUND ' + v.round + '</span></div>' +
      '<h2>GAME LOG</h2>' +
      '<div class="log-toolbar">' +
      '<div class="seg" id="logFilterSeg">' +
      filters.map(function (f) {
        return '<button type="button" data-logfilter="' + f + '"' + (ui.logFilter === f ? ' class="on"' : '') + '>' + f.toUpperCase() + '</button>';
      }).join('') +
      '</div>' +
      '<input id="logModalSearch" value="' + esc(ui.logQuery) + '" placeholder="Search card, player, or #number">' +
      '<button type="button" class="ghost small" data-logorder>' + (ui.logReverse ? 'NEWEST FIRST' : 'OLDEST FIRST') + '</button>' +
      '</div>' +
      '<div id="logModalList" class="log-scroll">' + renderLogLinesHtml(v, true) + '</div>' +
      '<div class="actions"><button type="button" class="primary" data-closelog>CLOSE LOG</button></div>';
  }
  function renderBannerHtml(v) {
    var b = v.banner;
    var kickerLeft = b.kind === 'out' ? 'PLAYER OUT' : (b.private ? 'PRIVATE CARD' : 'CARD EFFECT');
    var kickerRight = (v.bannersCount && v.bannersCount > 1) ? ('1 OF ' + v.bannersCount) : '';
    var pendingNames = (b.pendingPids || []).map(function (pid) {
      return v.players[pid] ? v.players[pid].name : 'Player ' + (pid + 1);
    }).join(', ');
    var bodyHtml = '';
    if (b.cards && b.cards.length) {
      bodyHtml = '<div class="reveal-grid">' + b.cards.map(function (c) {
        return '<div class="rcard">' +
          '<div class="rcard-top"><img src="' + esc(c.img) + '" alt="' + esc(c.id.toUpperCase()) + '">' +
          '<div class="rcard-meta"><div class="rcard-id">' + esc(c.id.toUpperCase()) + '</div>' +
          '<div class="rcard-type">' + esc((c.type || '').toUpperCase()) + '</div></div></div>' +
          '<div class="rcard-text">' + esc(c.text) + '</div></div>';
      }).join('') + '</div><p>' + esc(b.text) + '</p>';
    } else if (b.card) {
      bodyHtml = overlayCardFace(b.card) + '<p>' + esc(b.text) + '</p>';
    } else if (b.cardId && C[b.cardId]) {
      bodyHtml = '<div class="cardface"><img src="' + esc(C[b.cardId].img) + '" alt="' + esc(b.cardId.toUpperCase()) + '"><div class="ftext">' + esc(b.text) + '</div></div>';
    } else {
      bodyHtml = '<p>' + esc(b.text) + '</p>';
    }
    if (b.detail) bodyHtml += '<p class="muted">' + esc(b.detail) + '</p>';
    var btnHtml = v.canAckBanner
      ? '<button type="button" class="primary" data-ackbanner>CONTINUE</button>'
      : '<button type="button" class="ghost" disabled>WAITING FOR ' + esc(pendingNames || 'PLAYER') + '</button>';
    return '<div class="kicker"><span>' + kickerLeft + '</span>' + (kickerRight ? '<span>' + kickerRight + '</span>' : '') + '</div>' +
      '<h2>' + esc(b.title || 'NOTICE') + '</h2>' +
      bodyHtml +
      '<div class="actions">' + (v.canAckBanner ? btnHtml : botPromptButtonHtml() + btnHtml) + '<button type="button" class="ghost" data-openlog>LOG</button></div>';
  }
  function renderRevealHtml(v) {
    var r = v.reveal, owner = v.players[r.pid] ? v.players[r.pid].name : 'the player';
    var items = revealItems(r);
    var hasJazz = !!(r.jazz || items.some(function (it) { return it.jazz; }));
    var body = '';
    if (items.length <= 1) {
      var it = items[0] || { card: r.card, text: r.text, kept: r.kept };
      if (!it.card || it.secret) {
        body = '<div class="kicker">DRAWN CARD · SECRET</div><h2>SECRET CARD</h2>' +
          '<p>' + esc(it.text || 'Kept secret in hand.') + '</p>' +
          (it.statusNote ? '<div class="status-note">' + esc(it.statusNote) + '</div>' : '');
      } else {
        body = '<div class="kicker">DRAWN CARD · ' + it.card.type.toUpperCase() + ' · ' + (it.kept ? 'KEPT IN HAND' : 'PLAYED IMMEDIATELY') + '</div>' +
          '<h2>' + it.card.id.toUpperCase() + '</h2>' + overlayCardFace(it.card) +
          (it.statusNote ? '<div class="status-note">' + esc(it.statusNote) + '</div>' : '');
      }
    } else {
      body = '<div class="kicker"><span>DRAWN CARDS · ' + items.length + ' CARDS</span><span>' + esc(owner.toUpperCase()) + '</span></div>' +
        '<h2>DREW ' + items.length + ' CARDS</h2>' +
        '<div class="reveal-grid">' + items.map(function (it) {
          if (!it.card || it.secret) {
            return '<div class="rcard secret"><div class="rcard-id">SECRET CARD</div>' +
              '<div class="rcard-text">' + esc(it.text || 'Kept secret in hand.') + '</div>' +
              (it.statusNote ? '<div class="rcard-note">' + esc(it.statusNote) + '</div>' : '') + '</div>';
          }
          return '<div class="rcard">' +
            '<div class="rcard-top"><img src="' + esc(it.card.img) + '" alt="' + esc(it.card.id.toUpperCase()) + '">' +
            '<div class="rcard-meta"><div class="rcard-id">' + esc(it.card.id.toUpperCase()) + '</div>' +
            '<div class="rcard-type">' + esc(it.card.type.toUpperCase()) + '</div>' +
            '<span class="rcard-badge">' + (it.kept ? 'KEPT IN HAND' : 'RESOLVES NEXT') + '</span></div></div>' +
            '<div class="rcard-text">' + esc(it.card.text) + '</div>' +
            (it.statusNote ? '<div class="rcard-note">' + esc(it.statusNote) + '</div>' : '') +
            '</div>';
        }).join('') + '</div>';
    }
    return {
      wide: items.length > 1,
      html: body +
        (hasJazz ? '<div style="margin-top:10px"><button type="button" class="ghost" data-jazz>PLAY JAZZ (GC25)</button></div>' : '') +
        '<div class="actions">' +
        (v.canAck ? '<button type="button" class="primary" data-ack>CONTINUE</button>' : botPromptButtonHtml() +
          '<button type="button" class="ghost" disabled>WAITING FOR ' + esc(owner) + '</button>') +
        '<button type="button" class="ghost" data-openlog>LOG</button></div>'
    };
  }
  var ANALYSIS_TIER_ORDER = ['brilliant', 'good', 'forced', 'inaccuracy', 'mistake', 'blunder', 'unscored'];
  var ANALYSIS_TIER_NAMES = {
    brilliant: ['brilliant move', 'brilliant moves'], good: ['good move', 'good moves'],
    forced: ['forced move', 'forced moves'], inaccuracy: ['inaccuracy', 'inaccuracies'],
    mistake: ['mistake', 'mistakes'], blunder: ['blunder', 'blunders'], unscored: ['unscored', 'unscored']
  };
  function analysisTierLabel(tier) {
    var names = ANALYSIS_TIER_NAMES[tier];
    return names ? names[0].replace(/^./, function (c) { return c.toUpperCase(); }) : 'Unscored';
  }
  function analysisTierCountsText(counts) {
    if (!counts || typeof counts !== 'object') return '';
    return ANALYSIS_TIER_ORDER.map(function (tier) {
      var n = Math.max(0, Number(counts[tier] || 0));
      if (!n) return '';
      var names = ANALYSIS_TIER_NAMES[tier];
      return n + ' ' + (n === 1 ? names[0] : names[1]);
    }).filter(function (text) { return !!text; }).join(' · ');
  }
  function learnerScenarioWhy(event) {
    event = event || {};
    if (event.privateOptions) return 'Private choice details are redacted; no scenario comparison is exposed.';
    var why = String(event.why || '').trim();
    if (why && !/(?:\b\d+\s*\/\s*100\b|\breference\s+(?:\d|rating|score)|\bheuristic\s+score|\brating\s+delta\b)/i.test(why)) return why;
    return 'Review the public situation at this decision point and name the trade-off you would choose next time.';
  }
  function analysisPreviewPanelHtml(preview) {
    if (!preview || !Array.isArray(preview.moves) || !preview.moves.length) return '';
    var moves = preview.moves.filter(function (m) {
      return m && typeof m === 'object' && !m.privateOptions && !/private decision/i.test(String(m.label || ''));
    }).slice(0, 4).map(function (m) {
      return '<p class="analysis-preview-note"><strong>' + esc(m.label) + '</strong> — ' + esc(learnerScenarioWhy(m)) + '</p>';
    }).join('');
    return '<div class="tutor-move move-analysis"><b>MOVE CHECK · SCENARIO NOTES</b>' + moves +
      '<p class="muted">A short “why” for each legal choice. No heuristic scores or private choices are shown.</p></div>';
  }
  function localAnalysisPreview() {
    if (!MoveAnalysis || !ui.localState) return null;
    try {
      var key = Number(ui.localState.version || 0) + ':0';
      if (ui.analysisPreviewKey !== key) {
        ui.analysisPreview = MoveAnalysis.preview(ui.localState, 0);
        ui.analysisPreviewKey = key;
      }
      return ui.analysisPreview;
    } catch (e) { return null; }
  }
  function matchAnalysisHtmlUnsafe(payload, options) {
    options = options || {};
    if (payload && payload.enabled === false) return '';
    var summary = payload && payload.summary ? payload.summary : payload;
    if (!summary || typeof summary !== 'object') return '';
    var players = (Array.isArray(summary.players) ? summary.players : []).filter(function (p) { return p && typeof p === 'object'; });
    var overallTiers = analysisTierCountsText(summary.tiers);
    var moves = (Array.isArray(summary.moves) ? summary.moves : []).filter(function (e) {
      if (!e || typeof e !== 'object' || e.privateOptions) return false;
      var label = e.chosen && typeof e.chosen === 'object' ? e.chosen.label : '';
      return !/private decision/i.test(String(label || ''));
    });
    var scored = moves.filter(function (e) { return e.scored && e.tier !== 'unscored'; });
    var hasNotable = scored.some(function (e) { return e.tier !== 'forced'; });
    if (hasNotable) moves = moves.filter(function (e) { return e.tier !== 'forced'; });
    moves = moves.slice(options.compact ? -4 : -10);
    var moveHtml = moves.map(function (e) {
      var chosen = e.chosen && typeof e.chosen === 'object' ? e.chosen : {};
      var tierLabel = e.tierLabel || analysisTierLabel(e.tier);
      var why = learnerScenarioWhy(e);
      var seatName = e.pid == null ? '' : ((players.filter(function (p) { return Number(p.seat) === Number(e.pid); })[0] || {}).name || ('Seat ' + (Number(e.pid) + 1)));
      var cites = (Array.isArray(e.cites) ? e.cites : []).slice(0, 2).map(function (n) {
        return '<button type="button" class="cite-pill" data-openlog-n="' + Number(n) + '">[' + Number(n) + ']</button>';
      }).join('');
      return '<div class="analysis-move"><b>' + esc(seatName) + ' · ' + esc(String(e.category || 'other').replace(/_/g, ' ').toUpperCase()) + '</b>' +
        '<span class="analysis-tier">' + esc(tierLabel) + '</span>' +
        '<p class="analysis-tier-reason">' + esc(why) + '</p>' +
        '<p>Chosen: ' + esc(chosen.label || 'other action') + '</p>' +
        (cites ? '<div class="review-cites">MATCH LOG ' + cites + '</div>' : '') + '</div>';
    }).join('');
    return '<section class="match-analysis" aria-label="Public move notes"><div class="kicker">MOVE NOTES · PUBLIC SCENARIOS</div>' +
      '<h3>WHY THESE MOVES</h3>' +
      (overallTiers ? '<p class="analysis-tier-counts analysis-overall-tiers">' + esc(overallTiers) + '</p>' : '') +
      (moves.length ? '<details class="analysis-moves"' + (options.compact ? '' : ' open') + '><summary>SCENARIO NOTES (' + moves.length + ' shown)</summary>' + moveHtml + '</details>' :
        '<p class="muted">No public scored learner moves are available yet. Random rolls, private choices, and resolutions are not ranked as mistakes.</p>') +
      '<p class="muted analysis-method">Short scenario notes explain the review label without exposing heuristic scores or player rankings. Forced moves are hidden while another notable scored decision is available.</p></section>';
  }
  function matchAnalysisHtml(payload, options) {
    try { return matchAnalysisHtmlUnsafe(payload, options); }
    catch (e) { return ''; }
  }
  function matchConclusionAnalysisHtml(v) {
    try {
      if (ui.mode === 'online') return online.analysis ? matchAnalysisHtml(online.analysis, { compact: true }) : '';
      if (ui.mode !== 'local' || !MoveAnalysis || !ui.localState) return '';
      var summary = MoveAnalysis.summarize(ui.localState, ensureLocalAnalysis());
      return summary ? matchAnalysisHtml(MoveAnalysis.publicSummary(summary, { allMoves: true }), { compact: true }) : '';
    } catch (e) { return ''; }
  }
  function onlineTutorReviewHtml(v) {
    if (!v || v.phase !== 'gameover' || !online.tutor || !online.tutor.enabled || !ui.onlineTutorReviewOpen) return '';
    var summary = online.tutor.review;
    if (!summary) return '<section class="tutor-review"><div class="kicker">ONLINE TUTOR REVIEW</div><p>No redacted review is available for this seat.</p></section>';
    var counts = summary.learnerCounts || {}, result = summary.result || {};
    var signals = (summary.signals || []).slice(0, 8).map(function (signal) {
      var cites = (signal.cites || []).map(function (n) {
        return '<button type="button" class="cite-pill" data-openlog-n="' + Number(n) + '">[' + Number(n) + ']</button>';
      }).join('');
      var decisions = signal.decisions && signal.decisions.length ? '<div class="review-decisions">' + signal.decisions.map(function (d) {
        return '<p><b>' + esc(d.prompt) + '</b><br>Chosen: ' + esc(d.chosen) + (d.available && d.available.length ? '<br>Available: ' + esc(d.available.join(' · ')) : '') + '</p>';
      }).join('') + '</div>' : '';
      return '<article class="review-signal review-' + esc(signal.kind) + '"><h4>' + esc(signal.title) + '</h4><p>' + esc(signal.text) + '</p>' + decisions +
        (cites ? '<div class="review-cites">MATCH LOG ' + cites + '</div>' : '') + '</article>';
    }).join('');
    return '<section class="tutor-review" aria-label="Online tutor review"><div class="kicker">ONLINE TUTOR REVIEW · THIS SEAT</div>' +
      '<h3>REVIEW &amp; NEXT LESSON</h3><p><b>' + esc(result.headline || 'GAME OVER') + '</b> — ' + esc(result.path || 'game over') + '<br>' +
      esc(result.reason || '') + '<br>' + Number(summary.rounds || 0) + ' rounds · ' + Number(summary.turns || 0) + ' turns</p>' +
      '<div class="review-stats"><p><b>YOUR COUNTS</b><br>' + Number(counts.rolls || 0) + ' rolls · ' + Number(counts.snakes || 0) + ' snakes · ' +
      Number(counts.ladders || 0) + ' ladders · ' + Number(counts.nemoEntries || 0) + ' Point Nemo entries · ' + Number(counts.exactMisses || 0) + ' exact-finish misses</p></div>' +
      matchAnalysisHtml(online.analysis, { compact: false }) +
      '<div class="review-signals">' + signals + '</div>' +
      '<div class="actions"><button type="button" class="ghost small" data-review-lesson="' + esc(summary.nextLesson || 'lesson6') + '">USE LESSON ' + esc(String(summary.nextLesson || 'lesson6').replace('lesson', '')) + '</button></div>' +
      '<p class="review-privacy">Individual to your opted-in seat. No other hand, deck, or private prompt choice is included.</p></section>';
  }
  function recognitionSummaryHtml(recognition) {
    if (!recognition) return '';
    var c = recognition.categories || {}, d = recognition.decisions || {}, o = recognition.opportunities || {}, b = recognition.board || {}, x = recognition.cardOutcomes || {};
    var labels = { random_roll: 'random rolls', manual_roll: 'manual rolls', card_play: 'card plays', hold_turn: 'hold turns', prompt_choice: 'prompt choices', acknowledgment: 'resolutions' };
    var counts = Object.keys(labels).map(function (key) { return Number(c[key] || 0) + ' ' + labels[key]; }).join(' · ');
    var strategies = (recognition.strategies || []).slice(0, 4).map(function (s) {
      return '<p><b>' + esc(s.title) + '</b> — ' + esc(s.text) + '</p>';
    }).join('');
    return '<div class="review-stats move-recognition"><p><b>MOVE RECOGNITION · LOCAL HEURISTIC</b><br>' + esc(counts) + '</p>' +
      '<p>Opportunities: ' + Number(o.exactFinish || 0) + ' exact-finish · ' + Number(o.sequence || 0) + ' sequence · ' +
      Number(o.nemoRolls || 0) + ' Nemo rolls · ' + Number(d.endWithPlayable || 0) + ' hold-with-playable-card</p>' +
      '<p>Card observations: ' + Number(x.boardEffect || 0) + ' board-effect tags · ' + Number(x.defenseOrBlock || 0) + ' defense/block tags · ' +
      Number(x.noTrackedMilestone || 0) + ' with no tracked milestone (not proof of no effect)</p>' +
      '<p>Board outcomes: ' + Number(b.snakes || 0) + ' snakes · ' + Number(b.ladders || 0) + ' ladders · ' +
      Number(b.exactMisses || 0) + ' exact-finish misses (not automatic mistakes)</p>' + strategies +
      '<p class="muted">Heuristic review only; raw-roll matches and observed outcomes do not prove optimal play.</p></div>';
  }
  function tutorReviewHtml(v) {
    if (ui.mode === 'online') return onlineTutorReviewHtml(v);
    if (!R || !tutorActive() || !v || v.phase !== 'gameover' || !ui.tutorReviewOpen) return '';
    archiveTutorGame();
    var summary = ui.tutorReview;
    if (!summary) summary = R.summarize(ui.localState, ui.tutorSession);
    if (!summary) return '';
    if (!summary.analysis && MoveAnalysis) {
      try {
        var fallbackAnalysis = MoveAnalysis.summarize(ui.localState, ensureLocalAnalysis());
        if (fallbackAnalysis) summary.analysis = MoveAnalysis.publicSummary(fallbackAnalysis, { allMoves: true });
      } catch (e) { /* retain the non-analysis tutor review */ }
    }
    var counts = summary.learnerCounts || {};
    var finalTiles = (summary.finalTiles || []).map(function (p) {
      return '<span><b>' + esc(p.name) + '</b> tile ' + esc(p.tile) + ' · sequence ' + Number(p.seq) + '/3</span>';
    }).join('');
    var stats = '<div class="review-stats"><p><b>YOUR COUNTS</b><br>' +
      Number(counts.rolls || 0) + ' rolls · ' + Number(counts.snakes || 0) + ' snakes · ' + Number(counts.ladders || 0) + ' ladders · ' +
      Number(counts.nemoEntries || 0) + ' Point Nemo entries · ' + Number(counts.nemoExits || 0) + ' exits · ' +
      Number(counts.exactMisses || 0) + ' exact-finish misses</p><p>' + finalTiles + '</p></div>';
    var habits = R.aggregate(readTutorArchive(), summary);
    var allSignals = summary.signals || [];
    var displaySignals = allSignals.filter(function (s) { return s.kind === 'review'; }).slice(0, 4)
      .concat(allSignals.filter(function (s) { return s.kind === 'strength'; })).slice(0, 8);
    var signals = displaySignals.map(function (signal) {
      var cites = (signal.cites || []).map(function (n) {
        return '<button type="button" class="cite-pill" data-openlog-n="' + Number(n) + '">[' + Number(n) + ']</button>';
      }).join('');
      var decisions = signal.decisions && signal.decisions.length
        ? '<div class="review-decisions">' + signal.decisions.map(function (d) {
            return '<p><b>' + esc(d.prompt) + '</b><br>Chosen: ' + esc(d.chosen) +
              (d.available && d.available.length ? '<br>Available: ' + esc(d.available.join(' · ')) : '') + '</p>';
          }).join('') + '</div>'
        : '';
      return '<article class="review-signal review-' + esc(signal.kind) + '">' +
        '<h4>' + esc(signal.title) + ' <span>LESSON ' + esc(String(signal.lesson || 'lesson6').replace('lesson', '')) + '</span></h4>' +
        '<p>' + esc(signal.text) + '</p>' + decisions +
        (cites ? '<div class="review-cites">MATCH LOG ' + cites + '</div>' : '') + '</article>';
    }).join('');
    var habitHtml = habits.length
      ? '<div class="review-habits"><h4>REPEATED HABITS · LAST ' + habits[0].comparable + ' COMPARABLE GAME' + (habits[0].comparable === 1 ? '' : 'S') + '</h4>' +
        habits.map(function (h) { return '<p>' + esc(h.text) + '</p>'; }).join('') + '</div>'
      : '<p class="muted review-habit-note">Repeated habits appear after the same review signal occurs in two comparable completed tutor games (up to five).</p>';
    var nextLesson = String(summary.nextLesson || 'lesson6');
    var nextLessonNumber = nextLesson.replace('lesson', '');
    return '<section class="tutor-review" aria-label="Local tutor review">' +
      '<div class="kicker">LOCAL TUTOR REVIEW · THIS GAME</div>' +
      '<h3>REVIEW &amp; HABIT SPOTTING</h3>' +
      '<p><b>' + esc(summary.result.headline) + '</b> — ' + esc(summary.result.path) + '<br>' +
      esc(summary.result.reason || 'The game has ended.') + '<br>' +
      Number(summary.rounds) + ' rounds · ' + Number(summary.turns) + ' turns</p>' + stats + recognitionSummaryHtml(summary.recognition) +
      matchAnalysisHtml(summary.analysis ? { summary: summary.analysis } : null, { compact: false }) +
      '<div class="review-signals">' + signals + '</div>' + habitHtml +
      '<div class="actions"><button type="button" class="ghost small" data-review-lesson="' + esc(nextLesson) + '">USE LESSON ' + esc(nextLessonNumber) + '</button></div>' +
      '<p class="review-privacy">Saved only in this browser. No hands, deck contents, undo snapshots, or online data are included.</p>' +
      '</section>';
  }
  function renderGameOverHtml(v) {
    var w = v.winner == null ? null : v.players[v.winner];
    var story = v.winStory;
    if (tutorActive() && v.phase === 'gameover') archiveTutorGame();
    var onlineTutor = ui.mode === 'online' && online.tutor && online.tutor.enabled && !lessonWatchActive();
    var reviewOpen = ui.mode === 'online' ? ui.onlineTutorReviewOpen : ui.tutorReviewOpen;
    var reviewButton = !lessonWatchActive() && (tutorActive() || onlineTutor)
      ? '<button type="button" class="ghost" data-tutor-review>' + (reviewOpen ? 'HIDE TUTOR REVIEW' : 'TUTOR REVIEW') + '</button>'
      : '';
    var recapButton = '<button type="button" class="ghost" data-match-recap>RULES RECAP</button>';
    var overviewButton = '<button type="button" class="ghost" data-match-overview>ASK TUTOR: MOVE OVERVIEW</button>';
    var partsHtml = story && story.parts
      ? '<p class="win-prose">' + story.parts.map(function (pt) { return renderStoryProse(pt.text); }).join(' ') + '</p>'
      : '<p>' + esc(v.endReason || 'The game has ended.') + '</p>';

    var citedHtml = '';
    if (story && story.citedLogs && story.citedLogs.length) {
      citedHtml = '<div class="cite-list">' + story.citedLogs.map(function (l) {
        var on = ui.highlightedCite === l.n ? ' on' : '';
        var thumb = l.cardId && C[l.cardId] ? '<img src="' + esc(C[l.cardId].img) + '" alt="">' : '';
        return '<button type="button" class="cite-item' + on + '" data-cite="' + l.n + '">' +
          '<span class="ln">[' + l.n + ']</span>' + thumb +
          '<span class="ct">' + esc(l.text) + '</span></button>';
      }).join('') + '</div>';
    }
    var seqExtra = '';
    if (w && w.seq === 3) {
      seqExtra = '<div class="seqsteps">3 → 7 → 13 (completed on separate turns)</div>';
    }
    var explainHeading = w ? ('WHY ' + w.name.toUpperCase() + ' WON') : 'WHY THE GAME ENDED';
    var missingSeats = ui.mode === 'online' && v.takenSeats && v.takenSeats.length < v.players.length;
    var newGameButton = missingSeats
      ? '<button type="button" class="primary" data-menu>CREATE A NEW ROOM</button>'
      : '<button type="button" class="primary" data-newgame>NEW GAME</button>';
    var citeHelp = story && story.citedLogs && story.citedLogs.length
      ? '<p class="muted">Tap any bracketed number like [1] to highlight the exact log event below, or open the full match log.</p>'
      : '';
    var watchReview = ui.lessonWatch && ui.lessonWatch.active
      ? '<section class="lesson-watch-review"><b>TUTOR LESSON WATCH · ' + esc(ui.lessonWatch.title) + '</b><p>' + esc(lessonWatchMessage(ui.lessonWatch)) + '</p></section>'
      : '';
    return '<div class="kicker">GAME OVER</div>' +
      '<h2>' + esc(story ? story.headline : (w ? w.name + ' WINS' : 'NO ONE WINS')) + '</h2>' +
      '<div class="seqbreak win-story">' +
      '<h3><span>' + esc(explainHeading) + '</span><button type="button" class="ghost small" data-openlog>FULL MATCH LOG</button></h3>' +
      seqExtra + partsHtml + citedHtml +
      '</div>' + citeHelp + watchReview + (lessonWatchActive() ? '' : matchConclusionAnalysisHtml(v) + tutorReviewHtml(v)) +
      '<div class="actions">' + newGameButton + reviewButton + recapButton + overviewButton +
      '<button type="button" class="ghost" data-menu>BACK TO MENU</button></div>';
  }
  function renderOverlay(v) {
    var ov = $('#overlay');
    if (!v) {
      ov.hidden = true; ov.innerHTML = ''; ov.classList.remove('passive', 'privacy-screen', 'overlay-animate');
      ui.overlaySignature = ''; return;
    }
    if (ui.mode === 'local' && (ui.noPrivacy || ui.practiceBot || v.phase === 'gameover')) ui.privacySeat = focusSeat();
    var needPrivacy = (ui.mode === 'local' && !ui.noPrivacy && !ui.practiceBot && v.phase !== 'gameover' && ui.privacySeat !== focusSeat());
    if (matchFirst) matchFirst.privacyScreen(matchFirstContext(), needPrivacy);

    // Keep search input focus alive while updating the Log Modal during polls/searches.
    if (ui.logModalOpen && !needPrivacy && !(v.banner && v.banner.kind === 'out') && ov.querySelector('#logModalSearch') && ov.querySelector('#logModalList')) {
      ov.querySelector('#logModalList').innerHTML = renderLogLinesHtml(v, true);
      var latestN = v.log && v.log.length ? v.log[v.log.length - 1].n : 0;
      if (latestN > ui.lastSeenLogN) ui.lastSeenLogN = latestN;
      return;
    }

    var h = '', cls = 'modal', passive = false, privacy = false;

    if (ui.drill && ui.drill.completed && ui.drill.choiceOpen) {
      cls = 'modal wide tutor-post-drill';
      h = postDrillChoiceHtml();
    } else if (v.banner && v.banner.kind === 'out') {
      cls = 'modal banner';
      h = renderBannerHtml(v);
    } else if (ui.logModalOpen && !needPrivacy) {
      cls = 'modal wide log-modal';
      h = renderLogModalHtml(v);
    } else if (v.phase === 'gameover') {
      cls = 'modal wide';
      h = renderGameOverHtml(v);
    } else if (ui.confirmCard) {
      var c = ui.confirmCard;
      var canPlayNow = !c.sticky && !c.passive && c.playable !== false &&
        v.yourSeat === v.turnIndex && v.you && v.you.alive &&
        !v.reveal && !v.prompt && !v.banner && !v.lastElimination;
      var kicker = c.sticky ? 'ONGOING' : (c.passive ? 'PASSIVE' : 'PLAY A CARD');
      var msg;
      if (c.sticky || c.passive || c.playable === false) {
        msg = '<p>' + (c.sticky
          ? 'Ongoing card — this stays in your hand and cannot be played to remove it.'
          : 'Passive card — keep this in your hand for its effect to stay active.') +
          '</p><div class="actions"><button type="button" class="primary" data-cancelconfirm>CLOSE</button></div>';
      } else if (!canPlayNow) {
        msg = '<p>Wait until your active turn (outside other reveals or prompts) to play this card.</p><div class="actions"><button type="button" class="primary" data-cancelconfirm>CLOSE</button></div>';
      } else {
        msg = '<p>Playing resolves its effect and the card goes to the discard pile.</p><div class="actions"><button type="button" class="primary" data-playconfirm>PLAY</button><button type="button" class="ghost" data-cancelconfirm>CANCEL</button></div>';
      }
      h = '<div class="kicker">' + kicker + ' · ' + c.type.toUpperCase() + '</div><h2>' + c.id.toUpperCase() + '</h2>' + overlayCardFace(c) + msg;
    } else if (needPrivacy) {
      ui.logModalOpen = false;
      var f = focusSeat(), nm = v.players[f] ? v.players[f].name : 'Player ' + (f + 1);
      privacy = true;
      h = '<div class="frame"><div class="kicker">PASS THE DEVICE</div>' +
        '<div class="pnum">' + (f + 1) + '</div><h2>' + esc(nm) + '</h2>' +
        '<p>The board and every hand stay hidden until you confirm it is your turn. Make sure nobody else can see the screen.</p>' +
        '<button type="button" class="primary" data-privacy>I’M ' + esc(nm) + ' — REVEAL</button>' +
        '<div class="hint">PRESS ENTER, OR TAP ANYWHERE ON THIS SCREEN</div>' +
        '<button type="button" class="skip" data-noprivacy>TURN OFF THESE SCREENS FOR THIS DEVICE</button></div>';
      cls = 'modal privacy';
    } else if (v.banner) {
      cls = (v.banner.cards && v.banner.cards.length > 1) ? 'modal wide banner' : 'modal banner';
      h = renderBannerHtml(v);
    } else if (v.lastElimination) {
      var le = v.lastElimination;
      h = '<div class="kicker">PLAYER OUT</div><h2>' + esc(le.name) + ' IS OUT</h2>' +
        '<p><strong>Why:</strong> ' + esc(le.reason) + '</p>' +
        '<p>Last tile: ' + (le.tile < 0 ? '−' + Math.abs(le.tile) : le.tile) + ' · Cards in hand when out: ' + le.handCount + '</p>' +
        '<div class="actions"><button type="button" class="primary" data-ackelim>CONTINUE</button></div>';
      cls = 'modal banner';
    } else if (v.reveal) {
      var rev = renderRevealHtml(v);
      cls = rev.wide ? 'modal wide' : 'modal';
      h = rev.html;
    } else if (v.prompt && v.canAnswer) {
      var p = v.prompt;
      h = '<div class="kicker"><span>' + (p.cardId ? p.cardId.toUpperCase() + ' · ' : '') + 'DECISION</span></div><h2>' + esc(p.title) + '</h2><p>' + esc(p.text) + '</p>';
      if (p.peek && p.peek.length) h += '<div class="peek">' + p.peek.map(function (c) { return '<img src="' + c.img + '" title="' + c.id.toUpperCase() + ' — ' + esc(c.text) + '">'; }).join('') + '</div>';
      h += '<div class="optlist">' + p.options.map(function (o, i) {
        return '<button type="button" class="opt" data-opt="' + i + '" style="--option-index:' + i + '"' + (o.disabled ? ' disabled' : '') + '>' +
          (o.img ? '<img src="' + o.img + '" alt="">' : '') + '<span class="ol">' + esc(o.label) + '</span></button>';
      }).join('') + '</div>' +
      '<div class="actions">' + botPromptButtonHtml() + '<button type="button" class="ghost" data-openlog>LOG</button></div>';
    } else if (v.waiting) {
      h = '<div class="kicker">WAITING</div><h2>' + esc(v.waiting.name) + '</h2><p>' + esc(v.waiting.title || 'is looking at a card. Hands stay private until they are done.') + '</p>' +
        '<div class="actions">' + botPromptButtonHtml() + '</div>';
      cls = 'modal banner'; passive = true;
    }
    if (!h) {
      ov.hidden = true; ov.innerHTML = ''; ov.classList.remove('passive', 'privacy-screen', 'overlay-animate');
      ui.overlaySignature = ''; return;
    }
    var wasHidden = ov.hidden;
    var signature = cls + '|' + passive + '|' + privacy + '|' + h;
    var shouldAnimate = wasHidden || ui.overlaySignature !== signature;
    ov.hidden = false;
    ov.classList.toggle('passive', passive);
    ov.classList.toggle('privacy-screen', privacy);
    ov.innerHTML = '<div class="' + cls + '">' + h + '</div>';
    ui.overlaySignature = signature;
    if (shouldAnimate) {
      ov.classList.remove('overlay-animate');
      void ov.offsetWidth;
      ov.classList.add('overlay-animate');
      clearTimeout(ui.overlayTimer);
      ui.overlayTimer = setTimeout(function () { ov.classList.remove('overlay-animate'); }, 600);
    }
  }

  /* ---------------- card index ---------------- */
  function renderCards() {
    var q = ui.cardQuery.toLowerCase().trim();
    var list = E.CARD_IDS.filter(function (id) {
      var c = C[id];
      if (ui.cardFilter !== 'All' && c.type !== ui.cardFilter) return false;
      if (q && (id + ' ' + c.text + ' ' + c.type).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    $('#cardCount').textContent = list.length + ' / 108';
    $('#cardGrid').innerHTML = list.map(function (id) {
      var c = C[id];
      return '<div class="carditem"><img src="' + c.img + '" alt="' + id.toUpperCase() + '" loading="lazy">' +
        '<div class="cid"><span>' + id.toUpperCase() + '</span><span>' + c.type.toUpperCase() + '</span></div>' +
        '<div class="ct">' + esc(c.text) + '</div></div>';
    }).join('');
  }

  /* ---------------- events ---------------- */
  function bind() {
    $('#nav').addEventListener('click', function (e) {
      var b = e.target.closest('.nav-btn'); if (b) go(b.dataset.screen);
    });
    $('#brandBtn').addEventListener('click', function () { if (ui.mode !== 'menu') go('game'); else go('setup'); });
    $('#jazzBtn').addEventListener('click', function () { toggleJazz(); });
    $('#invertBtn').addEventListener('click', function () {
      ui.light = !ui.light; document.body.classList.toggle('light', ui.light);
      $('#invertBtn').textContent = ui.light ? 'BLACK' : 'INVERT';
      savePrefs();
    });
    // menu: local
    $('#localPlayers').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      $$('#localPlayers button').forEach(function (x) { x.classList.remove('on'); });
      b.classList.add('on'); ui.localPlayers = Number(b.dataset.n); renderNames();
    });
    $('#onlinePlayers').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      $$('#onlinePlayers button').forEach(function (x) { x.classList.remove('on'); });
      b.classList.add('on'); ui.onlinePlayers = Number(b.dataset.n);
    });
    $('#startLocal').addEventListener('click', function () { startLocal(false); });
    $('#resumeLocal').addEventListener('click', function () { startLocal(true); });
    $('#practiceBots').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      $$('#practiceBots button').forEach(function (x) { x.classList.remove('on'); });
      b.classList.add('on');
    });
    $('#practiceMode').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var nextMode = b.dataset.mode === 'tutor' ? 'tutor' : 'bots';
      var firstTutorSelection = nextMode === 'tutor' && ui.practiceMode !== 'tutor' && !ui.tutorIntroDone;
      ui.practiceMode = nextMode;
      ui.drillMenuOpen = false;
      renderPracticeMode();
      renderDrillMenu();
      // TUTOR is the learner's explicit entry point to the retained intro.
      // Open it as soon as that mode is chosen, not only after a second click
      // on START TUTOR; completed profiles keep their normal practice controls.
      if (firstTutorSelection) startTutorOnboarding();
    });
    $('#startPractice').addEventListener('click', function () { startPractice(); });
    $('#declinePracticeTutorial').addEventListener('click', function () { startPractice(true); });
    if ($('#autoBotTurns')) $('#autoBotTurns').addEventListener('change', function () {
      setAutoBotTurns(this.checked);
    });
    if ($('#tutorDrills')) $('#tutorDrills').addEventListener('click', function (e) {
      if (e.target.closest('[data-open-drill-menu]')) { openDrillMenu(); return; }
      if (e.target.closest('[data-replay-tutor-intro]')) { startTutorOnboarding(); return; }
      var b = e.target.closest('[data-drill]'); if (b) startDrill(b.dataset.drill);
    });
    if ($('#drillMenu')) $('#drillMenu').addEventListener('click', function (e) {
      if (e.target.closest('[data-close-drill-menu]')) { closeDrillMenu(); return; }
      if (e.target.closest('[data-replay-tutor-intro]')) { closeDrillMenu(false); startTutorOnboarding(); return; }
      var b = e.target.closest('[data-drill]');
      if (b) { closeDrillMenu(false); startDrill(b.dataset.drill); }
    });
    if ($('#tutorAccessibilityControls')) {
      $('#tutorAccessibilityControls').addEventListener('input', handleTutorSettingInput);
      $('#tutorAccessibilityControls').addEventListener('change', handleTutorSettingInput);
    }
    $('#leaveMatch').addEventListener('click', leaveMatch);

    // menu: online
    $('#createRoom').addEventListener('click', createRoom);
    $('#joinRoom').addEventListener('click', joinRoom);
    if ($('#onlineTutorOptIn')) $('#onlineTutorOptIn').addEventListener('change', function () { setOnlineTutor(this.checked); });
    $('#startOnline').addEventListener('click', function () { postAction({ type: 'START' }); });
    $('#copyLink').addEventListener('click', function () { copyText(linkFor(online.code)); });
    $('#copyGameLink').addEventListener('click', function () { copyText(gameUrl()); });
    $('#roomLinkText').addEventListener('click', function () { copyText(linkFor(online.code)); });
    $('#leaveRoom').addEventListener('click', leaveRoom);
    $('#partySize').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      $$('#partySize button').forEach(function (x) { x.classList.remove('on'); });
      b.classList.add('on');
      var n = Number(b.dataset.n);
      postAction({ type: 'SET_CONFIG', cfg: { players: n } });
    });
    $('#roomSeats').addEventListener('click', function (e) {
      var b = e.target.closest('[data-kick]'); if (!b) return;
      kickPlayer(Number(b.dataset.kick));
    });

    // game: turn panel & mobile bar
    function turnButton(b) {
      if (!b) return;
      if (b.dataset.openlog !== undefined) { openLogModal(); renderMobileBar(currentView()); return; }
      if (b.dataset.jumphand !== undefined) {
        var hp = $('#handPanel');
        if (hp && hp.scrollIntoView) hp.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      if (b.dataset.botNext !== undefined) {
        promptBot();
      }
      else if (b.dataset.roll !== undefined) act({ type: 'ROLL' });
      else if (b.dataset.manual) act({ type: 'ROLL', value: Number(b.dataset.manual) });
      else if (b.dataset.end !== undefined) act({ type: 'END_TURN' });
      else if (b.dataset.undo !== undefined) act({ type: 'UNDO' });
    }
    function onTurnClick(e) { turnButton(e.target.closest('button')); }
    $('#turnPanel').addEventListener('click', onTurnClick);
    $('#mobileBar').addEventListener('click', onTurnClick);
    $('#tutorPanel').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var v = currentView();
      if (!v) return;
      var onlineMode = ui.mode === 'online';
      if (b.dataset.tutorialReplay !== undefined) { replayTutorialBeat(); return; }
      if (b.dataset.tutorialSkip !== undefined) { skipTutorialChapter(); return; }
      if (b.dataset.tutorialDebrief !== undefined) { showTutorialDebrief(); return; }
      if (b.dataset.drillAnswer !== undefined) { answerTutorDrill(b.dataset.drillAnswer); return; }
      if (b.dataset.drillRetry !== undefined) { resetTutorDrill(); return; }
      if (b.dataset.onlineTutor !== undefined) { setOnlineTutor(true); return; }
      if (b.dataset.onlineTutorOff !== undefined) { setOnlineTutor(false); return; }
      if (b.dataset.tutorDrill !== undefined) { startDrill(b.dataset.tutorDrill); return; }
      if (b.dataset.tutorTalk !== undefined) {
        var talked = coachGuidance(v);
        openTutorMessage(talked && talked.note ? talked.note : tutorHint(v), { selector: '#turnPanel' }, 'coach');
        return;
      }
      if (b.dataset.tutorUseMove !== undefined) {
        var suggested = coachGuidance(v);
        if (!suggested || !suggested.move || !suggested.move.action) return;
        if (suggested.move.action.type === 'ROLL' && suggested.move.action.value == null) {
          toast('ROLL THE DIE YOURSELF, THEN REVIEW THE NEXT SUGGESTION'); return;
        }
        act(suggested.move.action);
        return;
      }
      if (b.dataset.tutorHint !== undefined) {
        var hintText = tutorHint(v);
        if (onlineMode) ui.onlineTutorNote = hintText; else ui.tutorNote = hintText;
        openTutorMessage(hintText, { selector: '#turnPanel' }, 'coach');
      } else if (b.dataset.tutorExplain !== undefined) {
        var explanationText = tutorExplanation(v);
        if (onlineMode) ui.onlineTutorNote = explanationText; else ui.tutorNote = explanationText;
        openTutorMessage(explanationText, { selector: '#turnPanel' }, 'coach');
      } else if (b.dataset.tutorLesson !== undefined) {
        var current = coachGuidance(v), key = current && current.lesson ? current.lesson.key : TUTOR_LESSONS[0];
        var index = TUTOR_LESSONS.indexOf(key); if (index < 0) index = 0;
        if (onlineMode) {
          ui.onlineTutorLesson = (index + 1) % TUTOR_LESSONS.length;
          ui.onlineTutorLessonManual = true; ui.onlineTutorNote = '';
        } else {
          ui.tutorLesson = (index + 1) % TUTOR_LESSONS.length;
          ui.tutorLessonManual = true; ui.tutorNote = '';
        }
      }
      if (b.dataset.tutorLesson !== undefined && Coach) {
        var nextLesson = Coach.LESSONS[(index + 1) % Coach.LESSONS.length];
        if (nextLesson) openTutorMessage(nextLesson.text, { selector: '#turnPanel' }, 'coach');
      }
      if (onlineMode) ui.onlineTutorNoteVersion = v.version; else ui.tutorNoteVersion = v.version;
      renderTutor(v);
    });
    var boardLogBtn = $('#boardLogBtn');
    if (boardLogBtn) boardLogBtn.addEventListener('click', function () { openLogModal(); });

    // sidebar log
    $('#logPanel').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.openlogN !== undefined) openLogModal(Number(b.dataset.openlogN));
      else if (b.dataset.openlog !== undefined) openLogModal();
    });

    // persistent card banner
    $('#cardBanner').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.dismissCb !== undefined) { shiftCardBanner(); }
      else if (b.dataset.openlog !== undefined) { openLogModal(); }
    });

    // hand
    $('#handPanel').addEventListener('click', function (e) {
      var b = e.target.closest('[data-card]'); if (!b) return;
      var v = currentView(); if (!v || !v.you) return;
      if (ui.practiceBot && v.yourSeat !== v.turnIndex) { toast('WAIT FOR YOUR TURN'); return; }
      var c = v.you.hand.find(function (x) { return x.uid === Number(b.dataset.card); });
      if (c) { ui.confirmCard = c; renderOverlay(v); }
    });
    // dm
    $('#dmControls').addEventListener('click', function (e) {
      var b = e.target.closest('[data-dm]'); if (!b) return;
      var pid = Number($('#dmPlayer').value), tile = Number($('#dmTile').value) || 1;
      var k = b.dataset.dm;
      if (k === 'settile') act({ type: 'DM_SET_TILE', pid: pid, tile: tile });
      else if (k === 'nemo') act({ type: 'DM_NEMO', pid: pid });
      else if (k === 'p1') act({ type: 'DM_MOVE', pid: pid, delta: 1 });
      else if (k === 'm1') act({ type: 'DM_MOVE', pid: pid, delta: -1 });
      else if (k === 'p5') act({ type: 'DM_MOVE', pid: pid, delta: 5 });
      else if (k === 'm5') act({ type: 'DM_MOVE', pid: pid, delta: -5 });
      else if (k === 'draw') act({ type: 'DM_DRAW', pid: pid, count: 1 });
      else if (k === 'eliminate') act({ type: 'DM_ELIMINATE', pid: pid });
      else if (k === 'reshuffle') act({ type: 'DM_RESHUFFLE' });
      else if (k === 'reverse') act({ type: 'DM_REVERSE' });
      else if (k === 'clear') act({ type: 'DM_CLEAR_RULES' });
      else if (k === 'end') act({ type: 'DM_END_TURN' });
      else if (k === 'skipbanner') act({ type: 'DM_SKIP_BANNER' });
      else if (k === 'undo') act({ type: 'UNDO' });
      else if (k === 'privacy') {
        ui.noPrivacy = !ui.noPrivacy; savePrefs();
        ui.privacySeat = ui.noPrivacy ? focusSeat() : null;
        toast(ui.noPrivacy ? 'PASS-THE-DEVICE SCREENS OFF' : 'PASS-THE-DEVICE SCREENS ON');
        render();
      }
      else if (k === 'new') {
        if (ui.mode === 'online') postAction({ type: 'RESET' });
        else if (ui.practiceBot) startPractice();
        else startLocal(false);
      }
    });

    // overlay search input (live update without losing focus)
    $('#overlay').addEventListener('input', function (e) {
      if (e.target && e.target.id === 'logModalSearch') {
        ui.logQuery = e.target.value;
        var listEl = $('#overlay #logModalList');
        var v = currentView();
        if (listEl && v) listEl.innerHTML = renderLogLinesHtml(v, true);
      }
    });

    // overlay clicks
    $('#overlay').addEventListener('click', function (e) {
      var isPrivacy = $('#overlay').classList.contains('privacy-screen');
      var b = e.target.closest('button');
      if (!b) { if (isPrivacy) { ui.privacySeat = focusSeat(); render(); } return; }
      if (b.dataset.noprivacy !== undefined) {
        ui.noPrivacy = true; savePrefs(); ui.privacySeat = focusSeat();
        toast('PASS-THE-DEVICE SCREENS OFF'); render(); return;
      }
      if (isPrivacy && b.dataset.privacy === undefined) { ui.privacySeat = focusSeat(); render(); return; }
      var v = currentView();
      if (b.dataset.postDrill !== undefined) { choosePostDrill(b.dataset.postDrill); return; }
      if (b.dataset.drillReplay !== undefined) {
        var replayDrillId = ui.drill && ui.drill.id;
        if (replayDrillId) startDrill(replayDrillId);
        return;
      }
      if (b.dataset.privacy !== undefined) { ui.privacySeat = focusSeat(); render(); }
      else if (b.dataset.botNext !== undefined) { promptBot(); }
      else if (b.dataset.matchRecap !== undefined) {
        var recapController = ensureMatchFirst();
        if (recapController) recapController.openRecap();
        return;
      }
      else if (b.dataset.matchOverview !== undefined) { openMatchOverview(); return; }
      else if (b.dataset.tutorReview !== undefined) {
        if (ui.mode === 'online') ui.onlineTutorReviewOpen = !ui.onlineTutorReviewOpen;
        else ui.tutorReviewOpen = !ui.tutorReviewOpen;
        renderOverlay(v);
      }
      else if (b.dataset.reviewLesson !== undefined) {
        var reviewLesson = String(b.dataset.reviewLesson);
        var reviewLessonIndex = TUTOR_LESSONS.indexOf(reviewLesson);
        if (ui.mode === 'online') {
          ui.onlineTutorLesson = reviewLessonIndex >= 0 ? reviewLessonIndex : 0;
          ui.onlineTutorLessonManual = true; ui.onlineTutorNote = '';
          ui.onlineTutorNoteVersion = v.version;
        } else {
          ui.tutorLesson = reviewLessonIndex >= 0 ? reviewLessonIndex : 0;
          ui.tutorLessonManual = true;
          ui.tutorNote = tutorSay(TUTOR_LESSONS[ui.tutorLesson]);
          ui.tutorNoteVersion = v.version;
        }
        var reviewedLesson = Coach && Coach.LESSONS[ui.mode === 'online' ? ui.onlineTutorLesson : ui.tutorLesson];
        if (reviewedLesson) openTutorMessage(reviewedLesson.text, { selector: '#turnPanel' }, 'coach');
        renderTutor(v);
        toast('LESSON ' + ((ui.mode === 'online' ? ui.onlineTutorLesson : ui.tutorLesson) + 1) + ' SELECTED' + (ui.mode === 'online' ? '' : ' FOR THE NEXT PRACTICE GAME'));
      }
      else if (b.dataset.openlogN !== undefined) { openLogModal(Number(b.dataset.openlogN)); }
      else if (b.dataset.openlog !== undefined) { openLogModal(); }
      else if (b.dataset.closelog !== undefined) {
        ui.logModalOpen = false; renderOverlay(v); renderCardBanner(v);
        if (ui.practiceBot && ui.mode === 'local' && ui.localState && ui.localState.phase === 'turn' && !ui.localState.gameover) maybeBotTurn();
      }
      else if (b.dataset.logfilter !== undefined) {
        ui.logFilter = b.dataset.logfilter;
        $$('#overlay #logFilterSeg button').forEach(function (x) { x.classList.toggle('on', x.dataset.logfilter === ui.logFilter); });
        var listEl = $('#overlay #logModalList');
        if (listEl && v) listEl.innerHTML = renderLogLinesHtml(v, true);
      }
      else if (b.dataset.logorder !== undefined) {
        ui.logReverse = !ui.logReverse;
        b.textContent = ui.logReverse ? 'NEWEST FIRST' : 'OLDEST FIRST';
        var listEl2 = $('#overlay #logModalList');
        if (listEl2 && v) listEl2.innerHTML = renderLogLinesHtml(v, true);
      }
      else if (b.dataset.cite !== undefined) {
        var citeN = Number(b.dataset.cite);
        if (ui.highlightedCite === citeN) {
          openLogModal(citeN);
        } else {
          ui.highlightedCite = citeN;
          renderOverlay(v);
          var item = $('#overlay .cite-item[data-cite="' + citeN + '"]');
          if (item && item.scrollIntoView) item.scrollIntoView({ block: 'nearest' });
        }
      }
      else if (b.dataset.ackbanner !== undefined) { act({ type: 'ACK_BANNER' }); }
      else if (b.dataset.ackelim !== undefined) { act({ type: 'ACK_ELIM' }); render(); }
      else if (b.dataset.ack !== undefined) act({ type: 'ACK' });
      else if (b.dataset.jazz !== undefined) toggleJazz(true);
      else if (b.dataset.opt !== undefined && v && v.prompt) {
        var o = v.prompt.options[Number(b.dataset.opt)];
        if (o && !o.disabled) act({ type: 'ANSWER', value: o.value });
      }
      else if (b.dataset.playconfirm !== undefined) {
        var c = ui.confirmCard; ui.confirmCard = null;
        if (c) act({ type: 'PLAY_CARD', uid: c.uid });
      }
      else if (b.dataset.cancelconfirm !== undefined) { ui.confirmCard = null; render(); }
      else if (b.dataset.newgame !== undefined) {
        if (ui.mode === 'online') postAction({ type: 'RESET' });
        else if (ui.practiceBot) startPractice();
        else startLocal(false);
      }
      else if (b.dataset.menu !== undefined) {
        if (ui.mode === 'online') { leaveRoom(); return; }
        stopBots(); pollGeneration++;
        if (matchFirst) matchFirst.stop();
        clearCardBanners();
        ui.logModalOpen = false; ui.highlightedCite = null;
        ui.practiceBot = false; ui.prevState = null;
        ui.tutorSession = null; ui.tutorReview = null; ui.tutorReviewOpen = false;
        ui.drill = null;
        ui.pendingLessonWatch = null; clearLessonWatch();
        ui.mode = 'menu'; ui.screen = 'setup';
        render();
      }
    });

    // card index
    $('#cardFilter').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      $$('#cardFilter button').forEach(function (x) { x.classList.remove('on'); });
      b.classList.add('on'); ui.cardFilter = b.dataset.f; renderCards();
    });
    $('#cardSearch').addEventListener('input', function (e) { ui.cardQuery = e.target.value; renderCards(); });

    // keyboard: 1-6 manual dice, enter to continue
    document.addEventListener('keydown', function (e) {
      if (ui.drillMenuOpen && e.key === 'Escape') { e.preventDefault(); closeDrillMenu(); return; }
      if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
      if (e.target && e.target.closest && e.target.closest('#tutorCompanion')) return;
      if (tutorDialogue && tutorDialogue.active) return;
      if (ui.tutorialMode && ui.tutorial && ui.tutorial.paused) return;
      if (ui.logModalOpen && e.key === 'Escape') {
        e.preventDefault(); ui.logModalOpen = false; var vEsc = currentView(); renderOverlay(vEsc); renderCardBanner(vEsc);
        if (ui.practiceBot && ui.mode === 'local' && ui.localState && ui.localState.phase === 'turn' && !ui.localState.gameover) maybeBotTurn();
        return;
      }
      if ($('#overlay').classList.contains('privacy-screen') && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault(); ui.privacySeat = focusSeat(); render(); return;
      }
      var v = currentView();
      if (!ui.logModalOpen && v && (e.key === 'Enter' || e.key === ' ')) {
        if (manualBotPrompt()) { e.preventDefault(); promptBot(); return; }
        if (v.banner && v.canAckBanner) { e.preventDefault(); act({ type: 'ACK_BANNER' }); return; }
        if (v.reveal && v.canAck) { e.preventDefault(); act({ type: 'ACK' }); return; }
      }
    });
  }

  function init() {
    bind();
    ensureMatchFirst();
    renderNames();
    renderShareLine();
    try {
      ui.light = storageGet('vusal.light') === '1';
      ui.noPrivacy = storageGet('vusal.noPrivacy') === '1';
      // Automatic turns remain the default for existing practice games.
      ui.autoBotTurns = storageGet('vusal.autoBotTurns') !== '0';
    } catch (e) {}
    getTutorProfile();
    applyTutorSettings(ui.tutorSettings);
    renderTutorAccessibility();
    document.body.classList.toggle('light', ui.light);
    $('#optPrivacy').checked = ui.noPrivacy;
    $('#autoBotTurns').checked = ui.autoBotTurns;
    $('#invertBtn').textContent = ui.light ? 'BLACK' : 'INVERT';
    var params = new URLSearchParams(location.search);
    if (params.get('room')) { $('#joinCode').value = params.get('room').toUpperCase(); $('#joinName').focus(); }
    if (!/^https?:$/.test(location.protocol)) {
      var note = document.createElement('p');
      note.className = 'muted';
      note.style.cssText = 'font-size:11px;margin-top:14px;border-top:1px solid var(--line2);padding-top:10px';
      note.textContent = 'Standalone file: PASS & PLAY works offline, but JAZZ needs the assets/jazz folder beside this file. ONLINE ROOMS need the server build (npm start). For different houses, tunnel or deploy it — see DEPLOY.md in the full-game ZIP.';
      $('#onlineForms').appendChild(note);
    }
    go('setup');
    // A new local profile gets the retained introduction without requiring a
    // second START TUTOR click. Room joins stay in their requested online flow;
    // returning profiles keep the normal menu and explicit REPLAY INTRO control.
    if (!params.get('room') && !ui.tutorIntroDone) {
      ui.practiceMode = 'tutor';
      renderPracticeMode();
      startTutorOnboarding();
    }
  }
  init();
})();
