'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var Onboarding = require('../tutor_onboarding.js');
var Dialogue = require('../tutor_dialogue.js');

test('opening beats and proficiency options match the specification exactly', function () {
  assert.deepEqual(Onboarding.OPENING_BEATS.map(function (beat) { return beat.text; }), [
    "Hey, I'm Tutor Bot! Say, uh... how experienced are you?",
    'Ahem. Not like that.',
    'How much have you played VUSAL?'
  ]);
  assert.deepEqual(Onboarding.EXPERIENCE_OPTIONS.map(function (option) { return option.label; }), [
    'Not at all', 'Hardly', 'A bit', 'Quite a bit', 'I know it well'
  ]);
  assert.deepEqual(Onboarding.EXPERIENCE_OPTIONS.map(function (option) { return option.proficiency; }), [1, 2, 3, 4, 5]);
  assert.deepEqual(Onboarding.EXPERIENCE_OPTIONS.map(function (option) { return option.response; }), [
    "No worries. We'll start from the very beginning. I'll explain each bit as it comes.",
    "Okay. I'll cover the basics and keep the jargon to a minimum.",
    "Nice. I'll focus on the parts that usually trip people up.",
    "Great. I'll keep it short and point out the sharper edges.",
    "Then I'll keep this tight. Stop me if you want the deep dive."
  ]);
  assert.equal(Dialogue.EXPERIENCE_OPTIONS.length, 5);
});

test('tutorial offer and both tutorial answers exist for every proficiency', function () {
  var offer = Onboarding.ONBOARDING_NODES['onboarding.tutorialOffer'];
  assert.equal(offer.beats[0].text, 'Great! Just to check, do you want a tutorial?');
  assert.deepEqual(offer.options.map(function (option) { return option.label; }), [
    'Yes, show me the ropes', "No thanks, I've got this"
  ]);
  for (var proficiency = 1; proficiency <= 5; proficiency++) {
    var profile = Onboarding.createProfile(proficiency);
    assert.equal(profile.proficiency, proficiency);
    assert.equal(profile.settings.textSpeed, 32, 'proficiency must not change text speed');
    assert.equal(offer.options.length, 2);
    assert.equal(Onboarding.ONBOARDING_NODES['onboarding.tutorialYes'].beats[0].text,
      "Perfect. We'll play a practice match against bots. I'll pause now and then to explain. Ready?");
    assert.equal(Onboarding.ONBOARDING_NODES['onboarding.tutorialNo'].beats[0].text,
      "No problem. I'll be around if you want a hand. Have fun!");
  }
  assert.deepEqual(Onboarding.TUTORIAL_READY_OPTIONS.map(function (option) { return option.label; }), ["Let's go", 'Not yet.']);
});

test('profile stores proficiency, tutorial beat, and independent accessibility settings', function () {
  var values = {};
  var storage = {
    getItem: function (key) { return values[key] || null; },
    setItem: function (key, value) { values[key] = value; }
  };
  var saved = Onboarding.saveProfile(storage, {
    proficiency: 5, experience: 'i-know-it-well', tutorialAccepted: true,
    tutorialBeat: 'point-nemo', onboardingDone: true,
    settings: { textSpeed: 17, instantText: true, muteBleeps: true, muteClicks: false,
      reduceMotion: true, highContrast: true, fontScale: 'large' }
  });
  assert.equal(saved.proficiency, 5);
  assert.equal(saved.lessonKey, 'lesson6');
  assert.equal(saved.tutorialBeat, 'point-nemo');
  assert.equal(saved.onboardingDone, true);
  var loaded = Onboarding.loadProfile(storage);
  assert.equal(loaded.settings.textSpeed, 17);
  assert.equal(loaded.settings.instantText, true);
  assert.equal(loaded.settings.muteBleeps, true);
  assert.equal(loaded.settings.muteClicks, false);
  assert.equal(loaded.settings.reduceMotion, true);
  assert.equal(loaded.settings.fontScale, 'large');
  assert.equal(Onboarding.createProfile(1).settings.textSpeed, 32);
});

test('tutorial director supports live events, bounded fallbacks, skip, and resume', function () {
  var director = new Onboarding.TutorialDirector({ fallbackAfter: 2 });
  assert.equal(director.start().id, 'welcome');
  assert.equal(director.complete().id, 'first-roll');
  var state = { turnIndex: 0, players: [{ tile: 1, seq: 0, hand: [] }] };
  var live = director.observe({ state: state, action: { type: 'ROLL', seat: 0, value: 2 } });
  assert.equal(live.id, 'first-roll');
  assert.equal(live.live, true);
  assert.equal(director.complete().id, 'snakes-ladders');
  assert.equal(director.observe({ state: state, action: { type: 'END_TURN', seat: 0 } }), null);
  var fallback = director.observe({ state: state, action: { type: 'END_TURN', seat: 0 } });
  assert.equal(fallback.id, 'snakes-ladders');
  assert.equal(fallback.fallback, true);
  var skipped = director.skipChapter();
  assert.match(skipped.summary, /^Skipped: /);
  assert.equal(skipped.next.id, 'card-draw');
  var resumed = new Onboarding.TutorialDirector({ saved: director.toJSON() });
  assert.equal(resumed.current.id, 'card-draw');
  assert.deepEqual(resumed.skipped, ['snakes-ladders']);
});

test('all tutorial chapters have focus, illustration, and a debrief summary path', function () {
  assert.equal(Onboarding.TUTORIAL_BEATS.length, 10);
  ['board', 'dice', 'tile', 'hand', 'turn', 'nemo', 'sequence', 'endgame'].forEach(function (focus) {
    assert.equal(Onboarding.TUTORIAL_BEATS.some(function (beat) { return beat.focus === focus; }), true, focus);
  });
  var director = new Onboarding.TutorialDirector();
  director.start();
  var debrief = director.debrief();
  assert.equal(debrief.id, 'debrief');
  assert.equal(debrief.debrief, true);
  assert.ok(debrief.remaining.length > 0);
  assert.equal(director.complete(), null);
  assert.equal(director.finished, true);
});

test('every tutorial beat has a live trigger and a bounded fallback', function () {
  var triggers = {
    welcome: { matchStart: true },
    'first-roll': { action: { type: 'roll', seat: 0 } },
    'snakes-ladders': { event: { type: 'snake' } },
    'card-draw': { event: { type: 'draw' } },
    'play-hold': { event: { type: 'play_card' } },
    'opponent-turn': { action: { type: 'END_TURN', seat: 1 } },
    'point-nemo': { event: { type: 'nemo' } },
    sequence: { event: { type: 'sequence' } },
    endgame: { event: { type: 'endgame' } }
  };
  Object.keys(triggers).forEach(function (id) {
    var state = { turnIndex: 0, gameover: false, players: [{ tile: 1, seq: 0, hand: [] }] };
    var context = Object.assign({ state: state, playerSeat: 0 }, triggers[id]);
    var liveDirector = new Onboarding.TutorialDirector({ saved: { tutorialBeat: id } });
    var live = liveDirector.observe(context);
    assert.ok(live, id + ' live trigger missing');
    assert.equal(live.live, true, id + ' live flag missing');
    var fallbackDirector = new Onboarding.TutorialDirector({ fallbackAfter: 1, saved: { tutorialBeat: id } });
    var fallback = fallbackDirector.observe({ state: state, action: { type: 'END_TURN', seat: 0 }, playerSeat: 0 });
    assert.ok(fallback, id + ' fallback missing');
    assert.equal(fallback.fallback, true, id + ' fallback flag missing');
  });
});

test('proficiency maps to the required lessons and changes depth without changing speed', function () {
  var expected = ['lesson1', 'lesson1', 'lesson2', 'lesson5', 'lesson6'];
  var speeds = [];
  expected.forEach(function (lessonKey, index) {
    var proficiency = index + 1;
    var profile = Onboarding.createProfile(proficiency);
    assert.equal(profile.lessonKey, lessonKey);
    assert.equal(profile.settings.textSpeed, 32);
    speeds.push(profile.settings.textSpeed);
    var director = new Onboarding.TutorialDirector({ profile: profile });
    var beat = director.start();
    assert.equal(beat.explanationDepth, proficiency <= 2 ? 'full' : (proficiency === 3 ? 'standard' : (proficiency === 4 ? 'concise' : 'challenge')));
    assert.equal(Onboarding.tutorialTextForProfile(Onboarding.TUTORIAL_BEATS[0], proficiency), beat.text);
    assert.ok(beat.text.length > 0);
  });
  assert.deepEqual(speeds, [32, 32, 32, 32, 32]);
  var beginner = new Onboarding.TutorialDirector({ profile: Onboarding.createProfile(1) }).start();
  var advanced = new Onboarding.TutorialDirector({ profile: Onboarding.createProfile(5) }).start();
  assert.notEqual(beginner.text, advanced.text);
  assert.match(advanced.text, /Name two ways to win/);
  var advancedDirector = new Onboarding.TutorialDirector({ profile: Onboarding.createProfile(5) });
  advancedDirector.start();
  var resumedAdvanced = new Onboarding.TutorialDirector({ saved: advancedDirector.toJSON() });
  assert.equal(resumedAdvanced.proficiency, 5);
  assert.equal(resumedAdvanced.start().explanationDepth, 'challenge');
  var oldDirector = new Onboarding.TutorialDirector({ profile: Onboarding.createProfile(1) });
  oldDirector.start();
  var changedProfileResume = new Onboarding.TutorialDirector({ saved: oldDirector.toJSON(), profile: Onboarding.createProfile(5) });
  assert.equal(changedProfileResume.start().explanationDepth, 'challenge');
  assert.equal(Dialogue.GLOSSARY.length >= 5, true);
  assert.equal(Onboarding.normalizeSettings({ plainLanguage: true }).plainLanguage, true);
  assert.equal(Onboarding.normalizeSettings({ plainLanguage: false }).plainLanguage, false);
  assert.equal(Onboarding.normalizeSettings({ muteGame: true }).muteGame, true);
  assert.equal(Onboarding.normalizeSettings({ muteGame: false }).muteGame, false);
});
