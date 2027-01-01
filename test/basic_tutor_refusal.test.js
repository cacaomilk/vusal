'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var path = require('node:path');
var vm = require('node:vm');

var root = path.join(__dirname, '..');
var app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
var html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

function runStartPractice(refuseTutorial, introDone) {
  var start = app.indexOf('  function startPractice(refuseTutorial) {');
  var end = app.indexOf('  function sanitizeTutorialDeck', start);
  assert.ok(start >= 0 && end > start, 'startPractice source was found');
  var source = app.slice(start, end);
  var ui = { practiceMode: 'tutor', tutorIntroDone: !!introDone, tutorLevel: 'beginner' };
  var onboarding = 0, games = 0, rendered = 0, gameTutorial = null;
  var context = {
    ui: ui,
    startTutorOnboarding: function () { onboarding++; },
    startPracticeGame: function (tutorial) { games++; gameTutorial = tutorial; },
    renderPracticeMode: function () { rendered++; }
  };
  vm.runInNewContext(source + '\nthis.startPractice = startPractice;', context);
  context.startPractice(refuseTutorial);
  return { ui: ui, onboarding: onboarding, games: games, rendered: rendered, gameTutorial: gameTutorial };
}

test('advanced setup exposes an explicit tutorial refusal action', function () {
  assert.match(html, /id="declinePracticeTutorial"/);
  assert.match(html, /NO THANKS, START PRACTICE/);
  assert.match(app, /declinePracticeTutorial.*startPractice\(true\)/);
});

test('declining starts ordinary practice; accepting still follows the Tutor flow', function () {
  var declined = runStartPractice(true, false);
  assert.equal(declined.ui.practiceMode, 'bots');
  assert.equal(declined.onboarding, 0);
  assert.equal(declined.games, 1);
  assert.equal(declined.gameTutorial, false);
  assert.equal(declined.rendered, 1);

  var needsIntro = runStartPractice(false, false);
  assert.equal(needsIntro.onboarding, 1);
  assert.equal(needsIntro.games, 0);

  var accepted = runStartPractice(false, true);
  assert.equal(accepted.onboarding, 0);
  assert.equal(accepted.games, 1);
  assert.equal(accepted.gameTutorial, false);
});
