/* VUSAL — transparent per-match move comparison and observable-play rankings.
 *
 * This is a heuristic reference policy, not an optimal-play engine.  Engine
 * states are used only at the action boundary to compare legal alternatives.
 * Persisted events and API payloads are whitelisted; hands, decks, undo
 * snapshots, private prompt options, and private choices are never persisted.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'));
  else root.VusalMoveAnalysis = factory(root.VusalEngine);
})(typeof self !== 'undefined' ? self : globalThis, function (E) {
  'use strict';

  var CATEGORIES = {
    RANDOM_ROLL: 'random_roll', MANUAL_ROLL: 'manual_roll', CARD_PLAY: 'card_play',
    HOLD_TURN: 'hold_turn', PROMPT_CHOICE: 'prompt_choice', ACKNOWLEDGMENT: 'acknowledgment',
    UNDO: 'undo', ADMINISTRATIVE: 'administrative', OTHER: 'other'
  };
  var SESSION_KEY = 'vusal.matchAnalysis.session.v1';
  var MAX_EVENTS = 2000;
  var SEQ_TILES = [3, 7, 13];
  var DEFENSE_CARDS = { gc8: true, gc11: true, gc13: true, gc15: true, gc20: true, gc21: true, gc24: true, gc33: true, vc25: true, vc32: true };
  var SAFE_QUEUE_TYPES = { banner: true, apply: true, instant_win: true, draw: true, card: true, gc19_prompt: true };
  var SAFE_TAGS = {
    random_roll: true, manual_roll: true, modified_roll: true, exact_finish: true,
    exact_finish_opportunity: true, exact_finish_chosen: true, sequence_opportunity: true,
    sequence_chosen: true, sequence_planning: true, nemo_recovery: true,
    nemo_exact_opportunity: true, nemo_exact_chosen: true, snake_risk: true,
    snake_landing: true, ladder_opportunity: true, ladder_landing: true,
    good_card: true, bad_card: true, vertigo_card: true, instant_win_card: true,
    instant_win: true, defense_card: true, defense_timing: true, card_timing: true,
    bad_card_resolution: true, vertigo_decision: true, holding_cards: true,
    no_playable_card: true, public_choice: true, private_decision: true,
    prompt_decision: true, resolution: true, extra_roll: true, board_movement: true
  };
  var COMPARISONS = { matches_reference: true, matches_reference_rating: true,
    better_than_reference: true, review: true, unscored: true };
  // Named tiers are deliberately derived from the same transparent comparison
  // as the numeric rating.  They are review labels, not objective chess-like
  // judgments: a small heuristic difference is not proof of a mistake.
  var TIERS = {
    BRILLIANT: 'brilliant', GOOD: 'good', FORCED: 'forced', INACCURACY: 'inaccuracy',
    MISTAKE: 'mistake', BLUNDER: 'blunder', UNSCORED: 'unscored'
  };
  var TIER_LABELS = {
    brilliant: 'Brilliant move', good: 'Good move', forced: 'Forced move',
    inaccuracy: 'Inaccuracy', mistake: 'Mistake', blunder: 'Blunder', unscored: 'Unscored'
  };
  var TIER_THRESHOLDS = { brilliant: 15, mistake: 5, blunder: 15 };
  var TIER_REASONS = {
    brilliant: 'A strong decision in this public scenario.',
    good: 'A sound decision in this public scenario.',
    forced: 'Only one legal strategic choice was available.',
    inaccuracy: 'Review the alternative landing or card timing.',
    mistake: 'Review the decision and try a different line.',
    blunder: 'Review the risk and choose a safer line next time.',
    unscored: 'No reliable scenario rating is available.'
  };
  function tierLabel(tier) { return TIER_LABELS[tier] || TIER_LABELS.unscored; }
  function tierReason(tier) { return TIER_REASONS[tier] || TIER_REASONS.unscored; }
  function tierForDelta(delta, scored, alternativeCount) {
    if (!scored || delta == null || !isFinite(Number(delta))) return TIERS.UNSCORED;
    delta = Number(delta);
    // A forced label describes the lack of choice, not the quality of the
    // outcome.  It is only applied to scored strategic decisions.
    if (Number(alternativeCount) === 1) return TIERS.FORCED;
    if (delta >= TIER_THRESHOLDS.brilliant) return TIERS.BRILLIANT;
    if (delta >= 0) return TIERS.GOOD;
    if (delta <= -TIER_THRESHOLDS.blunder) return TIERS.BLUNDER;
    if (delta <= -TIER_THRESHOLDS.mistake) return TIERS.MISTAKE;
    return TIERS.INACCURACY;
  }
  function tierMethod() {
    return { source: 'rating delta versus the transparent reference; not an objective judgment',
      referencePolicy: 'immediate-win and tactical priorities first, then position score; not optimal play',
      brilliant: 'delta >= +15', good: 'delta >= 0 and < +15',
      forced: 'only one legal strategic alternative', inaccuracy: 'delta -4 through -1',
      mistake: 'delta -14 through -5', blunder: 'delta <= -15', unscored: 'no reliable scored comparison' };
  }
  function cleanTierCounts(counts) {
    var out = {};
    Object.keys(TIERS).forEach(function (k) {
      var tier = TIERS[k];
      out[tier] = Math.max(0, Math.round(number(counts && counts[tier], 0)));
    });
    return out;
  }
  // A capture is a redacted object.  The full engine clone used only for
  // simulation is associated with it weakly and is never enumerable, JSON
  // serializable, persisted, or returned to a browser.
  var ENGINE_SNAPSHOTS = typeof WeakMap === 'function' ? new WeakMap() : null;

  function number(value, fallback) {
    var n = Number(value);
    return isFinite(n) ? n : (fallback == null ? 0 : fallback);
  }
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function makeId() { return 'analysis-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8); }
  function player(state, pid) { return state && state.players ? state.players[pid] : null; }
  function samePid(a, b) { return a != null && b != null && Number(a) === Number(b); }
  function configKey(state) {
    var cfg = state && state.cfg ? state.cfg : {};
    return JSON.stringify({ players: (state && state.players ? state.players.length : 0),
      exactFinish: cfg.exactFinish !== false, sequenceWin: cfg.sequenceWin !== false,
      manualDice: !!cfg.manualDice, online: !!cfg.online });
  }
  function isPrivatePrompt(prompt) {
    if (!prompt) return false;
    var data = prompt.data || {};
    return !!(prompt.privateOptions || prompt.kind === 'cards' || prompt.peek ||
      (data && (Array.isArray(data.cards) || data.card)));
  }
  function cardType(card) {
    if (!card) return 'unknown';
    var id = typeof card === 'string' ? card : card.id;
    return E && E.CARDS && E.CARDS[id] && E.CARDS[id].type ? E.CARDS[id].type : (card.type || 'unknown');
  }
  function playableCards(p) {
    return p && p.hand ? p.hand.filter(function (c) { return !c.sticky && !c.passive && c.playable !== false; }) : [];
  }
  function safeTag(tag) {
    tag = String(tag || '');
    return SAFE_TAGS[tag] ? tag : null;
  }
  function safeActionType(type) {
    type = String(type || '');
    return /^[A-Z][A-Z0-9_]*$/.test(type) ? type : '';
  }
  function safeCardId(id) {
    id = String(id || '').toLowerCase();
    return /^(bc|gc|vc)[0-9]+$/.test(id) ? id : null;
  }
  function safePromptOp(op) {
    op = String(op || '');
    return /^[a-z][a-z0-9_]*$/.test(op) ? op : null;
  }
  function safeName(name, seat) {
    return String(name == null ? ('Player ' + (Number(seat) + 1)) : name).slice(0, 24);
  }

  function safeCard(card) {
    return { uid: card.uid, id: String(card.id || ''), sticky: !!card.sticky,
      passive: !!card.passive, playable: card.playable !== false };
  }
  function safeMilestone(m) {
    if (!m) return null;
    var out = { type: String(m.type || ''), n: number(m.n, 0), pid: m.pid == null ? null : Number(m.pid),
      round: number(m.round, 0), turnCount: number(m.turnCount, 0) };
    ['from', 'to', 'tile', 'step', 'raw', 'die', 'fromTile', 'toTile', 'target'].forEach(function (key) {
      if (m[key] != null && isFinite(Number(m[key]))) out[key] = Number(m[key]);
    });
    return out;
  }
  function redactedPrompt(prompt, seat) {
    if (!prompt || Number(prompt.forPid) !== Number(seat)) return null;
    var privateOptions = isPrivatePrompt(prompt), data = prompt.data || {};
    return { forPid: Number(seat), kind: String(prompt.kind || 'options'), privateOptions: privateOptions,
      op: privateOptions ? null : safePromptOp(data.op),
      options: privateOptions ? [] : (prompt.options || []).map(function (o) {
        var value = o.value;
        if (value != null && typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') value = null;
        return { label: String(o.label || o.value || ''), value: value, disabled: !!o.disabled };
      }) };
  }

  /* The returned object is whitelisted and contains no deck, discard, undo
   * history, other players' hands, or private prompt options.  The weak side
   * channel lets recordAction simulate alternatives without making that raw
   * state part of the snapshot or any persisted/API payload. */
  function capture(state, seat) {
    if (!state) return null;
    seat = seat == null ? null : Number(seat);
    var out = {
      version: number(state.version, 0), phase: String(state.phase || ''), gameover: !!state.gameover,
      winner: state.winner == null ? null : Number(state.winner), endReason: String(state.endReason || ''),
      cfg: { manualDice: !!(state.cfg && state.cfg.manualDice), exactFinish: !state.cfg || state.cfg.exactFinish !== false,
        sequenceWin: !state.cfg || state.cfg.sequenceWin !== false, online: !!(state.cfg && state.cfg.online) },
      round: number(state.round, 1), turnCount: number(state.turnCount, 0), turnIndex: number(state.turnIndex, 0),
      nextLogN: number(state.nextLogN, 0), rolledThisTurn: !!state.rolledThisTurn, canEndTurn: !!state.canEndTurn,
      lastDieRaw: state.lastDieRaw == null ? null : Number(state.lastDieRaw), lastDie: state.lastDie == null ? null : Number(state.lastDie),
      historyLength: state.history ? state.history.length : 0,
      players: (state.players || []).map(function (p, i) {
        return { i: i, name: safeName(p.name, i), tile: number(p.tile, 0), alive: p.alive !== false,
          seq: number(p.seq, 0), seqTurn: number(p.seqTurn, -1), handCount: p.hand ? p.hand.length : 0,
          hand: seat != null && i === seat && p.hand ? p.hand.map(safeCard) : [] };
      }),
      prompt: seat == null ? null : redactedPrompt(state.prompt, seat),
      reveal: state.reveal ? { pid: Number(state.reveal.pid), public: !!state.reveal.public } : null,
      banners: (state.banners || []).map(function (b) {
        return { id: b.id, kind: String(b.kind || ''), pendingPids: (b.pendingPids || []).map(Number) };
      }),
      queue: (state.queue || []).map(function (q) {
        var type = String(q.t || '');
        return { t: SAFE_QUEUE_TYPES[type] ? type : 'other', pid: q.pid != null && isFinite(Number(q.pid)) ? Number(q.pid) : null };
      }),
      lastElimination: state.lastElimination ? { pid: Number(state.lastElimination.pid) } : null,
      milestones: (state.milestones || []).map(safeMilestone).filter(function (m) { return !!m; }),
      // Log numbers are sufficient for validation.  Raw log text and card IDs
      // are deliberately omitted because either can mention a private draw.
      log: (state.log || []).map(function (l) { return { n: number(l.n, 0), cardId: null }; })
    };
    if (ENGINE_SNAPSHOTS) {
      var full = clone(state);
      full.historyLength = state.history ? state.history.length : 0;
      delete full.history;
      ENGINE_SNAPSHOTS.set(out, full);
    }
    return out;
  }
  function engineSnapshot(snapshot) {
    return ENGINE_SNAPSHOTS && ENGINE_SNAPSHOTS.get(snapshot) ? ENGINE_SNAPSHOTS.get(snapshot) : snapshot;
  }

  function createSession(state, options) {
    options = options || {};
    return { gameId: String(options.gameId || makeId()), configKey: configKey(state),
      events: [], checkpoints: [], createdAt: Date.now(), rebuilt: false, archived: false };
  }

  function actionPid(before, action) {
    if (/^DM_/.test(String(action.type || '')) && action.pid != null) return Number(action.pid);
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
  function newLogs(before, after) {
    var since = number(before.nextLogN, 0);
    return (after.log || []).filter(function (l) { return number(l.n, 0) > since; });
  }

  function addCandidate(list, action, category, label, extra) {
    var candidate = Object.assign({ action: action, category: category, label: label }, extra || {});
    list.push(candidate);
  }

  /* Legal alternatives are generated from the real engine state.  In
   * particular, a private prompt produces one generic candidate, never its
   * options or values. */
  function legalCandidates(state, seat, options) {
    seat = Number(seat);
    options = options || {};
    if (!state || state.gameover || state.phase !== 'turn' || !player(state, seat)) return [];
    var p = player(state, seat), out = [];
    if (state.prompt) {
      if (!samePid(state.prompt.forPid, seat)) return [];
      if (isPrivatePrompt(state.prompt)) {
        addCandidate(out, { type: 'ANSWER', seat: seat }, CATEGORIES.PROMPT_CHOICE, 'PRIVATE DECISION', { privateOptions: true });
      } else {
        (state.prompt.options || []).filter(function (o) { return !o.disabled; }).forEach(function (o) {
          addCandidate(out, { type: 'ANSWER', value: o.value, seat: seat }, CATEGORIES.PROMPT_CHOICE,
            'CHOOSE ' + String(o.label || o.value), { promptOp: state.prompt.data && state.prompt.data.op });
        });
      }
      return out;
    }
    if (state.reveal) {
      if (samePid(state.reveal.pid, seat)) addCandidate(out, { type: 'ACK', seat: seat }, CATEGORIES.ACKNOWLEDGMENT, 'CONTINUE');
      return out;
    }
    if (state.banners && state.banners.length) {
      var banner = state.banners[0];
      if ((banner.pendingPids || []).some(function (pid) { return samePid(pid, seat); })) {
        addCandidate(out, { type: 'ACK_BANNER', seat: seat }, CATEGORIES.ACKNOWLEDGMENT, 'CONTINUE');
      }
      return out;
    }
    if (state.lastElimination) {
      addCandidate(out, { type: 'ACK_ELIM', seat: seat }, CATEGORIES.ACKNOWLEDGMENT, 'CONTINUE');
      return out;
    }
    if (!p.alive) {
      if (state.canEndTurn && Number(state.turnIndex) === seat && !(state.queue && state.queue.length)) {
        addCandidate(out, { type: 'END_TURN', seat: seat }, CATEGORIES.HOLD_TURN, 'END TURN');
      }
      return out;
    }
    if ((state.queue && state.queue.length) || Number(state.turnIndex) !== seat) return [];
    if (!state.rolledThisTurn) {
      var status = p.status || {};
      if (status.skipTurns > 0 || (status.skipUntilRound && state.round <= status.skipUntilRound)) return [];
      var manual = !!(state.cfg && state.cfg.manualDice) || !!options.manualOverride;
      if (manual) {
        [1, 2, 3, 4, 5, 6].forEach(function (value) {
          addCandidate(out, { type: 'ROLL', value: value, seat: seat }, CATEGORIES.MANUAL_ROLL, 'ROLL ' + value, { rollValue: value });
        });
      } else addCandidate(out, { type: 'ROLL', seat: seat }, CATEGORIES.RANDOM_ROLL, 'ROLL d6');
      return out;
    }
    if (state.canEndTurn) {
      playableCards(p).forEach(function (card) {
        addCandidate(out, { type: 'PLAY_CARD', uid: card.uid, seat: seat }, CATEGORIES.CARD_PLAY,
          'PLAY ' + String(card.id || '').toUpperCase(), { cardId: card.id, cardType: cardType(card) });
      });
      addCandidate(out, { type: 'END_TURN', seat: seat }, CATEGORIES.HOLD_TURN, 'END TURN', { eligibleCount: playableCards(p).length });
    }
    return out;
  }

  function signature(candidate) {
    if (!candidate || !candidate.action) return '';
    var a = candidate.action;
    if (a.type === 'ROLL') return 'ROLL:' + (a.value == null || a.value === '' ? 'random' : Number(a.value));
    if (a.type === 'PLAY_CARD') return 'PLAY_CARD:' + String(a.uid);
    if (a.type === 'ANSWER') return candidate.privateOptions ? 'ANSWER:private' : 'ANSWER:' + String(a.value);
    return String(a.type || '');
  }
  function findCandidate(candidates, action) {
    if (!action) return null;
    if (action.type === 'ANSWER' && candidates.some(function (c) { return c.privateOptions; })) {
      return candidates.filter(function (c) { return c.privateOptions; })[0] || null;
    }
    var signatureWanted = signature({ action: action, privateOptions: false });
    return candidates.filter(function (c) { return signature(c) === signatureWanted; })[0] || null;
  }

  function handValue(card) {
    var id = String(card && card.id || '').toLowerCase(), type = cardType(card);
    if (id === 'gc10' || id === 'vc34' || id === 'vc35') return 10;
    if (DEFENSE_CARDS[id]) return 3;
    if (type === 'Good') return 2;
    if (type === 'Bad') return -2;
    return 0;
  }

  /* A small, explicit position evaluation.  It is intentionally not a win
   * probability: it only supplies a consistent reference for comparing the
   * legal choices available at one engine boundary. */
  function evaluateState(state, pid) {
    if (!state || !state.players) return 50;
    if (state.gameover) return samePid(state.winner, pid) ? 100 : 0;
    var p = player(state, pid);
    if (!p) return 50;
    var tile = number(p.tile, 0), progress = clamp((tile + 9) / 109, 0, 1);
    var score = 25 + progress * 50 + number(p.seq, 0) * 7 + (p.alive === false ? -35 : 5);
    if (tile <= 0) score -= 8;
    var hand = (p.hand || []).reduce(function (sum, c) { return sum + handValue(c); }, 0);
    score += clamp(hand, -8, 16) * 0.25;
    var otherTiles = state.players.filter(function (q) { return q && q.i !== pid && q.alive !== false; }).map(function (q) { return number(q.tile, 0); });
    if (otherTiles.length) score += clamp((tile - Math.max.apply(Math, otherTiles)) * 0.08, -8, 8);
    return clamp(Math.round(score), 0, 100);
  }

  function rollTags(before, pid, raw, candidate, out) {
    var p = player(before, pid);
    if (!p || raw == null) return;
    var from = number(p.tile, 0), seq = number(p.seq, 0);
    if (from <= 0) {
      out.tags.push('nemo_recovery');
      var nemoNeed = 2 - from;
      if (nemoNeed >= 1 && nemoNeed <= 6) {
        out.tags.push('nemo_exact_opportunity');
        if (raw === nemoNeed) out.tags.push('nemo_exact_chosen');
      }
      return;
    }
    if (before.cfg && before.cfg.exactFinish !== false && 100 - from >= 1 && 100 - from <= 6) {
      out.tags.push('exact_finish_opportunity');
      if (raw === 100 - from) out.tags.push('exact_finish_chosen');
      if (raw === 100 - from) out.tags.push('exact_finish');
    }
    var wanted = before.cfg && before.cfg.sequenceWin === false ? null : SEQ_TILES[seq];
    if (wanted && wanted > from && wanted - from <= 6 && number(p.seqTurn, -1) !== number(before.turnCount, 0)) {
      out.tags.push('sequence_opportunity');
      if (raw === wanted - from) { out.tags.push('sequence_chosen'); out.tags.push('sequence_planning'); }
    }
    var landing = from + raw;
    if (landing >= 1 && landing <= 100 && E) {
      if (E.SNAKES && E.SNAKES[landing] != null) out.tags.push('snake_risk');
      if (E.LADDERS && E.LADDERS[landing] != null) out.tags.push('ladder_opportunity');
    }
    if (!out.tags.length) out.tags.push('board_movement');
  }

  function tagsFor(before, candidate) {
    var out = { tags: [] }, action = candidate.action || {}, p = player(before, actionPid(before, action));
    function add(tag) { if (out.tags.indexOf(tag) < 0) out.tags.push(tag); }
    if (action.type === 'ROLL') {
      if (candidate.category === CATEGORIES.RANDOM_ROLL) add('random_roll');
      else {
        add('manual_roll');
        rollTags(before, actionPid(before, action), Number(action.value), candidate, out);
      }
    } else if (action.type === 'PLAY_CARD') {
      var card = p && p.hand ? p.hand.filter(function (c) { return c.uid === action.uid; })[0] : null;
      var id = String(card && card.id || candidate.cardId || '').toLowerCase(), type = cardType(card || { id: id });
      if (type === 'Good') add('good_card');
      else if (type === 'Bad') add('bad_card');
      else if (type === 'Vertigo') add('vertigo_card');
      if (id === 'gc10' || id === 'vc34' || id === 'vc35') add('instant_win_card');
      if (DEFENSE_CARDS[id]) add('defense_card');
      add(type === 'Bad' ? 'bad_card_resolution' : (type === 'Vertigo' ? 'vertigo_decision' : 'card_timing'));
    } else if (action.type === 'END_TURN') {
      if (playableCards(p).length) add('holding_cards'); else add('no_playable_card');
      if (p && p.status && number(p.status.extraRolls, 0) > 0) add('extra_roll');
    } else if (action.type === 'ANSWER') {
      if (candidate.privateOptions) add('private_decision'); else { add('public_choice'); add('prompt_decision'); }
    } else if (candidate.category === CATEGORIES.ACKNOWLEDGMENT) add('resolution');
    return out.tags.map(safeTag).filter(function (t) { return !!t; });
  }

  function tieBreak(before, candidate, simulated, pid) {
    if (simulated.gameover && samePid(simulated.winner, pid)) return 1000;
    var a = candidate.action || {}, p = player(before, pid);
    if (a.type === 'ROLL' && a.value != null && p) {
      var from = number(p.tile, 0), raw = Number(a.value), seq = number(p.seq, 0);
      if (from <= 0 && raw === 2 - from) return 500;
      if (before.cfg && before.cfg.exactFinish !== false && raw === 100 - from && raw >= 1 && raw <= 6) return 400;
      var wanted = before.cfg && before.cfg.sequenceWin === false ? null : SEQ_TILES[seq];
      if (wanted && raw === wanted - from && wanted > from && wanted - from <= 6) return 300;
      if (E && E.LADDERS && E.LADDERS[from + raw] != null) return 100;
    }
    if (a.type === 'PLAY_CARD') {
      var id = String(candidate.cardId || '').toLowerCase();
      if (id === 'gc10' || id === 'vc34' || id === 'vc35') return 200;
      if (cardType({ id: id }) === 'Good') return 50;
    }
    return 0;
  }

  function simulationRandom(key) {
    var seed = 2166136261;
    String(key || '').split('').forEach(function (ch) {
      seed = (Math.imul ? Math.imul(seed ^ ch.charCodeAt(0), 16777619) : ((seed ^ ch.charCodeAt(0)) * 16777619)) >>> 0;
    });
    return function () {
      seed = (Math.imul ? Math.imul(seed, 1664525) + 1013904223 : (seed * 1664525 + 1013904223)) >>> 0;
      return seed / 4294967296;
    };
  }
  function evaluateCandidate(before, candidate, pid) {
    var out = { candidate: candidate, score: null, scored: false, tieBreak: 0 };
    var a = candidate.action || {};
    if (candidate.privateOptions || candidate.category === CATEGORIES.ACKNOWLEDGMENT ||
        candidate.category === CATEGORIES.ADMINISTRATIVE || (a.type === 'ROLL' && (a.value == null || a.value === ''))) return out;
    var simulated, oldRandom = Math.random;
    try {
      simulated = clone(before);
      simulated.history = [];
      // Engine card draws and shuffles use Math.random.  Isolate that stream
      // so evaluating a hypothetical move cannot change the real match.
      Math.random = simulationRandom(before.version + '|' + pid + '|' + signature(candidate) + '|' + (a.uid || a.value || ''));
      E.apply(simulated, a);
    } catch (e) { return out; }
    finally { Math.random = oldRandom; }
    if (!simulated) return out;
    out.score = evaluateState(simulated, pid);
    out.scored = true;
    out.tieBreak = tieBreak(before, candidate, simulated, pid);
    return out;
  }

  /* The reference is a heuristic policy, not the best possible simulation.
   * Prefer an immediate win or the tactical priority already expressed by
   * tieBreak, then use the position score to resolve ties.  Keeping this
   * separate from the maximum score is important: a chosen move can improve
   * on the policy (a brilliant move), while a lower-scoring choice is reviewable. */
  function referenceEvaluation(evaluated) {
    var scored = (evaluated || []).filter(function (e) { return e && e.scored; });
    if (!scored.length) return (evaluated || [])[0] || null;
    return scored.slice().sort(function (a, b) {
      return (b.tieBreak - a.tieBreak) || (b.score - a.score) ||
        (signature(a.candidate) < signature(b.candidate) ? -1 : (signature(a.candidate) > signature(b.candidate) ? 1 : 0));
    })[0];
  }

  function genericLabel(category, type, cardId, manualValue) {
    if (category === CATEGORIES.RANDOM_ROLL || (type === 'ROLL' && (manualValue == null || manualValue === ''))) return 'ROLL d6';
    if (type === 'ROLL') return 'ROLL ' + Number(manualValue);
    if (category === CATEGORIES.CARD_PLAY) return cardId ? 'PLAY ' + String(cardId).toUpperCase() : 'PLAY CARD';
    if (category === CATEGORIES.HOLD_TURN || type === 'END_TURN') return 'END TURN';
    if (category === CATEGORIES.PROMPT_CHOICE) return 'PUBLIC CHOICE';
    if (category === CATEGORIES.ACKNOWLEDGMENT) return 'CONTINUE';
    if (category === CATEGORIES.ADMINISTRATIVE) return 'TABLE ACTION';
    return 'OTHER ACTION';
  }
  function moveView(candidate, reference) {
    if (!candidate) return null;
    var a = candidate.action || {}, cardId = safeCardId(candidate.cardId || (a.type === 'PLAY_CARD' ? '' : ''));
    var manualValue = a.type === 'ROLL' && a.value != null && a.value !== '' ? Number(a.value) : null;
    var label = candidate.label;
    if (reference && candidate.category === CATEGORIES.CARD_PLAY) label = 'PLAY CARD';
    if (reference && candidate.category === CATEGORIES.PROMPT_CHOICE) label = candidate.privateOptions ? 'PRIVATE DECISION' : 'PUBLIC CHOICE';
    if (!label || candidate.category === CATEGORIES.PROMPT_CHOICE || candidate.category === CATEGORIES.CARD_PLAY) {
      label = genericLabel(candidate.category, a.type, reference ? null : cardId, manualValue);
    }
    if (candidate.category === CATEGORIES.PROMPT_CHOICE && candidate.privateOptions) label = 'PRIVATE DECISION';
    return { type: safeActionType(a.type) || 'OTHER', category: candidate.category, label: String(label).slice(0, 80) };
  }

  function validAction(before, after, action, pid, candidates) {
    var type = String(action.type || ''), milestones = freshMilestones(before, after), logs = newLogs(before, after);
    if (type === 'ROLL') {
      var roll = milestones.filter(function (m) { return m.type === 'roll' && samePid(m.pid, pid); }).pop();
      return !!roll || (!before.rolledThisTurn && !!after.rolledThisTurn && after.lastDieRaw != null);
    }
    if (type === 'PLAY_CARD') {
      var p = player(before, pid), card = p && p.hand ? p.hand.filter(function (c) { return c.uid === action.uid; })[0] : null;
      if (!card) return false;
      var afterPlayer = player(after, pid), stillHeld = afterPlayer && afterPlayer.hand && afterPlayer.hand.some(function (c) { return c.uid === action.uid; });
      var playLog = logs.filter(function (l) { return l.cardId === card.id && / plays /.test(l.text || ''); }).pop();
      var legalCandidate = candidates.some(function (c) { return signature(c) === signature({ action: action, privateOptions: false }); });
      return !stillHeld || !!playLog || (legalCandidate && after.version !== before.version);
    }
    if (type === 'END_TURN') {
      var turned = after.turnCount > before.turnCount || after.turnIndex !== before.turnIndex || (!before.gameover && after.gameover);
      var extraRoll = !!before.rolledThisTurn && after.turnCount === before.turnCount && after.rolledThisTurn === false;
      return !!before.canEndTurn && (!!turned || extraRoll);
    }
    if (type === 'ANSWER') return !!before.prompt && action.value != null && !!findCandidate(candidates, action) &&
      (!after.prompt || after.version !== before.version || milestones.length > 0 || logs.length > 0);
    if (type === 'ACK') return !!before.reveal && samePid(before.reveal.pid, pid) && after.version !== before.version;
    if (type === 'ACK_BANNER' || type === 'ACK_ELIM') {
      var banner = (before.banners || []).filter(function (b) {
        return (b.pendingPids || []).some(function (pendingPid) { return samePid(pendingPid, pid); }) && (type === 'ACK_BANNER' || b.kind === 'out');
      })[0];
      var eliminationCleared = type === 'ACK_ELIM' && before.lastElimination && !after.lastElimination;
      var bannerCleared = false;
      if (banner) {
        var afterBanner = (after.banners || []).filter(function (b) { return b.id === banner.id; })[0];
        bannerCleared = !afterBanner || !(afterBanner.pendingPids || []).some(function (pendingPid) { return samePid(pendingPid, pid); });
      }
      return !!((banner && bannerCleared) || eliminationCleared);
    }
    if (/^DM_/.test(type) || /^(START|SET_CONFIG|SET_NAME|RESET|LEAVE)$/.test(type)) return after.version !== before.version;
    return false;
  }

  function sanitizeMoveView(view, fallbackType, fallbackCategory, cardId, manualValue) {
    view = view || {};
    var type = safeActionType(view.type) || safeActionType(fallbackType) || 'OTHER';
    var category = CATEGORIES[String(view.category || fallbackCategory || '').toUpperCase()] || fallbackCategory || CATEGORIES.OTHER;
    var allowed = Object.keys(CATEGORIES).map(function (k) { return CATEGORIES[k]; });
    if (allowed.indexOf(category) < 0) category = CATEGORIES.OTHER;
    var label = genericLabel(category, type, cardId || null, manualValue);
    // A reference roll has its own value; do not regenerate its label from
    // the chosen roll's manualValue.  Only accept the strict public ROLL
    // spelling, never an arbitrary supplied label.
    if (type === 'ROLL') {
      var rollLabel = /^ROLL ([1-6])$/.exec(String(view.label || ''));
      if (rollLabel && category === CATEGORIES.MANUAL_ROLL) label = 'ROLL ' + rollLabel[1];
      else if (category === CATEGORIES.RANDOM_ROLL) label = 'ROLL d6';
    }
    return { type: type, category: category, label: label };
  }

  function reasonFor(category, comparison, scored, rating, referenceRating, privateOptions) {
    if (privateOptions) return 'Private choice details are redacted; no rating or reference comparison is exposed.';
    if (!scored && category === CATEGORIES.RANDOM_ROLL) return 'Rolling is a legal action, but the die result is random. The roll outcome is not scored as a mistake.';
    if (!scored && category === CATEGORIES.ACKNOWLEDGMENT) return 'This is a resolution action, not a strategic move; it is not rated.';
    if (!scored) return 'This action could not be compared reliably with the reference policy; it is left unscored.';
    if (comparison === 'matches_reference') return 'Chosen action fits the transparent review policy; use the scenario note to see why.';
    if (comparison === 'matches_reference_rating') return 'Chosen action is a different legal line with the same review signal; compare the public consequences.';
    if (comparison === 'better_than_reference') return 'Chosen action created a useful public position; name the cue that made it work.';
    return 'Review this decision against the visible situation; the rating is only a review signal, not a certain mistake.';
  }

  // The numeric comparison is useful to the analysis engine, but learners do
  // not need a table of heuristic scores.  Keep a short, concrete explanation
  // beside each event instead.  These strings are built only from public
  // action/state facts (or the learner's own card), never from another hand or
  // a private prompt.
  function cleanScenarioWhy(value) {
    var text = String(value == null ? '' : value).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
    return text.slice(0, 280);
  }
  function hasTag(tags, tag) { return Array.isArray(tags) && tags.indexOf(tag) >= 0; }
  function scenarioWhyFromEvent(event) {
    event = event || {};
    if (event.privateOptions) return 'Private choice details are redacted; no rating or scenario comparison is exposed.';
    var supplied = cleanScenarioWhy(event.why);
    if (supplied && !/(?:\b\d+\s*\/\s*100\b|\breference\s+(?:\d|rating|score)|\bheuristic\s+score|\brating\s+delta\b)/i.test(supplied)) return supplied;
    var tags = Array.isArray(event.tags) ? event.tags : [];
    var chosen = event.chosen && typeof event.chosen === 'object' ? event.chosen : {};
    var label = String(chosen.label || 'that move');
    if (chosen.privateOptions || /private (?:decision|choice)/i.test(label)) return 'Private choice details are redacted; no scenario comparison is exposed.';
    if (hasTag(tags, 'nemo_exact_chosen') || hasTag(tags, 'nemo_exact_opportunity')) {
      return 'You used the Point Nemo arithmetic to plan the escape. Count the two-tile drag before choosing the roll.';
    }
    if (hasTag(tags, 'exact_finish_chosen') || hasTag(tags, 'exact_finish')) {
      return 'You used the exact finish. Before your next roll, check which face lands exactly on 100.';
    }
    if (hasTag(tags, 'sequence_chosen') || hasTag(tags, 'sequence_planning')) {
      return 'You advanced the 3 → 7 → 13 sequence. Keep each sequence step on a separate turn.';
    }
    if (hasTag(tags, 'snake_risk')) {
      return 'A snake was on the landing. Compare the other die faces for a safer route next time.';
    }
    if (hasTag(tags, 'ladder_opportunity')) {
      return 'A ladder was available on the landing. Weigh that boost against the other faces.';
    }
    if (hasTag(tags, 'holding_cards')) {
      return 'You ended with a playable card in hand. Decide whether to spend it now or preserve it for defence or a future line.';
    }
    if (hasTag(tags, 'no_playable_card')) {
      return 'No playable card was available, so ending the turn avoided an unnecessary card decision.';
    }
    if (hasTag(tags, 'instant_win_card')) {
      return 'You used a card with an immediate winning effect. Check whether another player can counter it before you play it.';
    }
    if (hasTag(tags, 'defense_card') || hasTag(tags, 'defense_timing')) {
      return 'You considered a defensive card. Holding it can help later, but it also ties up a card you could use now.';
    }
    if (hasTag(tags, 'good_card') || hasTag(tags, 'bad_card') || hasTag(tags, 'vertigo_card')) {
      return 'You made a card decision in this position. Compare playing it now with holding it for a later line.';
    }
    if (hasTag(tags, 'public_choice')) {
      return 'You chose ' + label + ' in a public decision. Compare the visible consequences; hidden hands remain unknown.';
    }
    return 'Review the public situation at this decision point. Compare the next landing and card risk, then name the trade-off you would choose.';
  }
  function scenarioWhyForAction(before, after, chosen, comparison, tags, cardId) {
    chosen = chosen || {};
    var action = chosen.action || {}, pid = actionPid(before || {}, action);
    if (chosen.privateOptions || /private (?:decision|choice)/i.test(String(chosen.label || ''))) {
      return 'Private choice details are redacted; no scenario comparison is exposed.';
    }
    var p = player(before, pid), q = player(after, pid);
    var from = p ? number(p.tile, 0) : null, to = q ? number(q.tile, from) : from;
    var raw = action.type === 'ROLL' && action.value != null && action.value !== '' ? Number(action.value) : null;
    if (raw == null && after && after.lastDieRaw != null && action.type === 'ROLL') raw = Number(after.lastDieRaw);
    var target = from != null && raw != null && isFinite(raw) ? from + raw : null;
    var seqBefore = p ? number(p.seq, 0) : 0, seqAfter = q ? number(q.seq, seqBefore) : seqBefore;
    var id = String(cardId || chosen.cardId || '').toLowerCase();
    if (!id && action.type === 'PLAY_CARD' && p && p.hand) {
      var card = p.hand.filter(function (c) { return c.uid === action.uid; })[0];
      id = String(card && card.id || '').toLowerCase();
    }
    if (from != null && from <= 0) {
      if (to === 1 || hasTag(tags, 'nemo_exact_chosen')) return 'You used the Point Nemo arithmetic to escape. Count the two-tile drag before choosing the roll.';
      if (to <= -9) return 'Point Nemo took you to the danger zone. On the next turn, calculate the drag and the roll needed to escape before rolling.';
      return 'You made a Point Nemo recovery decision. Compare the drag, the exact escape roll, and the risk of overshooting zero.';
    }
    if (target === 100 || to === 100) return 'You reached the exact finish. Keep checking which die face lands exactly on 100 before you roll.';
    if (target != null && target > 100 && to === from) return 'The roll overshot 100, so you stayed in place. From tile ' + from + ', look for the exact face instead of the largest number.';
    if (seqAfter > seqBefore) return 'You advanced the 3 → 7 → 13 sequence. Keep each sequence step on a separate turn and check the next tile.';
    if (target != null && E && E.SNAKES && E.SNAKES[target] != null && to === Number(E.SNAKES[target])) {
      return 'You landed on the snake at ' + target + ' and moved to ' + to + '. Compare the other faces for a safer route next time.';
    }
    if (target != null && E && E.LADDERS && E.LADDERS[target] != null && to === Number(E.LADDERS[target])) {
      return 'You took the ladder at ' + target + ' to ' + to + '. Weigh that boost against the other possible landings.';
    }
    if (action.type === 'END_TURN') {
      var playable = playableCards(p).length;
      if (playable) return 'You ended with ' + playable + ' playable card' + (playable === 1 ? '' : 's') + ' in hand. Was that a deliberate hold for defence or a future line?';
      return 'No playable card was available, so ending the turn avoided an unnecessary card decision.';
    }
    if (action.type === 'PLAY_CARD') {
      if (id === 'gc10' || id === 'vc34' || id === 'vc35') return 'You used an immediate winning card. Check for a counter before playing it in a normal match.';
      if (id) return 'You played ' + id.toUpperCase() + '. Compare spending it now with holding it for defence or a later line.';
      return 'You played a card in this position. Compare the immediate effect with the value of keeping it in hand.';
    }
    if (action.type === 'ANSWER') {
      return 'You chose ' + String(chosen.label || 'an option') + ' in this public decision. Compare the visible consequences; hidden hands remain unknown.';
    }
    if (action.type === 'ROLL' && from != null && to != null) {
      return 'You rolled from tile ' + from + ' to ' + to + '. Before the next roll, check the landing for a snake, ladder, draw, or exact-finish risk.';
    }
    if (from != null && to != null && from !== to) return 'You moved from tile ' + from + ' to ' + to + '. Compare the next landing, snake or ladder, and card draw before your next roll.';
    if (comparison === 'better_than_reference') return 'This public choice created a useful position. Name the landing or card advantage that made it work so you can repeat it.';
    if (comparison === 'matches_reference' || comparison === 'matches_reference_rating') return 'This public choice fit the situation. Name the cue you noticed so you can recognise it next time.';
    return scenarioWhyFromEvent({ tags: tags || [], chosen: chosen, cardId: cardId });
  }

  function sanitizeEvent(event, options) {
    options = options || {};
    if (!event || !event.actionType) return null;
    var privateOptions = !!event.privateOptions ||
      (String(event.actionType || '').toUpperCase() === 'ANSWER' && event.privateOptions == null);
    var type = safeActionType(event.actionType), category = String(event.category || event.recognitionCategory || CATEGORIES.OTHER);
    var allowed = Object.keys(CATEGORIES).map(function (k) { return CATEGORIES[k]; });
    if (allowed.indexOf(category) < 0) category = CATEGORIES.OTHER;
    var pid = event.pid == null && event.seat == null ? null : Number(event.pid != null ? event.pid : event.seat);
    if (pid != null && !isFinite(pid)) pid = null;
    // Null is missing data, not numeric zero.  A rated event must have both
    // sides of the comparison; otherwise fail closed as unscored.
    var rating = event.rating == null ? NaN : Number(event.rating);
    var referenceRating = event.referenceRating == null ? NaN : Number(event.referenceRating);
    var scored = event.scored === true && isFinite(rating) && isFinite(referenceRating) && !privateOptions;
    if (scored) {
      // Normalize before deriving the delta and tier so the displayed numbers
      // and the named label can never disagree at a threshold boundary.
      rating = clamp(Math.round(rating), 0, 100);
      referenceRating = clamp(Math.round(referenceRating), 0, 100);
    } else {
      rating = null; referenceRating = null;
    }
    var comparison = COMPARISONS[event.comparison] ? String(event.comparison) : (scored ? 'review' : 'unscored');
    if (!scored) comparison = 'unscored';
    else if (rating > referenceRating) comparison = 'better_than_reference';
    else if (rating < referenceRating) comparison = 'review';
    else if (comparison !== 'matches_reference') comparison = 'matches_reference_rating';
    var cardId = safeCardId(event.cardId), manualValue = event.manualValue == null ? null : Number(event.manualValue);
    if (manualValue != null && (!isFinite(manualValue) || manualValue < 1 || manualValue > 6)) manualValue = null;
    var chosen = sanitizeMoveView(event.chosen, type, category, cardId, manualValue);
    var reference = sanitizeMoveView(event.referenceMove, type, category, null, manualValue);
    if (privateOptions) {
      chosen = { type: 'ANSWER', category: CATEGORIES.PROMPT_CHOICE, label: 'PRIVATE DECISION' };
      reference = { type: 'ANSWER', category: CATEGORIES.PROMPT_CHOICE, label: 'PRIVATE DECISION' };
      cardId = null; manualValue = null;
    }
    var rawTags = Array.isArray(event.tags) ? event.tags : (Array.isArray(event.recognitionTags) ? event.recognitionTags : []);
    var tags = rawTags.map(safeTag).filter(function (t, i, a) { return t && a.indexOf(t) === i; }).slice(0, 24);
    if (privateOptions) tags = [];
    var logN = !privateOptions && event.logN != null && isFinite(Number(event.logN)) ? Number(event.logN) : null;
    var rawCites = Array.isArray(event.cites) ? event.cites : [];
    var cites = privateOptions ? [] : rawCites.map(Number).filter(function (n) { return isFinite(n) && n > 0; }).slice(0, 12);
    var alternativeCount = !privateOptions && event.alternativeCount != null && isFinite(Number(event.alternativeCount))
      ? clamp(Math.round(Number(event.alternativeCount)), 0, 100) : null;
    var tier = scored && isFinite(rating) && isFinite(referenceRating)
      ? tierForDelta(rating - referenceRating, true, alternativeCount) : TIERS.UNSCORED;
    if (privateOptions) tier = TIERS.UNSCORED;
    var scenarioWhy = privateOptions ? 'Private choice details are redacted; no rating or scenario comparison is exposed.' :
      scenarioWhyFromEvent(Object.assign({}, event, { tags: tags, chosen: chosen, cardId: cardId }));
    var out = { actionType: type || 'OTHER', pid: pid, seat: pid, category: category,
      recognitionCategory: category, chosen: chosen, referenceMove: reference,
      rating: scored ? rating : null,
      referenceRating: scored ? referenceRating : null,
      ratingDelta: scored ? rating - referenceRating : null,
      comparison: comparison, scored: scored, privateOptions: privateOptions,
      tier: tier, tierLabel: tierLabel(tier), tierReason: tierReason(tier), alternativeCount: alternativeCount,
      tags: tags, cardId: cardId, manualValue: manualValue, why: scenarioWhy,
      promptOp: !privateOptions ? safePromptOp(event.promptOp) : null,
      logN: logN, cites: cites,
      reason: reasonFor(category, comparison, scored, rating, referenceRating, privateOptions) };
    if (privateOptions) {
      out.rating = null; out.referenceRating = null; out.ratingDelta = null;
      out.logN = null; out.cites = []; out.cardId = null; out.manualValue = null; out.promptOp = null;
      out.tier = TIERS.UNSCORED; out.tierLabel = tierLabel(TIERS.UNSCORED); out.tierReason = tierReason(TIERS.UNSCORED);
      out.alternativeCount = null;
      out.reason = 'Private choice details are redacted; no rating or reference comparison is exposed.';
    }
    return out;
  }

  function makeEvent(before, after, action, pid, candidates, evaluated) {
    var type = String(action.type || ''), chosen = findCandidate(candidates, action);
    var category = chosen ? chosen.category : (/^DM_/.test(type) || /^(START|SET_CONFIG|SET_NAME|RESET|LEAVE)$/.test(type) ? CATEGORIES.ADMINISTRATIVE : CATEGORIES.OTHER);
    if (!chosen && type === 'ROLL') {
      var manualRoll = action.value != null && action.value !== '' ? true : !!(before.cfg && before.cfg.manualDice);
      chosen = { action: action, category: manualRoll ? CATEGORIES.MANUAL_ROLL : CATEGORIES.RANDOM_ROLL,
        label: action.value == null || action.value === '' ? 'ROLL d6' : 'ROLL ' + action.value };
    }
    if (!chosen && type === 'PLAY_CARD') {
      var p = player(before, pid), card = p && p.hand ? p.hand.filter(function (c) { return c.uid === action.uid; })[0] : null;
      chosen = { action: action, category: CATEGORIES.CARD_PLAY, cardId: card && card.id, label: card ? 'PLAY ' + String(card.id).toUpperCase() : 'PLAY CARD' };
    }
    if (!chosen && type === 'END_TURN') chosen = { action: action, category: CATEGORIES.HOLD_TURN, label: 'END TURN' };
    if (!chosen && type === 'ANSWER') chosen = { action: action, category: CATEGORIES.PROMPT_CHOICE, privateOptions: isPrivatePrompt(before.prompt), label: isPrivatePrompt(before.prompt) ? 'PRIVATE DECISION' : 'PUBLIC CHOICE' };
    if (!chosen && (type === 'ACK' || type === 'ACK_BANNER' || type === 'ACK_ELIM')) chosen = { action: action, category: CATEGORIES.ACKNOWLEDGMENT, label: 'CONTINUE' };
    if (!chosen) chosen = { action: action, category: category, label: 'OTHER ACTION' };
    category = chosen.category || category;
    var referenceEval = referenceEvaluation(evaluated);
    var reference = referenceEval ? referenceEval.candidate : chosen;
    var chosenEval = evaluated.filter(function (e) { return signature(e.candidate) === signature(chosen); })[0] || null;
    var privateOptions = !!chosen.privateOptions || (type === 'ANSWER' && isPrivatePrompt(before.prompt));
    var scored = !!(chosenEval && chosenEval.scored && !privateOptions);
    var rating = scored ? chosenEval.score : null, referenceRating = scored && referenceEval ? referenceEval.score : null;
    var comparison = 'unscored';
    if (scored && referenceEval) {
      if (signature(chosen) === signature(reference)) comparison = 'matches_reference';
      else if (rating > referenceRating) comparison = 'better_than_reference';
      else if (rating === referenceRating) comparison = 'matches_reference_rating';
      else comparison = 'review';
    }
    var alternativeCount = candidates.filter(function (c) { return !c.privateOptions; }).length;
    var tier = tierForDelta(scored && isFinite(referenceRating) ? rating - referenceRating : null, scored, alternativeCount);
    var reason;
    if (privateOptions) reason = 'Private choice details are redacted; no rating or reference comparison is exposed.';
    else if (!scored && chosen.category === CATEGORIES.RANDOM_ROLL) reason = 'Rolling is a legal action, but the die result is random. The roll outcome is not scored as a mistake.';
    else if (!scored && chosen.category === CATEGORIES.ACKNOWLEDGMENT) reason = 'This is a resolution action, not a strategic move; it is not rated.';
    else if (!scored) reason = 'This action could not be compared reliably with the reference policy; it is left unscored.';
    else if (comparison === 'matches_reference') reason = 'Chosen action fits the transparent review policy; use the scenario note to see why.';
    else if (comparison === 'matches_reference_rating') reason = 'Chosen action is a different legal line with the same review signal; compare the public consequences.';
    else if (comparison === 'better_than_reference') reason = 'Chosen action created a useful public position; name the cue that made it work.';
    else reason = 'Review this decision against the visible situation; the rating is only a review signal, not a certain mistake.';
    var cardId = chosen.cardId || (action.type === 'PLAY_CARD' && player(before, pid) ? (player(before, pid).hand.filter(function (c) { return c.uid === action.uid; })[0] || {}).id : null);
    var manualValue = action.type === 'ROLL' && action.value != null && action.value !== '' ? Number(action.value) : null;
    var logs = newLogs(before, after), logN = null, cites = [];
    if (!privateOptions) {
      if (action.type === 'ROLL') {
        var roll = freshMilestones(before, after).filter(function (m) { return m.type === 'roll' && samePid(m.pid, pid); }).pop();
        if (roll) { logN = number(roll.n, null); cites = [logN]; }
      } else if (logs.length) {
        logN = number(logs[logs.length - 1].n, null);
        cites = logs.slice(-2).map(function (l) { return number(l.n, 0); }).filter(function (n) { return n > 0; });
      }
    }
    var eventTags = tagsFor(before, chosen);
    var scenarioWhy = scenarioWhyForAction(before, after, chosen, comparison, eventTags, cardId);
    var event = { actionType: type || 'OTHER', pid: pid, seat: pid, category: category,
      chosen: moveView(chosen, false), referenceMove: moveView(reference, true),
      rating: rating, referenceRating: referenceRating, ratingDelta: scored && referenceRating != null ? rating - referenceRating : null,
      comparison: comparison, scored: scored, privateOptions: privateOptions,
      tier: tier, tierLabel: tierLabel(tier), tierReason: tierReason(tier), alternativeCount: alternativeCount,
      tags: eventTags, cardId: safeCardId(cardId), manualValue: manualValue, why: scenarioWhy,
      promptOp: !privateOptions && before.prompt && before.prompt.data ? safePromptOp(before.prompt.data.op) : null,
      logN: logN, cites: cites, reason: reason };
    return sanitizeEvent(event, { detailed: true });
  }

  function handleUndo(session, before) {
    var index = -1;
    for (var i = (session.checkpoints || []).length - 1; i >= 0; i--) {
      if (number(session.checkpoints[i].afterVersion, -1) === number(before.version, -2)) { index = i; break; }
    }
    if (index >= 0) {
      var point = session.checkpoints[index];
      session.events = session.events.slice(0, point.eventsLength);
      session.checkpoints = session.checkpoints.slice(0, index + 1);
      session.rebuilt = false;
    } else {
      // Without a matching checkpoint, retaining events could attribute an
      // undone action to the wrong state.  Start a clean, explicitly marked
      // analysis rather than guessing.
      session.events = []; session.checkpoints = []; session.rebuilt = true;
    }
    session.archived = false;
    return { undo: true };
  }

  function recordAction(session, before, after, action) {
    if (!session || !before || !after || !action || !action.type) return null;
    action = action || {};
    if (!Array.isArray(session.events)) session.events = [];
    if (!Array.isArray(session.checkpoints)) session.checkpoints = [];
    if (action.type === 'OBSERVE') return null;
    before = engineSnapshot(before);
    if (action.type === 'UNDO') return handleUndo(session, before);
    var pid = actionPid(before, action);
    var candidates = legalCandidates(before, pid, { manualOverride: action.value != null && action.value !== '' });
    if (!validAction(before, after, action, pid, candidates)) return null;
    var evaluated = candidates.map(function (candidate) { return evaluateCandidate(before, candidate, pid); });
    var event = makeEvent(before, after, action, pid, candidates, evaluated);
    if (!event) return null;
    if (!Array.isArray(session.events)) session.events = [];
    if (!Array.isArray(session.checkpoints)) session.checkpoints = [];
    session.checkpoints.push({ beforeVersion: number(before.version, 0), afterVersion: number(after.version, 0),
      eventsLength: session.events.length });
    if (session.checkpoints.length > 40) session.checkpoints.shift();
    session.events.push(event);
    if (session.events.length > MAX_EVENTS) {
      session.events = session.events.slice(-MAX_EVENTS);
      session.truncated = true;
    }
    session.archived = false;
    return event;
  }

  function resultFor(state) {
    var winner = state && state.winner != null ? Number(state.winner) : null;
    var w = player(state, winner), reason = String(state && state.endReason || ''), path = 'in progress';
    if (state && state.roomClosed) path = 'closed room';
    else if (state && state.gameover && !w) path = /vc20/i.test(reason) ? 'no winner (VC20)' : 'no winner';
    else if (w && (w.seq === 3 || /3 → 7 → 13/.test(reason))) path = '3 → 7 → 13';
    else if (w && /gc10/i.test(reason)) path = 'GC10 card win';
    else if (w && /vc34|vc35/i.test(reason)) path = 'VC34 + VC35 card win';
    else if (w && /last player standing/i.test(reason)) path = 'last player standing';
    else if (w && /tile 100|gc15|gc21/i.test(reason)) path = 'tile 100';
    else if (w && /eliminat|tile −9|landed on/i.test(reason)) path = 'elimination';
    else if (state && state.gameover) path = 'game over';
    return { winner: winner, winnerName: w ? safeName(w.name, winner) : null, reason: reason,
      path: path, headline: state && state.roomClosed ? 'ROOM CLOSED' : (!state || !state.gameover ? 'MATCH IN PROGRESS' : (w ? w.name + ' WINS' : 'NO ONE WINS')) };
  }

  function strategyFor(events) {
    var scored = events.filter(function (e) { return e.scored; });
    if (!scored.length) return { key: 'insufficient', title: 'Insufficient scored decisions',
      text: 'No reliable reference comparison is available yet. Random rolls, private choices, and resolutions are not ranked as mistakes.' };
    var counts = {}, reviews = 0, matches = 0, cards = 0, holds = 0;
    scored.forEach(function (e) {
      (e.tags || []).forEach(function (tag) { counts[tag] = (counts[tag] || 0) + 1; });
      if (e.comparison === 'review') reviews++;
      if (e.comparison === 'matches_reference' || e.comparison === 'matches_reference_rating' || e.comparison === 'better_than_reference') matches++;
      if (e.category === CATEGORIES.CARD_PLAY) cards++;
      if (e.category === CATEGORIES.HOLD_TURN) holds++;
    });
    var key = 'balanced', title = 'Mixed decision pattern', text = 'The recorded decisions contain a mixture of board, card, and turn choices. Review the individual comparisons rather than inferring a fixed playing style.';
    function pick(candidateKey, candidateTitle, candidateText, threshold) {
      if ((counts[candidateKey] || 0) >= (threshold || 1) && counts[candidateKey] >= 2) { key = candidateKey; title = candidateTitle; text = candidateText; return true; }
      return false;
    }
    if (pick('exact_finish', 'Exact-finish pattern', 'Observable play includes repeated exact-finish or sequence opportunities. Hypothesis: exact-finish planning may be a useful review focus; this does not describe private intent.', 2)) {
      // selected
    } else if (pick('nemo_recovery', 'Point Nemo pattern', 'Observable play includes repeated Point Nemo recovery decisions. Hypothesis: recovery planning may be worth practicing; board luck and table rulings remain relevant.', 2)) {
      // selected
    } else if (pick('card_timing', 'Card-timing pattern', 'Observable play includes repeated card-play decisions. Hypothesis: card timing may be a useful review focus; this is a behavioral hypothesis, not a claim about private knowledge.', 2)) {
      // selected
    } else if (reviews > matches && holds > cards) {
      key = 'cautious_hold_pattern'; title = 'Hold-turn review pattern';
      text = 'More hold-turn decisions were marked for review than reference matches. Hypothesis: a more cautious card-holding pattern is possible; this is not a psychological diagnosis.';
    } else if (cards > holds && matches >= cards * 0.5) {
      key = 'active_card_pattern'; title = 'Active card-play pattern';
      text = 'The recorded choices show more card plays than hold-turn decisions. Hypothesis: a more active card-play pattern is possible; card outcomes and randomness limit interpretation.';
    }
    return { key: key, title: title, text: text };
  }

  function summarize(state, session) {
    if (!state) return null;
    var events = (session && Array.isArray(session.events) ? session.events : []).map(function (e) { return sanitizeEvent(e, { detailed: true }); }).filter(function (e) { return !!e; });
    var categories = {}, tiers = cleanTierCounts({});
    Object.keys(CATEGORIES).forEach(function (k) { categories[CATEGORIES[k]] = 0; });
    events.forEach(function (e) {
      categories[e.category] = (categories[e.category] || 0) + 1;
      if (tiers[e.tier] != null) tiers[e.tier]++;
    });
    var players = (state.players || []).map(function (p, i) {
      var mine = events.filter(function (e) { return samePid(e.pid, i); });
      var scored = mine.filter(function (e) { return e.scored; });
      var average = scored.length ? scored.reduce(function (sum, e) { return sum + Number(e.rating); }, 0) / scored.length : null;
      var matches = scored.filter(function (e) { return e.comparison === 'matches_reference' || e.comparison === 'matches_reference_rating' || e.comparison === 'better_than_reference'; }).length;
      var reviews = scored.filter(function (e) { return e.comparison === 'review'; }).length;
      var tierCounts = cleanTierCounts({});
      mine.forEach(function (e) { if (tierCounts[e.tier] != null) tierCounts[e.tier]++; });
      var strategy = strategyFor(mine);
      return { seat: i, name: safeName(p.name, i), tile: number(p.tile, 0), alive: p.alive !== false,
        seq: number(p.seq, 0), winner: samePid(state.winner, i), scoredMoves: scored.length,
        unscoredMoves: mine.length - scored.length, rating: average == null ? null : Math.round(average),
        averageRating: average == null ? null : Math.round(average * 10) / 10,
        referenceMatches: matches, reviewMoves: reviews, tierCounts: tierCounts, strategy: strategy,
        behavioralHypothesis: strategy.text,
        confidence: scored.length < 3 ? 'insufficient' : (scored.length < 8 ? 'low' : 'moderate') };
    });
    var ranked = players.filter(function (p) { return p.scoredMoves > 0 && p.rating != null; }).sort(function (a, b) {
      return (b.averageRating - a.averageRating) || (b.referenceMatches - a.referenceMatches) ||
        (b.scoredMoves - a.scoredMoves) || (a.seat - b.seat);
    });
    var rankings = ranked.map(function (p, i) { return Object.assign({ rank: i + 1 }, p); });
    return { gameId: session && session.gameId ? String(session.gameId) : '', completedAt: state.gameover ? Date.now() : 0,
      configKey: configKey(state), config: { exactFinish: !state.cfg || state.cfg.exactFinish !== false,
        sequenceWin: !state.cfg || state.cfg.sequenceWin !== false, manualDice: !!(state.cfg && state.cfg.manualDice), online: !!(state.cfg && state.cfg.online) },
      result: resultFor(state), rounds: number(state.round, 1), turns: number(state.turnCount, 0),
      players: players, rankings: rankings, moves: events, categories: categories, tiers: tiers,
      method: { source: 'engine actions and observable match state', reference: 'transparent heuristic reference policy', moveTiers: tierMethod(),
        ratingScale: '0–100 relative heuristic score; not a win probability', optimalPlay: false,
        randomRolls: 'unscored as mistakes', privateChoices: 'redacted and unscored',
        rankings: 'average rating among scored decisions; unranked players have no scored decisions',
        behavioralHypotheses: 'observed patterns only; not claims about private knowledge or personality',
        rebuilt: !!(session && session.rebuilt), truncated: !!(session && session.truncated) } };
  }

  function publicPlayer(p) {
    return { seat: Number(p.seat), name: safeName(p.name, p.seat), tile: number(p.tile, 0), alive: !!p.alive,
      seq: number(p.seq, 0), winner: !!p.winner, scoredMoves: number(p.scoredMoves, 0), unscoredMoves: number(p.unscoredMoves, 0),
      rating: p.rating == null ? null : number(p.rating, 0), averageRating: p.averageRating == null ? null : number(p.averageRating, 0),
      referenceMatches: number(p.referenceMatches, 0), reviewMoves: number(p.reviewMoves, 0),
      tierCounts: cleanTierCounts(p.tierCounts),
      strategy: p.strategy ? { key: String(p.strategy.key || 'balanced'), title: String(p.strategy.title || 'Mixed decision pattern'),
        text: String(p.strategy.text || '') } : null,
      behavioralHypothesis: String(p.behavioralHypothesis || ''), confidence: String(p.confidence || 'insufficient') };
  }

  function publicSummary(summary, options) {
    options = options || {};
    if (!summary) return null;
    var seat = options.seat == null ? null : Number(options.seat);
    var moves = (Array.isArray(summary.moves) ? summary.moves : []).map(function (e) { return sanitizeEvent(e, { detailed: false }); }).filter(function (e) { return !!e; });
    if (!options.allMoves) {
      if (seat != null && isFinite(seat)) moves = moves.filter(function (e) { return samePid(e.pid, seat); });
      else moves = [];
    }
    var players = (Array.isArray(summary.players) ? summary.players : []).map(publicPlayer);
    var rankings = (Array.isArray(summary.rankings) ? summary.rankings : []).map(function (p) { return Object.assign({ rank: number(p.rank, 0) }, publicPlayer(p)); });
    return { gameId: String(summary.gameId || ''), completedAt: number(summary.completedAt, 0),
      configKey: String(summary.configKey || ''), config: { exactFinish: !summary.config || summary.config.exactFinish !== false,
        sequenceWin: !summary.config || summary.config.sequenceWin !== false, manualDice: !!(summary.config && summary.config.manualDice),
        online: !!(summary.config && summary.config.online) },
      result: summary.result ? { winner: summary.result.winner == null ? null : Number(summary.result.winner),
        winnerName: summary.result.winnerName == null ? null : String(summary.result.winnerName), reason: String(summary.result.reason || ''),
        path: String(summary.result.path || 'game over'), headline: String(summary.result.headline || '') } : null,
      rounds: number(summary.rounds, 0), turns: number(summary.turns, 0), players: players, rankings: rankings,
      tiers: cleanTierCounts(summary.tiers),
      moves: moves.slice(-100), method: { source: 'observable engine actions', reference: 'transparent heuristic reference policy', moveTiers: tierMethod(),
        ratingScale: '0–100 relative heuristic score; not a win probability', optimalPlay: false,
        randomRolls: 'unscored as mistakes', privateChoices: 'redacted and unscored',
        rankings: 'average rating among scored decisions; unranked players have no scored decisions',
        behavioralHypotheses: 'observed patterns only; not claims about private knowledge or personality',
        rebuilt: !!(summary.method && summary.method.rebuilt), truncated: !!(summary.method && summary.method.truncated) } };
  }

  function preview(state, seat) {
    seat = Number(seat);
    var candidates = legalCandidates(state, seat), evaluated = candidates.map(function (c) { return evaluateCandidate(state, c, seat); });
    var reference = referenceEvaluation(evaluated);
    var alternativeCount = candidates.filter(function (c) { return !c.privateOptions; }).length;
    var referenceScore = reference && reference.scored ? reference.score : null;
    var referenceTier = reference && reference.scored ? tierForDelta(0, true, alternativeCount) : TIERS.UNSCORED;
    return { seat: seat, referenceMove: reference ? moveView(reference.candidate, true) : null,
      referenceRating: referenceScore, referenceTier: referenceTier, referenceTierLabel: tierLabel(referenceTier),
      moves: evaluated.map(function (e) {
        var c = e.candidate, a = c.action || {};
        var tier = tierForDelta(e.scored && referenceScore != null ? e.score - referenceScore : null, e.scored, alternativeCount);
        var previewWhy = c.privateOptions ? 'Private choice details are redacted; no rating or scenario comparison is exposed.' :
          scenarioWhyForAction(state, null, c, 'review', tagsFor(state, c), c.cardId);
        return { actionType: safeActionType(a.type) || 'OTHER', category: c.category,
          label: c.privateOptions ? 'PRIVATE DECISION' : String(c.label || genericLabel(c.category, a.type, c.cardId, a.value)).slice(0, 80),
          rating: e.scored ? e.score : null, scored: e.scored, privateOptions: !!c.privateOptions,
          tier: tier, tierLabel: tierLabel(tier), tierReason: tierReason(tier), why: previewWhy,
          alternativeCount: c.privateOptions ? null : alternativeCount,
          cardId: c.category === CATEGORIES.CARD_PLAY ? safeCardId(c.cardId) : null,
          manualValue: a.type === 'ROLL' && a.value != null ? Number(a.value) : null };
      }),
      method: { reference: 'transparent heuristic reference policy', optimalPlay: false, moveTiers: tierMethod(),
        randomRolls: 'unscored as mistakes', privateChoices: 'redacted and unscored' } };
  }

  function normalizeSession(session) {
    if (!session) return null;
    var events = (Array.isArray(session.events) ? session.events : []).map(function (e) { return sanitizeEvent(e, { detailed: false }); }).filter(function (e) { return !!e; }).slice(-MAX_EVENTS);
    return { gameId: String(session.gameId || makeId()), configKey: String(session.configKey || ''),
      events: events, createdAt: number(session.createdAt, Date.now()), rebuilt: !!session.rebuilt,
      truncated: !!session.truncated, archived: !!session.archived };
  }

  function roomPayload(session, state, seat) {
    if (!session) return { enabled: false };
    var summary = summarize(state, session);
    return { enabled: true, summary: publicSummary(summary, { seat: seat, includeMoves: true }),
      preview: preview(state, seat) };
  }

  return { CATEGORIES: CATEGORIES, TIERS: TIERS, TIER_LABELS: TIER_LABELS, TIER_THRESHOLDS: TIER_THRESHOLDS,
    SESSION_KEY: SESSION_KEY, MAX_EVENTS: MAX_EVENTS, tierForDelta: tierForDelta, tierMethod: tierMethod,
    makeId: makeId, configKey: configKey, capture: capture, createSession: createSession,
    legalCandidates: legalCandidates, evaluateState: evaluateState, recordAction: recordAction,
    summarize: summarize, publicSummary: publicSummary, normalizeSession: normalizeSession,
    preview: preview, roomPayload: roomPayload, sanitizeEvent: sanitizeEvent, isPrivatePrompt: isPrivatePrompt,
    scenarioWhyFromEvent: scenarioWhyFromEvent, scenarioWhyForAction: scenarioWhyForAction };
});
