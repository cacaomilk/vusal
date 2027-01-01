'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var Dialogue = require('../tutor_dialogue.js');
var Onboarding = require('../tutor_onboarding.js');

function fakeRoot() {
  var classes = new Set();
  return {
    hidden: true, innerHTML: '',
    classList: {
      add: function () { Array.prototype.forEach.call(arguments, function (x) { classes.add(x); }); },
      remove: function () { Array.prototype.forEach.call(arguments, function (x) { classes.delete(x); }); },
      toggle: function (x, force) {
        if (force === undefined ? !classes.has(x) : force) classes.add(x);
        else classes.delete(x);
      },
      contains: function (x) { return classes.has(x); }
    },
    addEventListener: function () {}, removeAttribute: function () {}, setAttribute: function () {},
    querySelector: function () { return null; }, querySelectorAll: function () { return []; }
  };
}

function makeController() {
  var root = fakeRoot();
  var document = { body: null, addEventListener: function () {}, getElementById: function () { return root; } };
  var controller = Dialogue.create({ root: root, document: document, audioDisabled: true });
  controller.settings.instantText = true;
  controller.settings.muteBleeps = true;
  // Keep the state machine real while replacing only DOM/audio rendering.
  controller.renderShell = function () {};
  controller.updateText = function () {};
  controller.renderActions = function () {};
  controller.playRecordedAudio = function () {};
  controller.stopRecordedAudio = function () {};
  controller.playClick = function () {};
  controller.beep = function () {};
  controller.focusControl = function () {};
  controller.startGamepad = function () {};
  var clock = 1000;
  controller.now = function () { clock += 1000; return clock; };
  return controller;
}

function advance(controller) {
  controller.lastAdvanceAt = -Infinity;
  controller.advance();
}
function choose(controller, value) {
  controller.lastChoiceAt = -Infinity;
  controller.choose(value);
}
function reachRetainedOffer(controller) {
  advance(controller); advance(controller); choose(controller, 'a-bit'); advance(controller);
  assert.equal(controller.current.id, 'tb_onboarding_tutorial_question');
  assert.deepEqual(controller.current.options.map(function (o) { return o.value; }), ['yes', 'no']);
}
function reachGraphOffer(controller) {
  advance(controller); advance(controller); choose(controller, 'a-bit'); advance(controller);
  assert.equal(controller.current.nodeId, 'onboarding.tutorialOffer');
  assert.deepEqual(controller.current.options.map(function (o) { return o.value; }), ['yes', 'no']);
}

test('retained onboarding offers a real refusal and does not start a match', function () {
  var controller = makeController(), done = 0, declined = 0, choice = null;
  controller.startRetainedOnboarding({
    profile: { proficiency: 3 },
    onTutorialChoice: function (value) { choice = value; },
    onDone: function () { done++; },
    onDecline: function (result) {
      declined++;
      assert.equal(result.tutorialAccepted, false);
      assert.equal(result.declined, true);
      assert.equal(result.retainedIntro, true);
    }
  });
  reachRetainedOffer(controller);
  choose(controller, 'no');
  assert.equal(controller.current.id, 'tb_onboarding_response_tutorial_no');
  assert.match(controller.current.text, /won't start the tutorial/);
  advance(controller);
  assert.equal(done, 0, 'the normal onDone path starts a Tutor match');
  assert.equal(declined, 1);
  assert.equal(choice, 'no');
  assert.equal(controller.active, false);
});

test('retained onboarding still completes when the tutorial is accepted', function () {
  var controller = makeController(), done = 0, declined = 0;
  controller.startRetainedOnboarding({
    profile: { proficiency: 3 },
    onDone: function (result) { done++; assert.equal(result.tutorialAccepted, true); },
    onDecline: function () { declined++; }
  });
  reachRetainedOffer(controller);
  choose(controller, 'yes');
  assert.equal(controller.current.id, 'tb_onboarding_response_tutorial_yes');
  advance(controller);
  assert.equal(done, 1);
  assert.equal(declined, 0);
});

test('onboarding graph refusal and not-yet both return without starting a match', function () {
  ['no', 'later'].forEach(function (choice) {
    var controller = makeController(), done = 0, declined = 0;
    controller.startOnboarding({
      profile: { proficiency: 3 },
      onDone: function () { done++; },
      onDecline: function () { declined++; }
    });
    reachGraphOffer(controller);
    if (choice === 'no') {
      choose(controller, 'no');
      assert.equal(controller.current.nodeId, 'onboarding.tutorialNo');
      advance(controller);
    } else {
      choose(controller, 'yes');
      choose(controller, 'later');
    }
    assert.equal(done, 0, choice + ' must not invoke the start-match callback');
    assert.equal(declined, 1);
    assert.equal(controller.active, false);
  });
});

test('onboarding graph acceptance still uses the normal completion callback', function () {
  var controller = makeController(), done = 0, declined = 0;
  controller.startOnboarding({
    profile: { proficiency: 3 },
    onDone: function (result) { done++; assert.equal(result.tutorialAccepted, true); },
    onDecline: function () { declined++; }
  });
  reachGraphOffer(controller);
  choose(controller, 'yes');
  choose(controller, 'go');
  assert.equal(done, 1);
  assert.equal(declined, 0);
});

test('both onboarding versions expose yes and no choices', function () {
  assert.deepEqual(Dialogue.RETAINED_TUTORIAL_OPTIONS.map(function (o) { return o.value; }), ['yes', 'no']);
  assert.deepEqual(Onboarding.TUTORIAL_OPTIONS.map(function (o) { return o.value; }), ['yes', 'no']);
  assert.equal(Onboarding.ONBOARDING_NODES['onboarding.tutorialNo'].next, 'onboarding.menu');
});
