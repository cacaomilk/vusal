'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var Engine = require('../engine.js');
var MatchFirst = require('../match_first_tutorial.js');
var Dialogue = require('../tutor_dialogue.js');

function timers() {
  var now = 0, nextId = 0, pending = new Map();
  var window = {
    performance: { now: function () { return now; } },
    setTimeout: function (fn, delay) {
      var id = ++nextId;
      pending.set(id, { fn: fn, at: now + Math.max(0, Number(delay) || 0) });
      return id;
    },
    clearTimeout: function (id) { pending.delete(id); },
    matchMedia: function () { return { matches: false }; }
  };
  return {
    window: window,
    advance: function (ms) { now += ms; },
    pendingDelays: function () {
      return Array.from(pending.values()).map(function (entry) { return entry.at - now; });
    },
    runNext: function () {
      var entry = Array.from(pending.entries()).sort(function (a, b) { return a[1].at - b[1].at; })[0];
      assert.ok(entry, 'expected a scheduled typewriter tick');
      now = Math.max(now, entry[1].at);
      pending.delete(entry[0]);
      entry[1].fn();
    }
  };
}

function classList() {
  var values = new Set();
  return {
    add: function () { Array.from(arguments).forEach(function (x) { values.add(x); }); },
    remove: function () { Array.from(arguments).forEach(function (x) { values.delete(x); }); },
    contains: function (x) { return values.has(x); },
    toggle: function (x, force) { if (force) values.add(x); else values.delete(x); }
  };
}

function node() {
  return {
    textContent: '', innerHTML: '', hidden: false, classList: classList(),
    offsetWidth: 1, focus: function () {}, setAttribute: function () {},
    removeAttribute: function () {}
  };
}

function matchController(clock, audio) {
  var subtitle = node(), line = node(), subtext = node(), next = node(), sound = node();
  subtitle.querySelector = function (selector) {
    return selector === '.mt-line' ? line : selector === '.mt-subtext' ? subtext :
      selector === '[data-mt-next]' ? next : selector === '[data-mt-sound]' ? sound : null;
  };
  var root = node();
  root.querySelector = function (selector) { return selector === '.mt-subtitle' ? subtitle : null; };
  var controller = Object.create(MatchFirst.Controller.prototype);
  Object.assign(controller, {
    root: root, document: { querySelectorAll: function () { return []; } }, window: clock.window,
    currentSequence: { key: 'test', trigger: 'match_start', index: 0, candidate: {}, beats: [
      { text: 'Audio paced line', audio: 'line.mp3', subtext: '' },
      { text: 'Next line', audio: '', subtext: '' }
    ] },
    panelMode: null, pending: [], soundEnabled: true,
    player: {
      current: audio,
      play: function () { this.current = audio; return true; },
      stop: function () { this.current = null; },
      setSoundEnabled: function () {}
    },
    prefersReducedMotion: function () { return false; },
    animate: function () {}, animationFor: function () { return { selectors: [] }; }, onAnimate: function () {}
  });
  return { controller: controller, line: line };
}

function dialogueController(clock, audio) {
  var text = node(), options = node(), next = node(), hint = node(), sound = node(), root = node();
  root.contains = function () { return false; };
  root.addEventListener = function () {};
  root.querySelector = function (selector) {
    return selector === '.tutor-dialogue-text' ? text : selector === '.tutor-dialogue-options' ? options :
      selector === '[data-dialogue-next]' ? next : selector === '.tutor-dialogue-hint' ? hint :
      selector === '[data-dialogue-sound]' ? sound : null;
  };
  var document = {
    body: { classList: classList() }, activeElement: null,
    getElementById: function () { return root; }, addEventListener: function () {}
  };
  clock.window.Audio = function () { return audio; };
  var controller = Dialogue.create({ document: document, window: clock.window, root: root });
  return { controller: controller, text: text };
}

function recapController(clock, audio) {
  var backdrop = node(), container = node(), next = node(), paragraphs = [], panel = node();
  Object.defineProperty(panel, 'innerHTML', {
    get: function () { return this.html || ''; },
    set: function (html) {
      this.html = html;
      paragraphs.length = 0;
      var pattern = /<p data-recap-paragraph="(\d+)"><\/p>/g, match;
      while ((match = pattern.exec(html))) {
        var paragraph = node();
        paragraph.index = Number(match[1]);
        paragraphs.push(paragraph);
      }
    }
  });
  panel.querySelector = function (selector) {
    return selector === '[data-mt-recap-text]' ? container : selector === '[data-mt-next]' ? next : null;
  };
  panel.querySelectorAll = function (selector) { return selector === '[data-recap-paragraph]' ? paragraphs : []; };
  var root = node();
  root.querySelector = function (selector) {
    return selector === '.mt-panel-backdrop' ? backdrop : selector === '.mt-panel' ? panel : null;
  };
  var controller = Object.create(MatchFirst.Controller.prototype);
  Object.assign(controller, {
    root: root, window: clock.window, panelMode: 'recap', recapIndex: 0, seat: 0, soundEnabled: true,
    player: {
      current: audio,
      play: function (filename, options) { this.options = options; this.current = audio; return true; },
      stop: function () { this.current = null; }
    },
    animate: function () {}, prefersReducedMotion: function () { return false; }, onClose: function () {}
  });
  return { controller: controller, paragraphs: paragraphs };
}

function frozenAudio() {
  return { currentTime: 1, duration: 4, paused: false, pause: function () { this.paused = true; }, play: function () { this.paused = false; return Promise.resolve(); } };
}

function runUntilDone(clock, controller, isTyping) {
  for (var i = 0; i < 50 && isTyping(); i++) {
    clock.advance(100);
    clock.runNext();
  }
}

test('roll snapshots retain a public origin for real pawn animation', function () {
  var state = Engine.newGame({ players: 2, names: ['Learner', 'Bot'], practiceBot: true, manualDice: true });
  state = Engine.apply(state, { type: 'START' });
  state.players[0].tile = 10;
  state = Engine.apply(state, { type: 'ROLL', seat: 0, value: 2 });
  var snapshot = MatchFirst.snapshot(state, 0, true);
  var roll = snapshot.signals.find(function (signal) { return signal.kind === 'roll' && signal.from === 10; });
  assert.ok(roll, 'roll origin should be retained');
  var controller = Object.create(MatchFirst.Controller.prototype);
  controller.seat = 0;
  controller.lastSnapshot = snapshot;
  var animation = controller.animationFor('first_roll', { signal: roll, after: snapshot });
  assert.equal(animation.trigger, 'first_roll');
  assert.equal(animation.fromTile, 10);
  assert.equal(animation.tile, 12);
  var evenDraw = controller.animationFor('first_even_tile_draw', { signal: { kind: 'draw', pid: 0 }, after: snapshot });
  assert.equal(evenDraw.trigger, 'first_even_tile_draw', 'special tile highlights need the trigger');
});

test('advancing audio remains the typewriter clock', function () {
  var clock = timers(), audio = frozenAudio();
  audio.currentTime = 0;
  var fixture = matchController(clock, audio);
  fixture.controller.showBeat();
  clock.runNext();
  audio.currentTime = 1;
  clock.runNext();
  assert.ok(fixture.line.textContent.length > 1);
  assert.ok(fixture.line.textContent.length < 'Audio paced line'.length);
  audio.currentTime = 4;
  clock.runNext();
  assert.equal(fixture.line.textContent, 'Audio paced line');
  assert.equal(fixture.controller.typing, false);
  assert.equal(fixture.controller.typeAudioStalled, false);
});

test('completed match lines stay readable before automatic advance', function () {
  var clock = timers(), audio = frozenAudio();
  audio.currentTime = 4;
  var fixture = matchController(clock, audio);
  fixture.controller.showBeat();
  clock.runNext();
  assert.equal(fixture.line.textContent, 'Audio paced line');
  assert.equal(fixture.controller.currentSequence.index, 0);
  assert.deepEqual(clock.pendingDelays(), [1400], 'the full line needs a readable hold');
  clock.runNext();
  assert.equal(fixture.controller.currentSequence.index, 1, 'NEXT still advances after the hold');
});

test('match subtitle leaves a frozen non-zero audio clock', function () {
  var clock = timers(), audio = frozenAudio();
  var fixture = matchController(clock, audio);
  fixture.controller.showBeat();
  clock.runNext();
  assert.ok(fixture.line.textContent.length > 0);
  assert.ok(fixture.line.textContent.length < 'Audio paced line'.length);
  runUntilDone(clock, fixture.controller, function () { return fixture.controller.typing; });
  assert.equal(fixture.controller.typing, false);
  assert.equal(fixture.line.textContent, 'Audio paced line');
  assert.equal(fixture.controller.typeAudioStalled, true);
});

test('Rules Recap leaves a frozen non-zero audio clock and can advance', function () {
  var clock = timers(), audio = frozenAudio();
  var fixture = recapController(clock, audio);
  fixture.controller.recapFullText = 'Rules recap text that must finish even when audio freezes.';
  fixture.controller.recapParagraphs = [{ text: fixture.controller.recapFullText, start: 0 }];
  fixture.controller.root.querySelector('.mt-panel').innerHTML = '<p data-recap-paragraph="0"></p>';
  fixture.controller.startRecapTypewriter(audio);
  clock.runNext();
  assert.ok(fixture.paragraphs[0].innerHTML.length > 0);
  assert.ok(fixture.paragraphs[0].innerHTML.length < fixture.controller.recapFullText.length);
  runUntilDone(clock, fixture.controller, function () { return fixture.controller.typing; });
  assert.equal(fixture.controller.typing, false);
  assert.equal(fixture.paragraphs[0].innerHTML, fixture.controller.recapFullText);
  assert.equal(fixture.controller.typeAudioStalled, true);
});

test('onboarding dialogue leaves a frozen non-zero audio clock', function () {
  var clock = timers(), audio = frozenAudio();
  var fixture = dialogueController(clock, audio);
  fixture.controller.start([{ id: 'line', text: 'Audio paced line', audio: 'line.mp3' }], {});
  clock.runNext();
  assert.ok(fixture.text.textContent.length > 0);
  assert.ok(fixture.text.textContent.length < 'Audio paced line'.length);
  runUntilDone(clock, fixture.controller, function () { return fixture.controller.typing; });
  assert.equal(fixture.controller.typing, false);
  assert.equal(fixture.text.textContent, 'Audio paced line');
  assert.equal(fixture.controller.typeAudioStalled, true);
  fixture.controller.replay();
  assert.equal(fixture.controller.typeAudioStalled, false, 'replay must start a fresh audio clock');
  runUntilDone(clock, fixture.controller, function () { return fixture.controller.typing; });
  assert.equal(fixture.controller.typing, false);
});

test('tutor reduced-motion class is honored by match overlays', function () {
  var controller = Object.create(MatchFirst.Controller.prototype);
  controller.document = { body: { classList: classList() } };
  controller.window = { matchMedia: function () { return { matches: false }; } };
  controller.document.body.classList.add('tutor-reduced-motion');
  assert.equal(controller.prefersReducedMotion(), true);
});

test('manifest animation metadata drives real pawn, tile, and die effects', function () {
  var state = Engine.newGame({ players: 2, names: ['Learner', 'Bot'], practiceBot: true, manualDice: true });
  state = Engine.apply(state, { type: 'START' });
  state.players[0].tile = 10;
  state = Engine.apply(state, { type: 'ROLL', seat: 0, value: 2 });
  var snapshot = MatchFirst.snapshot(state, 0, true);
  var roll = snapshot.signals.find(function (signal) { return signal.kind === 'roll' && signal.from === 10; });
  var row = MatchFirst.MATCH_BEATS.find(function (item) { return item.id === 'mt_roll_first'; });
  var controller = Object.create(MatchFirst.Controller.prototype);
  controller.seat = 0;
  controller.lastSnapshot = snapshot;
  var animation = controller.animationFor('first_roll', { signal: roll, after: snapshot }, row);
  assert.deepEqual(animation.effects, ['visual-novel-subtitle', 'dice-roll', 'pawn-glide', 'tile-glow']);
  ['mt-fx-die-roll', 'mt-fx-pawn-glide', 'mt-fx-tile-glow'].forEach(function (className) {
    assert.ok(animation.selectors.some(function (item) { return item.className === className; }), className + ' should be wired');
  });
  var startRow = MatchFirst.MATCH_BEATS.find(function (item) { return item.id === 'mt_match_start_03'; });
  var start = controller.animationFor('match_start', { signal: {}, after: snapshot }, startRow);
  assert.ok(start.effects.indexOf('camera-zoom-player-pawn') >= 0);
  assert.ok(start.selectors.some(function (item) { return item.className === 'mt-fx-camera-zoom'; }));
});

test('recap fallback uses public tile targets when no pawn tile is available', function () {
  var controller = Object.create(MatchFirst.Controller.prototype);
  controller.seat = 0;
  controller.lastSnapshot = { players: [], winner: null };
  var boardRecap = controller.recapAnimation(1);
  Object.keys(Engine.SNAKES).forEach(function (tile) {
    assert.ok(boardRecap.selectors.some(function (item) {
      return item.selector === '#board [data-tile="' + Number(tile) + '"]' && item.className === 'mt-fx-snake-trail';
    }), 'snake tile ' + tile + ' should be targeted');
  });
  Object.keys(Engine.LADDERS).forEach(function (tile) {
    assert.ok(boardRecap.selectors.some(function (item) {
      return item.selector === '#board [data-tile="' + Number(tile) + '"]' && item.className === 'mt-fx-ladder-glow';
    }), 'ladder tile ' + tile + ' should be targeted');
  });
  assert.equal(boardRecap.selectors.some(function (item) {
    return item.selector === '#board' && /mt-fx-(snake-trail|ladder-glow)/.test(item.className);
  }), false, 'the recap must not substitute a board-wide tile effect');
  var rollRecap = controller.recapAnimation(0);
  assert.ok(rollRecap.selectors.some(function (item) {
    return item.selector === '#board .tile.here' && item.className === 'mt-fx-tile-glow';
  }));
  var ordinary = controller.animationFor('first_roll', { signal: { kind: 'roll', pid: 0 }, after: controller.lastSnapshot },
    MatchFirst.MATCH_BEATS.find(function (item) { return item.id === 'mt_roll_first'; }));
  assert.equal(ordinary.selectors.some(function (item) { return item.className === 'mt-fx-tile-glow'; }), false,
    'an ordinary event without tile data must fail closed');
});

test('robot caption is contained by the illustration view box', function () {
  var html = Dialogue.illustrationHtml('portrait');
  assert.ok(html.indexOf('viewBox="0 0 320 140"') >= 0);
  assert.ok(html.indexOf('y="128"') >= 0);
  assert.ok(html.indexOf('viewBox="0 0 320 120"') < 0, 'the caption must not be clipped by the old view box');
});

test('reduced motion suppresses match effect classes', function () {
  var controller = Object.create(MatchFirst.Controller.prototype);
  var element = node();
  controller.document = { querySelectorAll: function () { return [element]; } };
  controller.window = { clearTimeout: function () {} };
  controller.animatedElements = [];
  controller.prefersReducedMotion = function () { return true; };
  controller.onAnimate = function () { throw new Error('motion callback should not run'); };
  controller.animate({ selectors: [{ selector: '#board', className: 'mt-fx-match-enter' }] });
  assert.equal(element.classList.contains('mt-fx-match-enter'), false);
  assert.equal(controller.animatedElements.length, 0);
});

test('even-tile effects exclude odd and Point Nemo tiles', function () {
  var clock = timers(), values = [1, 2, 3, 4, 0, -2, -9, 100];
  var tiles = values.map(function (value) {
    var element = node();
    element.getAttribute = function (name) { return name === 'data-tile' ? String(value) : null; };
    if (value <= 0) element.classList.add('nemo');
    return element;
  });
  var controller = Object.create(MatchFirst.Controller.prototype);
  controller.document = { querySelectorAll: function (selector) { return selector === '#board .tile' ? tiles : []; } };
  controller.window = clock.window;
  controller.animatedElements = [];
  controller.prefersReducedMotion = function () { return false; };
  controller.onAnimate = function () {};
  controller.animate({ trigger: 'first_even_tile_draw', selectors: [
    { selector: '#board .tile', className: 'mt-fx-even-highlight' },
    { selector: '#board .tile', className: 'mt-even-highlight' }
  ] });
  tiles.forEach(function (element, index) {
    var expected = values[index] > 0 && values[index] % 2 === 0;
    assert.equal(element.classList.contains('mt-fx-even-highlight'), expected, 'tile ' + values[index] + ' fx highlight');
    assert.equal(element.classList.contains('mt-even-highlight'), expected, 'tile ' + values[index] + ' legacy highlight');
  });
  assert.deepEqual(clock.pendingDelays(), [], 'card-draw highlights belong to the dialogue beat');
  controller.clearAnimation();
});

test('card-draw recap lights every positive even tile outside Point Nemo', function () {
  var clock = timers(), values = [1, 2, 3, 4, 0, -2, -9, 100];
  var tiles = values.map(function (value) {
    var element = node();
    element.getAttribute = function (name) { return name === 'data-tile' ? String(value) : null; };
    if (value <= 0) element.classList.add('nemo');
    return element;
  });
  var controller = Object.create(MatchFirst.Controller.prototype);
  controller.seat = 0;
  controller.lastSnapshot = { players: [], winner: null };
  var animation = controller.recapAnimation(2);
  assert.ok(animation.effects.indexOf('highlight-non-nemo-even-tiles') >= 0);
  assert.ok(animation.selectors.some(function (item) {
    return item.selector === '#board .tile' && item.className === 'mt-fx-even-highlight';
  }));
  Object.assign(controller, {
    document: { querySelectorAll: function (selector) { return selector === '#board .tile' ? tiles : []; } },
    window: clock.window, animatedElements: [], currentAnimation: null, animationHold: false,
    prefersReducedMotion: function () { return false; }, onAnimate: function () {}
  });
  controller.animate(animation);
  tiles.forEach(function (element, index) {
    var expected = values[index] > 0 && values[index] % 2 === 0;
    assert.equal(element.classList.contains('mt-fx-even-highlight'), expected, 'recap tile ' + values[index]);
  });
  assert.deepEqual(clock.pendingDelays(), [], 'recap highlights remain while the card-draw text is read');
  controller.clearAnimation();
});

test('a new Tutor session replays explanations while resume keeps history', function () {
  var values = {
    'vusal.matchFirst.seen.v1': JSON.stringify(['match_start_once', 'first_roll_once', 'first_card_draw_once']),
    'vusal.matchFirst.sound.v1': '0'
  };
  var storage = {
    getItem: function (key) { return Object.prototype.hasOwnProperty.call(values, key) ? values[key] : null; },
    setItem: function (key, value) { values[key] = String(value); }
  };
  var controller = MatchFirst.create({
    document: null,
    root: null,
    window: { localStorage: storage, setTimeout: function () { return 1; }, clearTimeout: function () {} }
  });
  assert.equal(controller.seen.match_start_once, true);
  assert.equal(controller.soundEnabled, false);

  controller.startMatch({ active: true }, { replay: true });
  assert.deepEqual(controller.seen, {}, 'a new session must not inherit stale emitted keys');
  assert.equal(values['vusal.matchFirst.sound.v1'], '0', 'replay must preserve sound preferences');

  controller.markSeen('match_start_once');
  controller.startMatch({ active: true });
  assert.equal(controller.seen.match_start_once, true, 'resume must retain one-time history');
  assert.deepEqual(JSON.parse(values['vusal.matchFirst.seen.v1']), ['match_start_once']);
});

test('opening camera effects survive board replacement without a short cleanup timer', function () {
  var clock = timers(), first = node(), replacement = node(), current = [first];
  var controller = Object.create(MatchFirst.Controller.prototype);
  Object.assign(controller, {
    document: { querySelectorAll: function (selector) { return selector === '#board' ? current : []; } },
    window: clock.window, animatedElements: [], currentAnimation: null,
    prefersReducedMotion: function () { return false; }, onAnimate: function () {}, onClear: function () {}
  });
  var animation = { selectors: [{ selector: '#board', className: 'mt-fx-camera-zoom' }] };
  controller.animate(animation);
  assert.equal(first.classList.contains('mt-fx-camera-zoom'), true);
  assert.deepEqual(clock.pendingDelays(), [], 'the dialogue beat owns cleanup, not a 1500ms timer');
  current = [replacement];
  controller.refreshAnimation();
  assert.equal(first.classList.contains('mt-fx-camera-zoom'), false);
  assert.equal(replacement.classList.contains('mt-fx-camera-zoom'), true, 'replacement board must retain the effect');
  assert.equal(controller.currentAnimation, animation);
  controller.clearAnimation();
  assert.equal(replacement.classList.contains('mt-fx-camera-zoom'), false);
  assert.equal(controller.currentAnimation, null);
  controller.animate({ selectors: [{ selector: '#turnPanel .die', className: 'mt-fx-die-roll' }] });
  assert.deepEqual(clock.pendingDelays(), [1500], 'later gameplay effects retain bounded cleanup');
  controller.clearAnimation();
});

test('opening camera manifest includes a bright pawn tile and environment dimming', function () {
  var controller = Object.create(MatchFirst.Controller.prototype);
  controller.seat = 0;
  controller.lastSnapshot = { players: [{ i: 0, tile: 1 }], winner: null };
  var row = MatchFirst.MATCH_BEATS.find(function (item) { return item.id === 'mt_match_start_03'; });
  var animation = controller.animationFor('match_start', { signal: { pid: 0 }, after: controller.lastSnapshot }, row);
  assert.ok(animation.selectors.some(function (item) { return item.className === 'mt-fx-camera-zoom'; }));
  assert.ok(animation.selectors.some(function (item) { return item.className === 'mt-fx-pawn-focus'; }));
  assert.ok(animation.selectors.some(function (item) {
    return item.selector === '#board [data-tile="1"]' && item.className === 'mt-fx-pawn-origin';
  }), 'the focused pawn tile must remain bright while the environment dims');
  var dimRow = MatchFirst.MATCH_BEATS.find(function (item) { return item.id === 'mt_match_start_04'; });
  var dim = controller.animationFor('match_start', { signal: { pid: 0 }, after: controller.lastSnapshot }, dimRow);
  assert.ok(dim.selectors.some(function (item) { return item.className === 'mt-fx-environment-dim'; }));
  assert.ok(dim.selectors.some(function (item) { return item.className === 'mt-fx-dim'; }));
});
