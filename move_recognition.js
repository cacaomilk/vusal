/* VUSAL — local move recognition and heuristic strategy measurements.
 *
 * This module recognizes actions at the engine boundary; it does not infer
 * moves from pictures or expose another player's private information. Board
 * events and card outcomes are measurements, never automatic judgements.
 * It is intentionally local-only: online rooms use the existing public-view
 * coach and its separate privacy boundary.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'), require('./cards_data.js'));
  else root.VusalMoveRecognition = factory(root.VusalEngine, root.VUSAL_CARDS);
})(typeof self !== 'undefined' ? self : globalThis, function (E, CARDS) {
  'use strict';

  var CATEGORIES = {
    RANDOM_ROLL: 'random_roll', MANUAL_ROLL: 'manual_roll', CARD_PLAY: 'card_play',
    HOLD_TURN: 'hold_turn', PROMPT_CHOICE: 'prompt_choice', ACKNOWLEDGMENT: 'acknowledgment',
    UNDO: 'undo', ADMINISTRATIVE: 'administrative', OTHER: 'other'
  };
  var SEQ_TILES = [3, 7, 13];
  var DEFENSE_CARDS = { gc8: true, gc11: true, gc13: true, gc15: true, gc20: true, gc21: true, gc24: true, gc33: true, vc25: true, vc32: true };

  function number(value, fallback) {
    var n = Number(value);
    return isFinite(n) ? n : (fallback == null ? 0 : fallback);
  }
  function player(state, pid) { return state && state.players ? state.players[pid] : null; }
  function samePid(a, b) { return a != null && b != null && Number(a) === Number(b); }
  function sequenceTurn(p) { return p && p.seqTurn != null ? number(p.seqTurn, -1) : -1; }
  function playableCards(p) {
    return p && p.hand ? p.hand.filter(function (c) { return !c.sticky && !c.passive && c.playable !== false; }) : [];
  }
  function cardType(card) {
    if (!card) return 'unknown';
    var id = typeof card === 'string' ? card : card.id;
    return CARDS && CARDS[id] && CARDS[id].type ? CARDS[id].type : (card.type || 'unknown');
  }
  function isPrivatePrompt(prompt) {
    if (!prompt) return false;
    var data = prompt.data || {};
    return !!(prompt.privateOptions || prompt.kind === 'cards' || prompt.peek ||
      (data && (Array.isArray(data.cards) || data.card)));
  }
  function addTag(out, tag) { if (tag && out.tags.indexOf(tag) < 0) out.tags.push(tag); }
  function safeMilestone(m) {
    if (!m) return null;
    var out = { type: String(m.type || ''), n: number(m.n, 0), pid: m.pid == null ? null : Number(m.pid),
      round: number(m.round, 0), turnCount: number(m.turnCount, 0) };
    ['from', 'to', 'tile', 'step', 'raw', 'die', 'fromTile', 'toTile', 'target'].forEach(function (key) {
      if (m[key] != null && isFinite(Number(m[key]))) out[key] = Number(m[key]);
    });
    // Deliberately do not copy cardId, reason, logs, hands, or prompt data.
    return out;
  }

  /* A transient, whitelisted snapshot for action classification. The app does
   * not persist this object. In particular, private prompt options are never
   * copied, even transiently, and no deck/discard/undo data is included. */
  function capture(state) {
    if (!state) return null;
    var cfg = state.cfg || {};
    var privatePrompt = isPrivatePrompt(state.prompt);
    return {
      version: number(state.version, 0), phase: String(state.phase || ''), gameover: !!state.gameover,
      winner: state.winner == null ? null : Number(state.winner), endReason: String(state.endReason || ''),
      cfg: { manualDice: !!cfg.manualDice, exactFinish: cfg.exactFinish !== false, sequenceWin: cfg.sequenceWin !== false },
      round: number(state.round, 1), turnCount: number(state.turnCount, 0), turnIndex: number(state.turnIndex, 0),
      nextLogN: number(state.nextLogN, 0), rolledThisTurn: !!state.rolledThisTurn, canEndTurn: !!state.canEndTurn,
      lastDieRaw: state.lastDieRaw == null ? null : Number(state.lastDieRaw),
      lastDie: state.lastDie == null ? null : Number(state.lastDie),
      players: (state.players || []).map(function (p, i) {
        return { i: i, tile: number(p.tile, 0), alive: p.alive !== false, seq: number(p.seq, 0), seqTurn: sequenceTurn(p),
          hand: (p.hand || []).map(function (c) {
            return { uid: c.uid, id: String(c.id || ''), sticky: !!c.sticky, passive: !!c.passive, playable: c.playable !== false };
          }) };
      }),
      prompt: state.prompt ? {
        forPid: number(state.prompt.forPid, number(state.turnIndex, 0)), kind: String(state.prompt.kind || 'options'),
        privateOptions: privatePrompt, op: privatePrompt ? null : (state.prompt.data && state.prompt.data.op ? String(state.prompt.data.op) : null),
        options: privatePrompt ? [] : (state.prompt.options || []).map(function (o) {
          return { label: String(o.label || o.value || ''), value: o.value, disabled: !!o.disabled };
        })
      } : null,
      reveal: state.reveal ? { pid: Number(state.reveal.pid) } : null,
      banners: (state.banners || []).map(function (b) {
        return { id: b.id, kind: String(b.kind || ''), pendingPids: (b.pendingPids || []).map(Number) };
      }),
      queue: (state.queue || []).map(function (q) { return { t: String(q.t || ''), pid: q.pid == null ? null : Number(q.pid) }; }),
      lastElimination: state.lastElimination ? { pid: Number(state.lastElimination.pid) } : null,
      milestones: (state.milestones || []).map(safeMilestone).filter(function (m) { return !!m; })
    };
  }

  function actionPid(before, action) {
    if (action.seat != null) return Number(action.seat);
    if (action.pid != null) return Number(action.pid);
    if (action.type === 'ANSWER' && before.prompt) return Number(before.prompt.forPid);
    if (action.type === 'ACK' && before.reveal) return Number(before.reveal.pid);
    if ((action.type === 'ACK_BANNER' || action.type === 'ACK_ELIM') && before.banners && before.banners.length) {
      var pending = before.banners[0].pendingPids || [];
      if (pending.length) return Number(pending[0]);
    }
    return Number(before.turnIndex);
  }
  function freshMilestones(before, after) {
    if (!before || !after) return [];
    var since = number(before.nextLogN, 0);
    return (after.milestones || []).filter(function (m) { return number(m.n, 0) > since; });
  }
  function hasLogAfter(before, after) {
    var since = number(before.nextLogN, 0);
    return (after.log || []).some(function (l) { return number(l.n, 0) > since; });
  }
  function manualRoll(before, action) {
    return !!(before.cfg && before.cfg.manualDice) || (action.value != null && action.value !== '');
  }

  function rollTags(before, pid, raw, die, fromTile, milestones, out) {
    var p = player(before, pid);
    if (!p) return;
    var seq = number(p.seq, 0);
    if (fromTile <= 0) {
      addTag(out, 'nemo_recovery');
      var nemoNeed = 2 - fromTile;
      if (nemoNeed >= 1 && nemoNeed <= 6) {
        addTag(out, 'nemo_exact_opportunity');
        if (raw === nemoNeed) addTag(out, 'nemo_exact_chosen');
      }
    } else {
      if (before.cfg && before.cfg.exactFinish !== false && 100 - fromTile >= 1 && 100 - fromTile <= 6) {
        addTag(out, 'exact_finish_opportunity');
        if (raw === 100 - fromTile) addTag(out, 'exact_finish_chosen');
      }
      var wanted = before.cfg && before.cfg.sequenceWin === false ? null : SEQ_TILES[seq];
      if (wanted && wanted > fromTile && wanted - fromTile <= 6 && sequenceTurn(p) !== number(before.turnCount, 0)) {
        addTag(out, 'sequence_opportunity');
        if (raw === wanted - fromTile) addTag(out, 'sequence_chosen');
      }
      var landing = fromTile + die;
      if (landing >= 1 && landing <= 100) {
        // These are base-roll landing proxies, before card/status modifiers.
        if (E && E.SNAKES && E.SNAKES[landing] != null) addTag(out, 'snake_landing');
        if (E && E.LADDERS && E.LADDERS[landing] != null) addTag(out, 'ladder_landing');
      }
    }
    if (raw !== die) addTag(out, 'modified_roll');
    milestones.forEach(function (m) {
      if (!samePid(m.pid, pid)) return;
      if (m.type === 'snake') addTag(out, 'snake_outcome');
      else if (m.type === 'ladder') addTag(out, 'ladder_outcome');
      else if (m.type === 'nemo_in') addTag(out, 'nemo_entry');
      else if (m.type === 'nemo_out') addTag(out, 'nemo_exit');
      else if (m.type === 'exact_miss') addTag(out, 'exact_finish_miss');
      else if (m.type === 'seq') addTag(out, 'sequence_progress');
    });
  }

  function classifyAction(before, action, after) {
    if (!before || !action || !action.type || !after) return null;
    var type = String(action.type), pid = actionPid(before, action);
    var out = { actionType: type, pid: pid, category: CATEGORIES.OTHER, tags: [], metrics: {}, applied: false };
    var milestones = freshMilestones(before, after), p = player(before, pid);
    if (before.banners && before.banners.length && ['ROLL', 'PLAY_CARD', 'END_TURN', 'ANSWER', 'ACK'].indexOf(type) >= 0) return null;

    if (type === 'ROLL') {
      var roll = milestones.filter(function (m) { return m.type === 'roll' && samePid(m.pid, pid); }).pop();
      // A milestone is the normal evidence. The fallback covers a trimmed
      // long-game milestone without mistaking an ignored roll for a real one.
      var rolled = !!roll || (!before.rolledThisTurn && !!after.rolledThisTurn && after.lastDieRaw != null);
      if (!rolled || !p) return null;
      var raw = roll && roll.raw != null ? roll.raw : after.lastDieRaw;
      var die = roll && roll.die != null ? roll.die : after.lastDie;
      var fromTile = roll && roll.fromTile != null ? roll.fromTile : p.tile;
      var afterPlayer = player(after, pid);
      out.category = manualRoll(before, action) ? CATEGORIES.MANUAL_ROLL : CATEGORIES.RANDOM_ROLL;
      out.applied = true;
      out.metrics = { raw: raw == null ? null : Number(raw), die: die == null ? null : Number(die),
        fromTile: Number(fromTile), toTile: afterPlayer ? Number(afterPlayer.tile) : null, manual: out.category === CATEGORIES.MANUAL_ROLL };
      rollTags(before, pid, Number(raw), Number(die), Number(fromTile), milestones, out);
    } else if (type === 'PLAY_CARD') {
      var card = p && p.hand ? p.hand.find(function (c) { return c.uid === action.uid; }) : null;
      if (!card) return null;
      var cardId = card.id || action.cardId;
      var afterPlayer2 = player(after, pid);
      var stillHeld = afterPlayer2 && afterPlayer2.hand && afterPlayer2.hand.some(function (c) { return c.uid === action.uid; });
      var playLog = (after.log || []).filter(function (l) {
        return number(l.n, 0) > number(before.nextLogN, 0) && l.cardId === cardId && / plays /.test(l.text || '');
      }).pop();
      if (stillHeld && !playLog) return null;
      var typeOfCard = cardType(card);
      out.category = CATEGORIES.CARD_PLAY; out.applied = true;
      out.metrics = { cardId: cardId || null, cardType: typeOfCard };
      if (typeOfCard === 'Good') addTag(out, 'good_card');
      else if (typeOfCard === 'Bad') addTag(out, 'bad_card');
      else if (typeOfCard === 'Vertigo') addTag(out, 'vertigo_card');
      if (String(cardId || '').toLowerCase() === 'gc10' || /^(vc34|vc35)$/i.test(String(cardId || ''))) addTag(out, 'instant_win_card');
      if (DEFENSE_CARDS[String(cardId || '').toLowerCase()]) addTag(out, 'defense_card');
      var observed = milestones.filter(function (m) { return m.type && m.type !== 'roll'; });
      out.metrics.observedMilestones = observed.map(function (m) { return m.type; });
      if (!observed.length) addTag(out, 'no_tracked_milestone');
      observed.forEach(function (m) {
        if (/gc13_save|snake_immune|snake_second_chance|snake_mirror|vc25_block|gc11_block|vc32_negate/.test(m.type)) addTag(out, 'defense_or_block');
        if (/snake|ladder|nemo_in|nemo_out|warp|swap|seq|gc33|exact_miss|curse_hit|direction|reflect|clear/.test(m.type)) addTag(out, 'board_effect');
        if (m.type === 'elim') addTag(out, 'elimination_effect');
      });
      if (after.gameover && samePid(after.winner, pid) && /gc10|vc34|vc35/i.test(after.endReason || '')) addTag(out, 'instant_win');
    } else if (type === 'END_TURN') {
      var eligible = playableCards(p).length;
      var turned = after.turnCount > before.turnCount || after.turnIndex !== before.turnIndex || (!before.gameover && after.gameover);
      var extraRoll = !!before.rolledThisTurn && after.turnCount === before.turnCount && after.rolledThisTurn === false;
      if (!before.canEndTurn || (!turned && !extraRoll)) return null;
      out.category = CATEGORIES.HOLD_TURN; out.applied = true;
      out.metrics = { eligibleCount: eligible, handCount: p && p.hand ? p.hand.length : 0, extraRoll: extraRoll };
      if (eligible > 0) addTag(out, 'held_playable_card');
      if (extraRoll) addTag(out, 'extra_roll');
    } else if (type === 'ANSWER') {
      if (!before.prompt || action.value == null) return null;
      var prompt = before.prompt, privateOptions = isPrivatePrompt(prompt);
      var answered = after.version !== before.version || !after.prompt || milestones.length > 0 || hasLogAfter(before, after);
      if (!answered) return null;
      var op = prompt.op || (prompt.data && prompt.data.op);
      out.category = CATEGORIES.PROMPT_CHOICE; out.applied = true;
      out.privateOptions = privateOptions;
      out.metrics = { promptOp: !privateOptions && op ? String(op) : null };
      addTag(out, privateOptions ? 'private_choice' : 'public_choice');
      // Never put a private choice, option list, prompt title, or card ID in
      // the recognition payload. Public prompt operations remain measurable.
      if (!privateOptions && op) addTag(out, 'prompt_' + String(op).replace(/[^a-z0-9_]/gi, '_'));
    } else if (type === 'ACK') {
      if (!before.reveal || !samePid(before.reveal.pid, pid) || after.version === before.version) return null;
      out.category = CATEGORIES.ACKNOWLEDGMENT; out.applied = true; addTag(out, 'resolution');
    } else if (type === 'ACK_BANNER' || type === 'ACK_ELIM') {
      var banner = (before.banners || []).filter(function (b) {
        return (b.pendingPids || []).some(function (pendingPid) { return samePid(pendingPid, pid); }) &&
          (type === 'ACK_BANNER' || b.kind === 'out');
      })[0];
      var eliminationCleared = type === 'ACK_ELIM' && before.lastElimination && !after.lastElimination;
      var bannerCleared = false;
      if (banner) {
        var afterBanner = (after.banners || []).filter(function (b) { return b.id === banner.id; })[0];
        bannerCleared = !afterBanner || !(afterBanner.pendingPids || []).some(function (pendingPid) { return samePid(pendingPid, pid); });
      }
      if (!banner && !eliminationCleared) return null;
      if (banner && !bannerCleared && !eliminationCleared) return null;
      out.category = CATEGORIES.ACKNOWLEDGMENT; out.applied = true; addTag(out, 'resolution');
    } else if (type === 'UNDO') {
      out.category = CATEGORIES.UNDO; out.applied = after.version !== before.version;
    } else if (/^DM_/.test(type) || /^(START|SET_CONFIG|SET_NAME|RESET|LEAVE)$/.test(type)) {
      out.category = CATEGORIES.ADMINISTRATIVE; out.applied = true;
    }
    return out;
  }

  function strategyForMove(state, seat, move) {
    if (!state || !move || !move.action) return { keys: [], lesson: 'lesson6', text: 'Review the available action.' };
    var action = move.action, p = player(state, seat), keys = [], notes = [], lesson = 'lesson6';
    if (action.type === 'ROLL') {
      lesson = 'lesson3';
      if (!state.cfg || !state.cfg.manualDice || action.value == null) {
        keys.push('random_roll');
        notes.push('Rolling is a player action, but the die result is random. Review the resulting board position; do not score the roll itself as a mistake.');
      } else {
        var tile = number(p && p.tile, 0), value = Number(action.value), seq = number(p && p.seq, 0);
        if (tile <= 0) {
          keys.push('nemo_recovery'); lesson = 'lesson4';
          var nemoNeed = 2 - tile;
          if (value === nemoNeed) { keys.push('nemo_exact'); notes.push('This is the exact roll to escape Point Nemo onto tile 1 after the turn-start drag.'); }
          else notes.push('Point Nemo drags you back two tiles before movement; calculate the roll needed to reach tile 1.');
        } else {
          if (state.cfg.exactFinish !== false && 100 - tile >= 1 && 100 - tile <= 6) {
            keys.push('exact_finish_opportunity'); lesson = 'lesson1';
            if (value === 100 - tile) { keys.push('exact_finish'); notes.push('This is the exact roll needed for tile 100 under the current rule.'); }
            if ((p.hand || []).some(function (c) { return String(c.id).toLowerCase() === 'gc33'; })) {
              keys.push('gc33_possible'); notes.push('GC33 may remove the exact-roll requirement; this preview does not assume that it will be used.');
            }
          }
          var wanted = state.cfg.sequenceWin === false ? null : SEQ_TILES[seq];
          if (wanted && wanted > tile && wanted - tile <= 6 && sequenceTurn(p) !== number(state.turnCount, 0)) {
            keys.push('sequence_opportunity'); lesson = 'lesson1';
            if (value === wanted - tile) { keys.push('sequence_planning'); notes.push('This is the exact roll for the next separate-turn sequence step.'); }
          }
          var landing = tile + value;
          if (landing >= 1 && landing <= 100) {
            if (E && E.SNAKES && E.SNAKES[landing] != null) { keys.push('snake_risk'); lesson = 'lesson3'; notes.push('The base roll lands on a snake; compare a different roll or a defense card, without assuming the outcome.'); }
            if (E && E.LADDERS && E.LADDERS[landing] != null) { keys.push('ladder_opportunity'); lesson = 'lesson3'; notes.push('The base roll reaches a ladder; card and status modifiers can still change the result.'); }
          }
        }
        if (!keys.length) { keys.push('board_movement'); notes.push('Review the landing tile, snake/ladder risk, and any card modifiers.'); }
      }
    } else if (action.type === 'PLAY_CARD') {
      var id = String(move.cardId || '').toLowerCase(), type = move.cardType || cardType({ id: id });
      if (!id && p && p.hand) {
        var chosen = p.hand.find(function (c) { return c.uid === action.uid; });
        id = chosen ? String(chosen.id).toLowerCase() : ''; type = chosen ? cardType(chosen) : type;
      }
      lesson = 'lesson5';
      if (id === 'gc10') { keys.push('instant_win'); notes.push('GC10 can win immediately unless a block or another rule changes the result.'); }
      else if (id === 'vc34' || id === 'vc35') { keys.push('instant_win'); notes.push('Holding both VC34 and VC35 can create a card win; review the exact current hand before playing.'); }
      else if (DEFENSE_CARDS[id]) { keys.push('defense_timing'); notes.push('Review the defensive timing; the card does not guarantee a particular later event.'); }
      else if (type === 'Good') { keys.push('card_timing'); notes.push('Compare playing this Good card with holding it for a later decision.'); }
      else if (type === 'Bad') { keys.push('bad_card_resolution'); notes.push('Resolving a Bad card may have a cost; review the text before choosing.'); }
      else if (type === 'Vertigo') { keys.push('vertigo_decision'); notes.push('Vertigo effects are situation-dependent; compare the exact text and board position.'); }
      else { keys.push('card_timing'); notes.push('Review the card text and current board position before choosing.'); }
      notes.push('The resulting card/board outcome is an observation, not proof that the play was a mistake.');
    } else if (action.type === 'END_TURN') {
      lesson = 'lesson5';
      if (playableCards(p).length) { keys.push('holding_cards'); notes.push('You may hold a playable card; compare its effect with ending the turn. Holding is a decision to review, not an automatic mistake.'); }
      else { keys.push('no_playable_card'); notes.push('No playable card is available; ending the turn is the legal choice.'); }
    } else if (action.type === 'ANSWER') {
      keys.push('prompt_decision'); lesson = 'lesson6';
      if (move.privateOptions || isPrivatePrompt(state.prompt)) { keys.push('private_decision'); notes.push('Make the private choice yourself; its options and choice are not exposed to the tutor.'); }
      else { keys.push('public_choice'); notes.push('Compare the available public options and their consequences; no alternative is guaranteed to win.'); }
    } else {
      keys.push('resolution'); notes.push('This is a resolution action, not a strategic move.');
    }
    return { keys: keys.filter(function (k, i, a) { return a.indexOf(k) === i; }), lesson: lesson, text: notes.join(' ') || 'Compare the legal consequences.' };
  }

  function legalMoves(state, seat) {
    seat = Number(seat);
    if (!state || state.gameover || state.phase !== 'turn' || !player(state, seat)) return [];
    var p = player(state, seat), moves = [];
    function add(action, category, label, extra) {
      var move = Object.assign({ action: action, category: category, label: label, strategic: category !== CATEGORIES.ACKNOWLEDGMENT }, extra || {});
      move.strategy = strategyForMove(state, seat, move);
      moves.push(move);
    }
    if (state.prompt) {
      if (!samePid(state.prompt.forPid, seat)) return [];
      if (isPrivatePrompt(state.prompt)) {
        add({ type: 'ANSWER', seat: seat }, CATEGORIES.PROMPT_CHOICE, 'PRIVATE DECISION', { privateOptions: true, executable: false });
      } else {
        (state.prompt.options || []).filter(function (o) { return !o.disabled; }).forEach(function (o) {
          add({ type: 'ANSWER', value: o.value, seat: seat }, CATEGORIES.PROMPT_CHOICE, 'CHOOSE ' + String(o.label || o.value), { promptOp: state.prompt.data && state.prompt.data.op });
        });
      }
      return moves;
    }
    if (state.reveal) {
      if (samePid(state.reveal.pid, seat)) add({ type: 'ACK', seat: seat }, CATEGORIES.ACKNOWLEDGMENT, 'CONTINUE');
      return moves;
    }
    if (state.banners && state.banners.length) {
      var banner = state.banners[0];
      if ((banner.pendingPids || []).some(function (pid) { return samePid(pid, seat); })) add({ type: 'ACK_BANNER', seat: seat }, CATEGORIES.ACKNOWLEDGMENT, 'CONTINUE');
      return moves;
    }
    if (state.lastElimination) {
      add({ type: 'ACK_ELIM', seat: seat }, CATEGORIES.ACKNOWLEDGMENT, 'CONTINUE');
      return moves;
    }
    if (!p.alive) {
      if (state.canEndTurn && Number(state.turnIndex) === seat && !(state.queue && state.queue.length)) {
        add({ type: 'END_TURN', seat: seat }, CATEGORIES.HOLD_TURN, 'END TURN');
      }
      return moves;
    }
    if ((state.queue && state.queue.length) || Number(state.turnIndex) !== seat) return [];
    if (!state.rolledThisTurn) {
      var status = p.status || {};
      if (status.skipTurns > 0 || (status.skipUntilRound && state.round <= status.skipUntilRound)) return [];
      if (state.cfg && state.cfg.manualDice) {
        [1, 2, 3, 4, 5, 6].forEach(function (value) {
          add({ type: 'ROLL', value: value, seat: seat }, CATEGORIES.MANUAL_ROLL, 'ROLL ' + value, { rollValue: value });
        });
      } else add({ type: 'ROLL', seat: seat }, CATEGORIES.RANDOM_ROLL, 'ROLL d6');
      return moves;
    }
    if (state.canEndTurn) {
      playableCards(p).forEach(function (card) {
        add({ type: 'PLAY_CARD', uid: card.uid, seat: seat }, CATEGORIES.CARD_PLAY, 'PLAY ' + String(card.id).toUpperCase(),
          { cardId: card.id, cardType: cardType(card) });
      });
      add({ type: 'END_TURN', seat: seat }, CATEGORIES.HOLD_TURN, 'END TURN', { eligibleCount: playableCards(p).length });
    }
    return moves;
  }

  function milestoneKey(m) { return [m.n, m.type, m.pid, m.from, m.to, m.tile, m.step].join('|'); }
  function combinedMilestones(state, session) {
    var seen = {}, out = [];
    ((session && session.milestones) || []).concat((state && state.milestones) || []).forEach(function (m) {
      if (!m) return;
      var key = milestoneKey(m);
      if (!seen[key]) { seen[key] = true; out.push(m); }
    });
    return out;
  }
  function cites(values, state) {
    var known = {}, out = [], seen = {};
    (state.log || []).forEach(function (l) { known[Number(l.n)] = true; });
    (values || []).forEach(function (n) {
      n = Number(n);
      if (known[n] && !seen[n]) { seen[n] = true; out.push(n); }
    });
    return out;
  }
  function resultPath(state) {
    if (!state || state.winner == null) return /vc20/i.test(state.endReason || '') ? 'no winner (VC20)' : 'no winner';
    var w = player(state, state.winner), reason = state.endReason || '';
    if (!w) return 'unknown';
    if (w.seq === 3 || /3 → 7 → 13/.test(reason)) return '3 → 7 → 13';
    if (/gc10/i.test(reason)) return 'GC10 card win';
    if (/vc34|vc35/i.test(reason)) return 'VC34 + VC35 card win';
    if (/last player standing/i.test(reason)) return 'last player standing';
    if (/tile 100|gc15|gc21/i.test(reason)) return 'tile 100';
    if (/eliminat|tile −9|landed on/i.test(reason)) return 'elimination';
    return 'other win';
  }
  function signal(key, kind, title, text, count, lesson, citationValues, state) {
    return { key: key, kind: kind, title: title, text: text, count: count || 1, lesson: lesson || 'lesson6', cites: cites(citationValues || [], state) };
  }
  function eventCategory(e, state) {
    if (e.recognitionCategory) return String(e.recognitionCategory);
    if (e.type === 'ROLL') return (e.manual != null ? !!e.manual : !!(state.cfg && state.cfg.manualDice)) ? CATEGORIES.MANUAL_ROLL : CATEGORIES.RANDOM_ROLL;
    if (e.type === 'PLAY_CARD') return CATEGORIES.CARD_PLAY;
    if (e.type === 'END_TURN') return CATEGORIES.HOLD_TURN;
    if (e.type === 'ANSWER') return CATEGORIES.PROMPT_CHOICE;
    if (e.type === 'ACK' || e.type === 'ACK_BANNER' || e.type === 'ACK_ELIM') return CATEGORIES.ACKNOWLEDGMENT;
    return CATEGORIES.OTHER;
  }

  function summarize(state, session, seat) {
    seat = Number(seat == null ? 0 : seat);
    if (!state) return null;
    var cfg = state.cfg || {};
    var events = ((session && session.events) || []).filter(function (e) { return e && samePid(e.pid, seat); });
    var categories = { random_roll: 0, manual_roll: 0, card_play: 0, hold_turn: 0, prompt_choice: 0, acknowledgment: 0, other: 0 };
    var decisions = { manualRolls: 0, randomRolls: 0, cardPlays: 0, endTurns: 0, endWithPlayable: 0,
      publicChoices: 0, privateChoices: 0, acknowledgments: 0, handBuckets: { '0': 0, '1': 0, '2': 0, '3': 0, '4': 0, '5+': 0 } };
    var opportunities = { exactFinish: 0, exactFinishChosen: 0, sequence: 0, sequenceChosen: 0,
      nemoRolls: 0, nemoExact: 0, nemoExactChosen: 0, snakeLandings: 0, ladderLandings: 0 };
    var cardTypes = { Good: 0, Bad: 0, Vertigo: 0, unknown: 0 };
    var cardOutcomes = { good: 0, bad: 0, vertigo: 0, boardEffect: 0, defenseOrBlock: 0, eliminationEffect: 0, instantWin: 0, noTrackedMilestone: 0 };
    var citationValues = [];
    events.forEach(function (e) {
      var category = eventCategory(e, state), tags = Array.isArray(e.recognitionTags) ? e.recognitionTags : [];
      if (categories[category] != null) categories[category]++;
      if (e.type === 'ROLL') {
        var manual = e.recognitionCategory ? category === CATEGORIES.MANUAL_ROLL :
          (e.manual != null ? !!e.manual : !!cfg.manualDice);
        if (manual) decisions.manualRolls++;
        else decisions.randomRolls++;
        var from = e.fromTile == null ? null : number(e.fromTile, 0), raw = e.raw == null ? null : number(e.raw, 0), die = e.die == null ? raw : number(e.die, raw);
        var recognizedRoll = !!e.recognitionCategory;
        if (recognizedRoll) {
          if (tags.indexOf('nemo_recovery') >= 0) opportunities.nemoRolls++;
          if (tags.indexOf('nemo_exact_opportunity') >= 0) opportunities.nemoExact++;
          if (tags.indexOf('nemo_exact_chosen') >= 0) opportunities.nemoExactChosen++;
          if (tags.indexOf('exact_finish_opportunity') >= 0) opportunities.exactFinish++;
          if (tags.indexOf('exact_finish_chosen') >= 0) opportunities.exactFinishChosen++;
          if (tags.indexOf('sequence_opportunity') >= 0) opportunities.sequence++;
          if (tags.indexOf('sequence_chosen') >= 0) opportunities.sequenceChosen++;
          if (tags.indexOf('snake_landing') >= 0) opportunities.snakeLandings++;
          if (tags.indexOf('ladder_landing') >= 0) opportunities.ladderLandings++;
        } else {
          if (from != null && from <= 0) {
            opportunities.nemoRolls++;
            var nemoNeed = 2 - from;
            if (nemoNeed >= 1 && nemoNeed <= 6) {
              opportunities.nemoExact++;
              if (raw === nemoNeed) opportunities.nemoExactChosen++;
            }
          }
          if (from != null && cfg.exactFinish !== false && from > 0 && 100 - from >= 1 && 100 - from <= 6) {
            opportunities.exactFinish++;
            if (raw === 100 - from) opportunities.exactFinishChosen++;
          }
          var seq = e.seq == null ? null : number(e.seq, 0), wanted = seq == null || cfg.sequenceWin === false ? null : SEQ_TILES[seq];
          if (from != null && wanted && wanted > from && wanted - from <= 6) {
            opportunities.sequence++;
            if (raw === wanted - from) opportunities.sequenceChosen++;
          }
          if (from != null && from > 0 && die != null) {
            var landing = from + die;
            if (landing >= 1 && landing <= 100) {
              if (E && E.SNAKES && E.SNAKES[landing] != null) opportunities.snakeLandings++;
              if (E && E.LADDERS && E.LADDERS[landing] != null) opportunities.ladderLandings++;
            }
          }
        }
        if (e.logN != null) citationValues.push(e.logN);
      } else if (e.type === 'PLAY_CARD') {
        decisions.cardPlays++;
        var type = cardType({ id: e.cardId }); cardTypes[type] = (cardTypes[type] || 0) + 1;
        if (type === 'Good' || tags.indexOf('good_card') >= 0) cardOutcomes.good++;
        if (type === 'Bad' || tags.indexOf('bad_card') >= 0) cardOutcomes.bad++;
        if (type === 'Vertigo' || tags.indexOf('vertigo_card') >= 0) cardOutcomes.vertigo++;
        if (tags.indexOf('board_effect') >= 0) cardOutcomes.boardEffect++;
        if (tags.indexOf('defense_or_block') >= 0) cardOutcomes.defenseOrBlock++;
        if (tags.indexOf('elimination_effect') >= 0) cardOutcomes.eliminationEffect++;
        if (tags.indexOf('instant_win') >= 0) cardOutcomes.instantWin++;
        if (tags.indexOf('no_tracked_milestone') >= 0) cardOutcomes.noTrackedMilestone++;
        if (e.logN != null) citationValues.push(e.logN);
      } else if (e.type === 'END_TURN') {
        decisions.endTurns++;
        if (number(e.eligibleCount, 0) > 0) decisions.endWithPlayable++;
        if (e.handCount != null) {
          var hand = number(e.handCount, 0), bucket = hand >= 5 ? '5+' : String(hand);
          if (decisions.handBuckets[bucket] != null) decisions.handBuckets[bucket]++;
        }
        if (e.logN != null) citationValues.push(e.logN); (e.cites || []).forEach(function (n) { citationValues.push(n); });
      } else if (e.type === 'ANSWER') {
        var isPrivate = !!e.privateOptions || tags.indexOf('private_choice') >= 0;
        if (isPrivate) decisions.privateChoices++; else decisions.publicChoices++;
        // Private answer logs can contain the hidden card/choice. Do not add
        // their citations to the new recognition summary.
        if (!isPrivate) {
          if (e.logN != null) citationValues.push(e.logN);
          (e.cites || []).forEach(function (n) { citationValues.push(n); });
        }
      } else if (category === CATEGORIES.ACKNOWLEDGMENT) decisions.acknowledgments++;
    });
    var board = { snakes: 0, ladders: 0, nemoEntries: 0, nemoExits: 0, exactMisses: 0, sequenceStep: 0, eliminations: 0, wins: 0, saves: 0, defenses: 0 };
    var boardCites = { exact: [], sequence: [], nemo: [], saves: [], defenses: [] };
    combinedMilestones(state, session).forEach(function (m) {
      if (!samePid(m.pid, seat)) return;
      if (m.type === 'snake') board.snakes++;
      else if (m.type === 'ladder') board.ladders++;
      else if (m.type === 'nemo_in') { board.nemoEntries++; boardCites.nemo.push(m.n); }
      else if (m.type === 'nemo_out') { board.nemoExits++; boardCites.nemo.push(m.n); }
      else if (m.type === 'exact_miss') { board.exactMisses++; boardCites.exact.push(m.n); }
      else if (m.type === 'seq') { board.sequenceStep = Math.max(board.sequenceStep, number(m.step, 0)); boardCites.sequence.push(m.n); }
      else if (m.type === 'elim') board.eliminations++;
      else if (m.type === 'win') board.wins++;
      else if (m.type === 'gc13_save') { board.saves++; boardCites.saves.push(m.n); }
      else if (/snake_immune|snake_second_chance|snake_mirror|vc25_block|gc11_block|vc32_negate/.test(m.type)) { board.defenses++; boardCites.defenses.push(m.n); }
    });
    var strategies = [];
    if (opportunities.exactFinish || board.exactMisses) strategies.push(signal('exact_finish', board.exactMisses ? 'review' : 'strength', 'Exact-finish recognition',
      opportunities.exactFinish + ' exact-finish opportunity/opportunities; ' + opportunities.exactFinishChosen + ' raw-roll/target match(es); ' + board.exactMisses + ' exact-finish miss(es) recorded as board outcomes, not automatic mistakes.',
      opportunities.exactFinish || board.exactMisses, 'lesson1', boardCites.exact, state));
    if (opportunities.sequence || board.sequenceStep) strategies.push(signal('sequence_planning', 'review', 'Sequence recognition',
      'Reached sequence step ' + board.sequenceStep + '/3; ' + opportunities.sequence + ' sequence opportunity/opportunities and ' + opportunities.sequenceChosen + ' raw-roll/target match(es). A match is not proof of a successful move.',
      board.sequenceStep || opportunities.sequence, 'lesson1', boardCites.sequence, state));
    if (board.nemoEntries || opportunities.nemoRolls) strategies.push(signal('nemo_recovery', board.nemoEntries ? 'review' : 'strength', 'Point Nemo recognition',
      board.nemoEntries + ' Point Nemo entr' + (board.nemoEntries === 1 ? 'y' : 'ies') + ', ' + board.nemoExits + ' exit(s), and ' + opportunities.nemoRolls + ' roll(s) from a Nemo tile; ' + opportunities.nemoExactChosen + ' exact recovery roll match(es).',
      board.nemoEntries || opportunities.nemoRolls, 'lesson4', boardCites.nemo, state));
    if (decisions.endWithPlayable) strategies.push(signal('card_decision', 'review', 'Card-decision recognition',
      'Ended ' + decisions.endWithPlayable + ' turn(s) with a playable card still available. Compare playing versus holding; this is not a certain mistake.',
      decisions.endWithPlayable, 'lesson5', citationValues, state));
    if (decisions.publicChoices || decisions.privateChoices) strategies.push(signal('prompt_decision', 'review', 'Prompt-decision recognition',
      decisions.publicChoices + ' public choice(s) and ' + decisions.privateChoices + ' private choice(s) recognized. Private options, choices, and their raw log citations remain redacted.',
      decisions.publicChoices + decisions.privateChoices, 'lesson6', citationValues, state));
    if (cardOutcomes.boardEffect || cardOutcomes.defenseOrBlock || cardOutcomes.eliminationEffect || cardOutcomes.instantWin) strategies.push(signal('card_outcomes', 'review', 'Card-outcome recognition',
      'Observed alongside card plays: ' + cardOutcomes.boardEffect + ' board-effect tag(s), ' + cardOutcomes.defenseOrBlock + ' defense/block tag(s), ' + cardOutcomes.eliminationEffect + ' elimination tag(s), and ' + cardOutcomes.instantWin + ' instant-win tag(s). Tags are observations, not proof of causation.',
      cardOutcomes.boardEffect + cardOutcomes.defenseOrBlock + cardOutcomes.eliminationEffect + cardOutcomes.instantWin, 'lesson5', citationValues, state));
    if (board.saves || board.defenses) strategies.push(signal('strength_defense', 'strength', 'Defense to reinforce',
      board.saves + ' elimination save(s) and ' + board.defenses + ' defense/block event(s) recorded.',
      board.saves + board.defenses, 'lesson5', boardCites.saves.concat(boardCites.defenses), state));
    if (board.wins) strategies.push(signal('strength_win', 'strength', 'Winning path to reinforce',
      'Completed a winning path: ' + resultPath(state) + '. Review the cited path and carry the strategy into the next game.',
      board.wins, 'lesson6', [], state));
    return {
      categories: categories, decisions: decisions, opportunities: opportunities, cardTypes: cardTypes, cardOutcomes: cardOutcomes, board: board,
      result: { path: resultPath(state), winner: state.winner == null ? null : Number(state.winner), rounds: number(state.round, 1), turns: number(state.turnCount, 0) },
      strategies: strategies, method: { source: 'local engine actions and review events', strategy: 'heuristic, not optimal-play proof', privateChoices: 'redacted' }
    };
  }

  return { CATEGORIES: CATEGORIES, capture: capture, classifyAction: classifyAction, legalMoves: legalMoves,
    strategyForMove: strategyForMove, summarize: summarize, isPrivatePrompt: isPrivatePrompt, playableCards: playableCards };
});
