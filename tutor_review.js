/* VUSAL — local tutor review and habit spotting.
 * This module deliberately has no DOM or storage dependency. The UI keeps the
 * compact summaries in localStorage; raw hands, decks and undo data stay out.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.VusalTutorReview = factory();
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  var ARCHIVE_KEY = 'vusal.tutor.reviewArchive.v1';
  var SESSION_KEY = 'vusal.tutor.session.v1';
  var MAX_ARCHIVE = 50;
  var RECOGNITION_CATEGORIES = {
    random_roll: true, manual_roll: true, card_play: true, hold_turn: true,
    prompt_choice: true, acknowledgment: true, undo: true, administrative: true, other: true
  };
  function safeRecognitionTag(tag) {
    return typeof tag === 'string' && /^[a-z][a-z0-9_]*$/.test(tag);
  }

  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function number(value, fallback) { var n = Number(value); return isFinite(n) ? n : (fallback || 0); }
  function makeId() { return 'tutor-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8); }
  function eligible(state) {
    return !!(state && state.cfg && state.cfg.practiceBot && state.cfg.tutorMode && !state.cfg.online);
  }
  function configKey(state) {
    var cfg = state && state.cfg ? state.cfg : {};
    return JSON.stringify({ exactFinish: cfg.exactFinish !== false, sequenceWin: cfg.sequenceWin !== false });
  }
  function player(state, pid) { return state && state.players ? state.players[pid] : null; }
  function isPrivatePrompt(prompt) {
    if (!prompt) return false;
    var data = prompt.data || {};
    return !!(prompt.privateOptions || prompt.kind === 'cards' || prompt.peek ||
      (data && (Array.isArray(data.cards) || data.card)));
  }
  function playerName(state, pid) {
    var p = player(state, pid);
    return p ? (p.name || ('Player ' + (pid + 1))) : 'Player ' + (pid + 1);
  }
  function handCard(state, pid, uid) {
    var p = player(state, pid);
    return p && p.hand ? p.hand.find(function (c) { return c.uid === uid; }) : null;
  }
  function eligibleCards(p) {
    return p && p.hand ? p.hand.filter(function (c) { return !c.sticky && !c.passive && c.playable !== false; }) : [];
  }
  function sanitizeEvent(event) {
    if (!event || typeof event !== 'object') return null;
    var out = { type: String(event.type || '') };
    ['pid', 'round', 'turnCount', 'logN', 'raw', 'die', 'fromTile', 'toTile', 'turnLogN', 'eligibleCount', 'handCount', 'seq'].forEach(function (key) {
      if (event[key] != null && isFinite(Number(event[key]))) out[key] = Number(event[key]);
    });
    ['cardId', 'prompt', 'chosen', 'promptOp'].forEach(function (key) {
      if (event[key] != null) out[key] = String(event[key]);
    });
    // Fail closed for legacy answer events that predate the explicit flag.
    out.privateOptions = !!event.privateOptions || (event.type === 'ANSWER' && event.privateOptions == null);
    if (out.privateOptions) {
      out.chosen = 'Private card choice (details omitted)';
      out.available = [];
    } else if (Array.isArray(event.available)) {
      out.available = event.available.map(function (label) { return String(label); });
    }
    if (Array.isArray(event.cites)) {
      out.cites = event.cites.map(Number).filter(function (n) { return isFinite(n); });
    }
    if (event.manual != null) out.manual = !!event.manual;
    if (RECOGNITION_CATEGORIES[event.recognitionCategory]) out.recognitionCategory = String(event.recognitionCategory);
    if (Array.isArray(event.recognitionTags)) {
      out.recognitionTags = event.recognitionTags.filter(safeRecognitionTag).slice(0, 24);
    }
    if (out.privateOptions) {
      // Fail closed even if a caller supplied legacy or malformed fields.
      out.prompt = 'Private card decision';
      out.cardId = null;
      out.promptOp = null;
      out.chosen = 'Private card choice (details omitted)';
      out.available = [];
      out.cites = [];
      out.logN = null;
      out.recognitionTags = [];
    }
    return out;
  }

  // Capture only what the recorder needs. In particular, do not copy the undo
  // stack, deck, discard, or card text into the review event stream.
  function capture(state) {
    if (!state) return null;
    return {
      version: state.version,
      cfg: {
        exactFinish: state.cfg ? state.cfg.exactFinish !== false : true,
        sequenceWin: state.cfg ? state.cfg.sequenceWin !== false : true,
        manualDice: !!(state.cfg && state.cfg.manualDice),
        practiceBot: !!(state.cfg && state.cfg.practiceBot),
        tutorMode: !!(state.cfg && state.cfg.tutorMode),
        online: !!(state.cfg && state.cfg.online)
      },
      phase: state.phase, gameover: !!state.gameover, winner: state.winner == null ? null : state.winner,
      endReason: state.endReason || '', roomClosed: !!state.roomClosed,
      round: number(state.round, 1), turnCount: number(state.turnCount, 0), turnIndex: state.turnIndex,
      canEndTurn: !!state.canEndTurn, rolledThisTurn: !!state.rolledThisTurn, nextLogN: number(state.nextLogN, 0),
      reveal: state.reveal ? { pid: Number(state.reveal.pid) } : null,
      banners: (state.banners || []).map(function (b) {
        return { id: b.id, kind: String(b.kind || ''), pendingPids: (b.pendingPids || []).map(Number) };
      }),
      lastElimination: state.lastElimination ? { pid: Number(state.lastElimination.pid) } : null,
      lastDieRaw: state.lastDieRaw == null ? null : state.lastDieRaw,
      lastDie: state.lastDie == null ? null : state.lastDie,
      historyLength: state.history ? state.history.length : 0,
      players: (state.players || []).map(function (p) {
        return {
          i: p.i, name: p.name, tile: p.tile, alive: p.alive, seq: number(p.seq, 0),
          hand: (p.hand || []).map(function (c) {
            return { uid: c.uid, id: c.id, sticky: !!c.sticky, passive: !!c.passive, playable: c.playable !== false };
          })
        };
      }),
      log: clone(state.log || []),
      milestones: clone(state.milestones || []),
      prompt: state.prompt ? (function () {
        var privateOptions = isPrivatePrompt(state.prompt);
        return {
          forPid: state.prompt.forPid, title: privateOptions ? 'Private card decision' : (state.prompt.title || ''),
          cardId: privateOptions ? null : (state.prompt.cardId || null),
          kind: state.prompt.kind || 'options', op: privateOptions ? null : (state.prompt.data && state.prompt.data.op ? String(state.prompt.data.op) : null),
          privateOptions: privateOptions,
          options: privateOptions ? [] : (state.prompt.options || []).map(function (o) {
            return { label: o.label || String(o.value), value: o.value, disabled: !!o.disabled };
          })
        };
      })() : null
    };
  }

  function sanitizeMilestone(m) {
    if (!m || typeof m !== 'object') return null;
    var out = {
      type: String(m.type || ''), n: number(m.n, 0), pid: m.pid == null ? null : Number(m.pid),
      round: number(m.round, 0), turnCount: number(m.turnCount, 0)
    };
    ['from', 'to', 'tile', 'step', 'raw', 'die', 'fromTile', 'toTile', 'target'].forEach(function (key) {
      if (m[key] != null) out[key] = m[key];
    });
    // Card IDs on internal milestones are not needed for review and can
    // identify a hidden/cursed card. Public play events keep their own ID.
    if (m.reason) out.reason = String(m.reason);
    return out;
  }
  function milestoneKey(m) {
    return [m.n, m.type, m.pid, m.from, m.to, m.step, m.cardId].join('|');
  }
  function addMilestones(session, list) {
    var seen = {};
    session.milestones.forEach(function (m) { seen[milestoneKey(m)] = true; });
    list.forEach(function (m) {
      var clean = sanitizeMilestone(m);
      if (!clean) return;
      var key = milestoneKey(clean);
      if (!seen[key]) { session.milestones.push(clean); seen[key] = true; }
    });
  }
  function createSession(state, id) {
    var snap = capture(state);
    return {
      gameId: id || makeId(), configKey: configKey(state), events: [],
      milestones: (snap ? snap.milestones : []).map(sanitizeMilestone).filter(function (m) { return !!m; }),
      checkpoints: [], archived: false, createdAt: Date.now()
    };
  }
  function newMilestones(before, after) {
    var since = number(before.nextLogN, 0);
    return (after.milestones || []).filter(function (m) { return number(m.n, 0) > since; });
  }
  function newLogs(before, after) {
    var since = number(before.nextLogN, 0);
    return (after.log || []).filter(function (l) { return number(l.n, 0) > since; });
  }
  function lastLogN(logs, fallback) { return logs.length ? logs[logs.length - 1].n : (fallback || 0); }
  function actionPid(before, action) {
    if (action.seat != null) return Number(action.seat);
    if (action.pid != null) return Number(action.pid);
    if (action.type === 'ANSWER' && before.prompt) return Number(before.prompt.forPid);
    if (action.type === 'ACK' && before.reveal) return Number(before.reveal.pid);
    if ((action.type === 'ACK_BANNER' || action.type === 'ACK_ELIM') && before.banners && before.banners.length && before.banners[0].pendingPids.length) {
      return Number(before.banners[0].pendingPids[0]);
    }
    return before.turnIndex;
  }

  function recordAction(session, before, after, action, recognition) {
    if (!session || !before || !after || !action) return null;
    action = action || {};
    if (action.type === 'UNDO') {
      // Engine versions identify the state being undone even after the 40-entry
      // undo stack reaches its cap. History length alone is ambiguous then.
      var checkpoint = -1;
      for (var i = session.checkpoints.length - 1; i >= 0; i--) {
        if (session.checkpoints[i].afterVersion === before.version) { checkpoint = i; break; }
      }
      if (checkpoint >= 0) {
        var point = session.checkpoints[checkpoint];
        session.events = session.events.slice(0, point.eventsLength);
        session.milestones = session.milestones.slice(0, point.milestonesLength);
        session.checkpoints = session.checkpoints.slice(0, checkpoint + 1);
      } else if (number(after.version, 0) !== number(before.version, 0)) {
        // A valid undo without a matching checkpoint (for example, after a
        // resume) cannot safely reconstruct prior events. Rebuild from the
        // restored engine state rather than retaining stale review data.
        session.events = [];
        session.milestones = (after.milestones || []).map(sanitizeMilestone).filter(function (m) { return !!m; });
        session.checkpoints = [];
      }
      session.archived = false;
      return { undo: true };
    }

    session.checkpoints.push({
      beforeVersion: number(before.version, 0), afterVersion: number(after.version, 0),
      historyLength: number(before.historyLength, 0),
      eventsLength: session.events.length,
      milestonesLength: session.milestones.length
    });
    if (session.checkpoints.length > 40) session.checkpoints.shift();

    var freshMilestones = newMilestones(before, after);
    addMilestones(session, freshMilestones);
    var logs = newLogs(before, after);
    var pid = actionPid(before, action), event = null;

    if (action.type === 'ROLL') {
      var roll = freshMilestones.filter(function (m) { return m.type === 'roll' && m.pid === pid; }).pop();
      if (roll) {
        var afterPlayer = player(after, pid);
        event = {
          type: 'ROLL', pid: pid, round: roll.round, turnCount: roll.turnCount,
          raw: roll.raw, die: roll.die, fromTile: roll.fromTile,
          manual: !!(before.cfg && before.cfg.manualDice) || (action.value != null && action.value !== ''),
          seq: player(before, pid) ? player(before, pid).seq : 0,
          toTile: afterPlayer ? afterPlayer.tile : roll.fromTile,
          logN: roll.n, turnLogN: roll.turnLogN || null
        };
      }
    } else if (action.type === 'PLAY_CARD') {
      var card = handCard(before, pid, action.uid);
      var cardId = card ? card.id : action.cardId;
      var playLog = logs.filter(function (l) {
        return l.cardId === cardId && / plays /.test(l.text || '');
      }).pop();
      var afterPlayer2 = player(after, pid);
      var stillHeld = afterPlayer2 && afterPlayer2.hand && afterPlayer2.hand.some(function (c) { return c.uid === action.uid; });
      if (card && (!stillHeld || playLog)) {
        event = {
          type: 'PLAY_CARD', pid: pid, round: before.round, turnCount: before.turnCount,
          cardId: cardId, logN: playLog ? playLog.n : lastLogN(logs, before.nextLogN)
        };
      }
    } else if (action.type === 'END_TURN') {
      if (before.canEndTurn && (after.turnCount > before.turnCount || after.turnIndex !== before.turnIndex || after.gameover ||
          (before.rolledThisTurn && after.turnCount === before.turnCount && after.rolledThisTurn === false))) {
        var pname = playerName(before, pid);
        var evidence = (before.log || []).filter(function (l) {
          var text = l.text || '';
          return text.indexOf(pname + ' drew a ') === 0 && /kept in hand/.test(text) ||
            text.indexOf(pname + ' plays ') === 0;
        }).slice(-2).map(function (l) { return l.n; });
        event = {
          type: 'END_TURN', pid: pid, round: before.round, turnCount: before.turnCount,
          eligibleCount: eligibleCards(player(before, pid)).length,
          handCount: player(before, pid) && player(before, pid).hand ? player(before, pid).hand.length : 0,
          logN: lastLogN(logs, before.nextLogN), cites: evidence
        };
      }
    } else if (action.type === 'ACK' && before.reveal && !(before.banners && before.banners.length) && after.version !== before.version) {
      event = { type: 'ACK', pid: pid, round: before.round, turnCount: before.turnCount, cites: [] };
    } else if ((action.type === 'ACK_BANNER' || action.type === 'ACK_ELIM') && before.banners) {
      var ackBanner = before.banners.filter(function (b) {
        return (b.pendingPids || []).some(function (pendingPid) { return Number(pendingPid) === Number(pid); }) &&
          (action.type === 'ACK_BANNER' || b.kind === 'out');
      })[0];
      var ackAfterBanner = ackBanner ? (after.banners || []).filter(function (b) { return b.id === ackBanner.id; })[0] : null;
      var ackBannerCleared = !!ackBanner && (!ackAfterBanner || !(ackAfterBanner.pendingPids || []).some(function (pendingPid) { return Number(pendingPid) === Number(pid); }));
      var ackElimCleared = action.type === 'ACK_ELIM' && before.lastElimination && !after.lastElimination;
      if (ackBannerCleared || ackElimCleared) event = { type: action.type, pid: pid, round: before.round, turnCount: before.turnCount, cites: [] };
    } else if (action.type === 'ANSWER' && before.prompt && action.value != null) {
      if (!after.prompt || logs.length || freshMilestones.length || after.version !== before.version) {
        var options = before.prompt.options || [];
        var chosen = options.filter(function (o) { return String(o.value) === String(action.value); })[0];
        var privateOptions = !!(before.prompt.privateOptions || isPrivatePrompt(before.prompt));
        event = {
          type: 'ANSWER', pid: before.prompt.forPid, round: before.round, turnCount: before.turnCount,
          prompt: before.prompt.title, cardId: before.prompt.cardId,
          promptOp: privateOptions ? null : before.prompt.op,
          chosen: privateOptions ? 'Private card choice (details omitted)' : (chosen ? chosen.label : String(action.value)),
          available: privateOptions ? [] : options.filter(function (o) { return !o.disabled; }).map(function (o) { return o.label; }),
          privateOptions: privateOptions,
          logN: lastLogN(logs, before.nextLogN), cites: logs.map(function (l) { return l.n; })
        };
      }
    }
    var cleanEvent = null;
    if (event) {
      cleanEvent = sanitizeEvent(event);
      if (recognition && RECOGNITION_CATEGORIES[recognition.category]) {
        cleanEvent.recognitionCategory = String(recognition.category);
        cleanEvent.recognitionTags = (recognition.tags || []).filter(safeRecognitionTag).slice(0, 24);
      }
      if (cleanEvent.privateOptions) cleanEvent.recognitionTags = [];
      session.events.push(cleanEvent);
    }
    return cleanEvent || (freshMilestones.length ? { type: 'MILESTONES', count: freshMilestones.length } : null);
  }

  function countData(milestones, events, pid) {
    var out = { rolls: 0, snakes: 0, ladders: 0, nemoEntries: 0, nemoExits: 0, exactMisses: 0, cardPlays: 0, endTurnsWithPlayable: 0, answers: 0 };
    milestones.forEach(function (m) {
      if (pid != null && m.pid !== pid) return;
      if (m.type === 'roll') out.rolls++;
      else if (m.type === 'snake') out.snakes++;
      else if (m.type === 'ladder') out.ladders++;
      else if (m.type === 'nemo_in') out.nemoEntries++;
      else if (m.type === 'nemo_out') out.nemoExits++;
      else if (m.type === 'exact_miss') out.exactMisses++;
    });
    events.forEach(function (e) {
      if (pid != null && e.pid !== pid) return;
      if (e.type === 'PLAY_CARD') out.cardPlays++;
      else if (e.type === 'END_TURN' && e.eligibleCount > 0) out.endTurnsWithPlayable++;
      else if (e.type === 'ANSWER') out.answers++;
    });
    return out;
  }
  function citationNumbers(values, snap) {
    var known = {};
    (snap.log || []).forEach(function (l) { known[l.n] = true; });
    var seen = {}, out = [];
    (values || []).forEach(function (n) {
      n = Number(n);
      if (known[n] && !seen[n]) { seen[n] = true; out.push(n); }
    });
    return out;
  }
  function resultFor(state, snap) {
    var winner = state.winner == null ? null : Number(state.winner);
    var w = winner == null ? null : player(state, winner);
    var reason = String(state.endReason || '');
    var path = 'game over';
    if (state.roomClosed) path = 'closed room';
    else if (!w) path = /vc20/i.test(reason) ? 'no winner (VC20)' : 'no winner';
    else if (w.seq === 3 || /3 → 7 → 13/.test(reason)) path = '3 → 7 → 13';
    else if (/gc10/i.test(reason)) path = 'GC10 card win';
    else if (/vc34|vc35/i.test(reason)) path = 'VC34 + VC35 card win';
    else if (/last player standing/i.test(reason)) path = 'last player standing';
    else if (/tile 100|gc15|gc21/i.test(reason)) path = 'tile 100';
    else if (/eliminat|tile −9|landed on/i.test(reason)) path = 'elimination';
    return {
      winner: winner, winnerName: w ? w.name : null, reason: reason, path: path,
      headline: state.roomClosed ? 'ROOM CLOSED' : (w ? w.name + ' WINS' : 'NO ONE WINS')
    };
  }
  function buildSignals(state, snap, milestones, events) {
    var signals = [];
    var learner = 0;
    var mine = milestones.filter(function (m) { return m.pid === learner; });
    function add(key, kind, title, text, cites, lesson, count, habitType, tile, decisions) {
      var signal = {
        key: key, kind: kind, title: title, text: text,
        cites: citationNumbers(cites, snap), lesson: lesson || 'lesson6', count: count || 1
      };
      if (habitType) { signal.habitKey = key; signal.habitType = habitType; }
      if (tile != null) signal.tile = tile;
      if (decisions) signal.decisions = decisions;
      signals.push(signal);
      return signal;
    }
    var misses = mine.filter(function (m) { return m.type === 'exact_miss'; });
    if (misses.length) add('exact_finish', 'review', 'Exact-finish awareness',
      'Exact-finish review: ' + misses.length + ' exact-finish miss' + (misses.length === 1 ? '' : 'es') + ' in this game. Review the exact-finish rule and GC33; this is a review situation, not a certain mistake.',
      misses.map(function (m) { return m.n; }), 'lesson1', misses.length, 'exact_finish');

    var boardGroups = {};
    mine.filter(function (m) { return m.type === 'snake' || m.type === 'ladder'; }).forEach(function (m) {
      var key = m.type + ':' + String(m.from);
      if (!boardGroups[key]) boardGroups[key] = [];
      boardGroups[key].push(m);
    });
    Object.keys(boardGroups).forEach(function (key) {
      var group = boardGroups[key], parts = key.split(':'), type = parts[0], tile = parts[1];
      var isSnake = type === 'snake';
      add(type + ':' + tile, 'review', 'Board-risk review',
        'Board-risk review: the ' + type + ' at ' + tile + ' appeared ' + group.length + ' time' + (group.length === 1 ? '' : 's') + '. This is not labelled a dice mistake. ' +
          (isSnake ? 'Review snake defenses such as GC8 and GC21.' : 'Review board movement and the timing of any card effect.'),
        group.map(function (m) { return m.n; }), 'lesson1', group.length, type, Number(tile));
    });

    var nemoIn = mine.filter(function (m) { return m.type === 'nemo_in'; });
    var nemoOut = mine.filter(function (m) { return m.type === 'nemo_out'; });
    if (nemoIn.length) add('nemo_recovery', 'review', 'Point Nemo recovery',
      'Point Nemo recovery: ' + nemoIn.length + ' entr' + (nemoIn.length === 1 ? 'y' : 'ies') + ' in this game. Review the two-tile drag and the exact roll needed to escape onto tile 1.',
      nemoIn.concat(nemoOut).map(function (m) { return m.n; }), 'lesson4', nemoIn.length, 'nemo_recovery');

    var seq = mine.filter(function (m) { return m.type === 'seq'; });
    if (seq.length) {
      var maxStep = seq.reduce(function (n, m) { return Math.max(n, number(m.step, 0)); }, 0);
      var sequenceSignal = add('sequence_planning', 'review', 'Sequence planning',
        'Sequence planning: reached ' + maxStep + '/3 on the 3 → 7 → 13 sequence in this game. Review the final 13 and the separate-turn rule.',
        seq.map(function (m) { return m.n; }), 'lesson1', seq.length, 'sequence_planning');
      sequenceSignal.habitKey = 'sequence_planning:' + maxStep;
      sequenceSignal.step = maxStep;
    }

    var endings = events.filter(function (e) { return e.type === 'END_TURN' && e.pid === learner && e.eligibleCount > 0; });
    if (endings.length) add('card_decision', 'review', 'Card-decision review',
      'Card decisions: ended ' + endings.length + ' turn' + (endings.length === 1 ? '' : 's') + ' with a playable card in hand. Review whether playing or holding was better; this is a question, not a certain mistake.',
      endings.reduce(function (cites, e) { return cites.concat(e.cites || (e.logN != null ? [e.logN] : [])); }, []),
      'lesson5', endings.length, 'card_decision');

    var answers = events.filter(function (e) { return e.type === 'ANSWER' && e.pid === learner; });
    if (answers.length) {
      var decisions = answers.slice(-3).map(function (e) {
        return { prompt: e.prompt || 'Decision', chosen: e.chosen || '—', available: e.available || [] };
      });
      add('prompt_decision', 'review', 'Decision review',
        'Decision review: ' + answers.length + ' prompt choice' + (answers.length === 1 ? '' : 's') + '. Compare the chosen and available options; no alternative is guaranteed to win.',
        answers.reduce(function (cites, e) { return cites.concat(e.cites || (e.logN != null ? [e.logN] : [])); }, []),
        'lesson6', answers.length, 'prompt_decision', null, decisions);
    }

    var saves = mine.filter(function (m) { return m.type === 'gc13_save'; });
    if (saves.length) add('strength_gc13', 'strength', 'Strength to reinforce',
      'GC13 saved you from elimination ' + saves.length + ' time' + (saves.length === 1 ? '' : 's') + '. Reinforce the save timing.',
      saves.map(function (m) { return m.n; }), 'lesson6', saves.length);
    var defenses = mine.filter(function (m) { return m.type === 'snake_immune' || m.type === 'snake_second_chance' || m.type === 'snake_mirror'; });
    if (defenses.length) add('strength_defense', 'strength', 'Strength to reinforce',
      'You used a snake defense ' + defenses.length + ' time' + (defenses.length === 1 ? '' : 's') + '. Reinforce the card timing.',
      defenses.map(function (m) { return m.n; }), 'lesson5', defenses.length);
    if (nemoOut.length) add('strength_nemo', 'strength', 'Strength to reinforce',
      'You escaped Point Nemo onto tile 1 ' + nemoOut.length + ' time' + (nemoOut.length === 1 ? '' : 's') + '. Reinforce the exact-roll recovery.',
      nemoOut.map(function (m) { return m.n; }), 'lesson4', nemoOut.length);
    var wins = mine.filter(function (m) { return m.type === 'win'; });
    if (wins.length) add('strength_win', 'strength', 'Strength to reinforce',
      'You completed the winning path in this game. Review the cited path and carry the strength into the next practice game.',
      wins.map(function (m) { return m.n; }), 'lesson6', wins.length);
    // Retain every signal for cross-game aggregation. The UI applies its own
    // compact display cap without discarding habits from the archive.
    return signals;
  }

  function summarize(state, session) {
    if (!state || !state.gameover) return null;
    var snap = capture(state);
    var events = session && Array.isArray(session.events)
      ? session.events.map(sanitizeEvent).filter(function (e) { return !!e; }) : [];
    var combined = { milestones: [] };
    if (session && Array.isArray(session.milestones)) addMilestones(combined, session.milestones);
    addMilestones(combined, snap.milestones || []);
    var milestones = combined.milestones;
    var signals = buildSignals(state, snap, milestones, events);
    var next = signals.filter(function (s) { return s.habitKey; })[0] || signals[0];
    return {
      gameId: session && session.gameId ? session.gameId : makeId(), completedAt: Date.now(),
      configKey: configKey(state),
      config: { exactFinish: state.cfg.exactFinish !== false, sequenceWin: state.cfg.sequenceWin !== false },
      result: resultFor(state, snap), rounds: number(state.round, 1), turns: number(state.turnCount, 0),
      finalTiles: snap.players.map(function (p) {
        return { seat: p.i, name: p.name, tile: p.tile, alive: p.alive, seq: p.seq };
      }),
      counts: countData(milestones, events, null), learnerCounts: countData(milestones, events, 0),
      signals: signals, nextLesson: next ? next.lesson : 'lesson6'
    };
  }

  function habitText(habit, comparable) {
    var count = habit.count, games = comparable || habit.comparable || 5;
    if (habit.habitType === 'exact_finish') return 'Exact-finish awareness: exact-finish misses appeared in ' + count + ' of the last ' + games + ' comparable tutor games. Review the exact-finish rule and GC33.';
    if (habit.habitType === 'snake') return 'Board-risk review: the snake at ' + habit.tile + ' appeared in ' + count + ' of the last ' + games + ' comparable tutor games. This is not labelled a dice mistake; review GC8 and GC21.';
    if (habit.habitType === 'ladder') return 'Board-risk review: the ladder at ' + habit.tile + ' appeared in ' + count + ' of the last ' + games + ' comparable tutor games. This is not labelled a mistake; review board movement and card timing.';
    if (habit.habitType === 'nemo_recovery') return 'Point Nemo recovery: entries appeared in ' + count + ' of the last ' + games + ' comparable tutor games. Review the two-tile drag and exact roll needed to escape onto tile 1.';
    if (habit.habitType === 'sequence_planning') return 'Sequence planning: ' + (habit.step != null ? 'reaching ' + habit.step + '/3 on the 3 → 7 → 13 sequence' : 'sequence progress') + ' appeared in ' + count + ' of the last ' + games + ' comparable tutor games. Review the final 13.';
    if (habit.habitType === 'card_decision') return 'Card decisions: a playable card remained at end turn in ' + count + ' of the last ' + games + ' comparable tutor games. Review playing versus holding; this is not a certain mistake.';
    return 'Decision review: prompt choices appeared in ' + count + ' of the last ' + games + ' comparable tutor games. Compare the options; no alternative is guaranteed to win.';
  }
  function aggregate(summaries, current) {
    if (!current) return [];
    // The current summary replaces an older copy of the same game, making
    // resume/idempotent archiving unable to double-count a habit.
    var all = (summaries || []).filter(function (s) { return s && (!current.gameId || s.gameId !== current.gameId); });
    all.push(current);
    var comparable = all.filter(function (s) {
      return s && s.configKey === current.configKey && s.result && s.gameId && Array.isArray(s.signals);
    }).sort(function (a, b) { return number(a.completedAt, 0) - number(b.completedAt, 0); }).slice(-5);
    var habits = {};
    comparable.forEach(function (summary) {
      summary.signals.forEach(function (signal) {
        if (!signal || !signal.habitKey) return;
        var h = habits[signal.habitKey];
        if (!h) h = habits[signal.habitKey] = {
          key: signal.habitKey, habitType: signal.habitType, tile: signal.tile, step: signal.step,
          count: 0, total: 0, games: [], comparable: comparable.length
        };
        if (h.games.indexOf(summary.gameId) < 0) {
          h.games.push(summary.gameId); h.count++;
          h.total += number(signal.count, 1);
        }
      });
    });
    return Object.keys(habits).map(function (key) { return habits[key]; })
      .filter(function (h) { return h.count >= 2; })
      .map(function (h) { h.text = habitText(h, comparable.length); return h; });
  }

  return {
    ARCHIVE_KEY: ARCHIVE_KEY, SESSION_KEY: SESSION_KEY, MAX_ARCHIVE: MAX_ARCHIVE,
    makeId: makeId, eligible: eligible, configKey: configKey, capture: capture,
    sanitizeMilestone: sanitizeMilestone, sanitizeEvent: sanitizeEvent,
    createSession: createSession, recordAction: recordAction, summarize: summarize, aggregate: aggregate
  };
});
