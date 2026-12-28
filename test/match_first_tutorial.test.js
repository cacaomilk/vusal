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
