'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var vm = require('node:vm');
var Engine = require('../engine.js');
var Coach = require('../tutor_coach.js');
var Review = require('../tutor_review.js');
var MatchFirst = require('../match_first_tutorial.js');
var MoveAnalysis = require('../move_analysis.js');

function clone(value) { return JSON.parse(JSON.stringify(value)); }

function applyOutcome(drill, action) {
  var before = clone(drill.state);
  Engine.apply(drill.state, action);
  return Coach.drillOutcome(drill.definition, before, drill.state, action);
}

function acknowledge(drill) {
  // Resolutions are real engine actions too. Stop at a prompt so the scenario
  // test can make the learner's decision explicitly.
  for (var i = 0; i < 16; i++) {
    var state = drill.state;
    if (state.reveal) {
      var revealOutcome = applyOutcome(drill, { type: 'ACK', seat: state.reveal.pid });
      assert.equal(revealOutcome, null, 'acknowledgement is not a drill completion action');
      continue;
    }
    if (state.banners && state.banners.length) {
      var banner = state.banners[0];
      var seat = banner.pendingPids && banner.pendingPids.length ? banner.pendingPids[0] : state.turnIndex;
      var bannerOutcome = applyOutcome(drill, { type: 'ACK_BANNER', seat: seat });
      assert.equal(bannerOutcome, null, 'banner acknowledgement is not a drill completion action');
      continue;
    }
    if (state.lastElimination) {
      var eliminationOutcome = applyOutcome(drill, { type: 'ACK_ELIM', seat: state.lastElimination.pid });
      assert.equal(eliminationOutcome, null, 'elimination acknowledgement is not a drill completion action');
      continue;
    }
    break;
  }
}

function answerPrompt(drill) {
  var prompt = drill.state.prompt;
  assert.ok(prompt, 'expected a real prompt');
  var options = (prompt.options || []).filter(function (option) { return !option.disabled; });
  assert.ok(options.length, 'expected at least one enabled prompt option');
  // Prefer a non-demeaning table response when one is available. The engine
  // still decides the result; the test is checking the action path, not a
  // real-world forecast.
  var option = options.filter(function (item) { return /boundary|consensual|respect|no thanks|no\b/i.test(String(item.label || '')); })[0] || options[0];
  return applyOutcome(drill, { type: 'ANSWER', seat: prompt.forPid, value: option.value });
}

function completeScenario(id) {
  var drill = Coach.createDrill(Engine, id);
  assert.ok(drill, id + ' should have a scenario setup');
  var definition = drill.definition;
  var outcome = null;
  if (definition.completeOn === 'answer') {
    outcome = answerPrompt(drill);
  } else {
    var roll = definition.roll == null ? 1 : Number(definition.roll);
    outcome = applyOutcome(drill, { type: 'ROLL', value: roll, seat: 0 });
    if (definition.completeOn === 'decision') {
      assert.equal(outcome, null, id + ' must not complete on its roll alone');
      acknowledge(drill);
      var card = (drill.state.players[0].hand || []).filter(function (item) {
        return !item.sticky && !item.passive && item.playable !== false;
      })[0];
      if (card) {
        outcome = applyOutcome(drill, { type: 'PLAY_CARD', uid: card.uid, seat: 0 });
        if (!outcome && drill.state.prompt) outcome = answerPrompt(drill);
        if (!outcome && drill.state.canEndTurn) outcome = applyOutcome(drill, { type: 'END_TURN', seat: 0 });
      } else if (drill.state.canEndTurn) {
        outcome = applyOutcome(drill, { type: 'END_TURN', seat: 0 });
      }
    }
  }
  assert.ok(outcome && outcome.completed === true, id + ' should complete through engine actions');
  return { drill: drill, outcome: outcome };
}

test('all 17 catalog drills are public bounded scenarios completed by real engine actions', function () {
  var publicDrills = Coach.publicDrills();
  assert.equal(publicDrills.length, 17);
  assert.deepEqual(publicDrills.map(function (drill) { return drill.id; }), Coach.DRILLS.map(function (drill) { return drill.id; }));
  publicDrills.forEach(function (drill) {
    assert.equal(drill.scenario, true, drill.id);
    assert.equal(drill.assessment, false, drill.id);
    ['correct', 'options', 'explanation', 'hand', 'deck', 'botHand', 'setupPlayCard'].forEach(function (key) {
      assert.equal(Object.prototype.hasOwnProperty.call(drill, key), false, drill.id + ' exposes ' + key);
    });
    var result = completeScenario(drill.id);
    assert.equal(result.outcome.completed, true, drill.id);
    assert.ok(result.outcome.text.length > 0, drill.id + ' should have a review note');
  });
});

test('scenario outcomes preserve the important board and card mechanics', function () {
  var exact = completeScenario('exact-finish');
  assert.equal(exact.drill.state.winner, 0);
  assert.equal(exact.drill.state.players[0].tile, 100);

  var sequence = completeScenario('sequence-final');
  assert.equal(sequence.drill.state.winner, 0);
  assert.equal(sequence.drill.state.players[0].seq, 3);

  var nemo = completeScenario('nemo-recovery');
  assert.equal(nemo.drill.state.players[0].tile, 1);

  var snake = completeScenario('snake-risk');
  assert.equal(snake.drill.state.players[0].tile, 14);

  var oneStep = completeScenario('sequence-one-step');
  assert.equal(oneStep.drill.state.players[0].tile, 7);
  assert.equal(oneStep.drill.state.players[0].seq, 1, 'a second sequence step must not be awarded');

  var noEscape = completeScenario('nemo-no-single-escape');
  assert.equal(noEscape.drill.state.players[0].tile, -1);

  var defence = completeScenario('defence-counterfactual');
  assert.equal(defence.drill.state.players[0].tile, 1, 'the held GC11 should counter the instant win');
  assert.equal(defence.drill.state.gameover, false);
});

test('lesson watch records public outcomes without retaining private state', function () {
  var exactDrill = Coach.createDrill(Engine, 'exact-finish');
  var exactWatch = Coach.createLessonWatch('exact-finish', { seat: 0, version: exactDrill.state.version });
  var before = clone(exactDrill.state);
  Engine.apply(exactDrill.state, { type: 'ROLL', value: 2, seat: 0 });
  exactWatch = Coach.observeLessonWatch(exactWatch, before, exactDrill.state, { type: 'ROLL', value: 2, seat: 0 });
  assert.equal(exactWatch.status, 'met');
  assert.match(exactWatch.evidence, /winning-path/);

  var holdDrill = Coach.createDrill(Engine, 'card-hold-counterfactual');
  var holdWatch = Coach.createLessonWatch('card-hold-counterfactual', { seat: 0, version: holdDrill.state.version });
  before = clone(holdDrill.state);
  Engine.apply(holdDrill.state, { type: 'ROLL', value: 1, seat: 0 });
  holdWatch = Coach.observeLessonWatch(holdWatch, before, holdDrill.state, { type: 'ROLL', value: 1, seat: 0 });
  assert.equal(holdWatch.sawDraw, true);
  assert.equal(holdWatch.status, 'observed');
  before = clone(holdDrill.state);
  Engine.apply(holdDrill.state, { type: 'ACK', seat: 0 });
  holdWatch = Coach.observeLessonWatch(holdWatch, before, holdDrill.state, { type: 'ACK', seat: 0 });
  before = clone(holdDrill.state);
  Engine.apply(holdDrill.state, { type: 'END_TURN', seat: 0 });
  holdWatch = Coach.observeLessonWatch(holdWatch, before, holdDrill.state, { type: 'END_TURN', seat: 0 });
  assert.equal(holdWatch.status, 'practice');
  assert.match(holdWatch.evidence, /chose to hold after the draw/);
});

test('private prompt, hand, deck, and choice sentinels never enter watch output', function () {
  var drill = Coach.createDrill(Engine, 'public-ledger');
  var state = drill.state;
  state.players[0].hand = [{ uid: 900, id: 'gc10', text: 'SECRET_OWN_HAND' }];
  state.players[1].hand = [{ uid: 901, id: 'gc11', text: 'SECRET_OPPONENT_HAND' }];
  state.deck = [{ uid: 902, id: 'gc1', text: 'SECRET_DECK' }];
  state.prompt = {
    forPid: 0, kind: 'cards', title: 'SECRET_PROMPT_TITLE', cardId: 'vc27',
    data: { cards: [{ id: 'vc27', text: 'SECRET_PROMPT_CARD' }] },
    options: [{ label: 'SECRET_CHOICE_LABEL', value: 'secret-choice-value' }]
  };
  var before = clone(state);
  state.version += 1;
  state.prompt = null;
  var watch = Coach.createLessonWatch('public-ledger', { seat: 0, version: before.version });
  var next = Coach.observeLessonWatch(watch, before, state, { type: 'ANSWER', seat: 0, value: 'secret-choice-value' });
  var serialized = JSON.stringify(next);
  ['SECRET_OWN_HAND', 'SECRET_OPPONENT_HAND', 'SECRET_DECK', 'SECRET_PROMPT_TITLE',
    'SECRET_PROMPT_CARD', 'SECRET_CHOICE_LABEL', 'secret-choice-value', 'vc27'].forEach(function (sentinel) {
    assert.equal(serialized.indexOf(sentinel) < 0, true, sentinel + ' leaked into lesson watch');
  });
  ['hand', 'deck', 'prompt', 'chosen', 'available', 'options', 'data'].forEach(function (key) {
    assert.equal(Object.prototype.hasOwnProperty.call(next, key), false, 'watch retained ' + key);
  });
  assert.equal(next.status, 'observed');
  assert.match(next.evidence, /private choice was not inspected/);
});

test('lesson watch boundary isolates private hand, deck, prompt, and choice payloads', function () {
  var drill = Coach.createDrill(Engine, 'public-ledger');
  var state = drill.state;
  state.players[0].handCount = state.players[0].hand.length;
  state.players[1].handCount = state.players[1].hand.length;
  state.prompt = {
    forPid: 0, kind: 'cards', title: 'PRIVATE TITLE', cardId: 'vc27',
    data: { cards: [{ id: 'vc27', text: 'PRIVATE CARD' }] },
    options: [{ label: 'PRIVATE LABEL', value: 'private-value' }]
  };
  var before = clone(state);
  var after = clone(state);
  after.version += 1;
  after.prompt = null;

  function forbidden(target, key, label) {
    Object.defineProperty(target, key, { configurable: true, get: function () {
      throw new Error('lesson watch read ' + label);
    } });
  }
  [before, after].forEach(function (snapshot) {
    forbidden(snapshot, 'deck', 'deck');
    snapshot.players.forEach(function (player) { forbidden(player, 'hand', 'hand contents'); });
    snapshot.milestones.forEach(function (milestone) {
      forbidden(milestone, 'cardId', 'milestone card');
      forbidden(milestone, 'reason', 'milestone detail');
    });
  });
  forbidden(before.prompt, 'title', 'prompt title');
  forbidden(before.prompt, 'cardId', 'prompt card');
  forbidden(before.prompt, 'options', 'prompt options');
  var action = { type: 'ANSWER', seat: 0 };
  forbidden(action, 'value', 'chosen value');
  forbidden(action, 'uid', 'card uid');

  var watch = Coach.createLessonWatch('public-ledger', { seat: 0, version: before.version });
  // Even an accidentally attached raw object must not be copied by the merge.
  watch.rawState = before;
  watch.chosen = 'PRIVATE ATTACHED CHOICE';
  var next;
  assert.doesNotThrow(function () {
    next = Coach.observeLessonWatch(watch, before, after, action);
  });
  assert.equal(next.status, 'observed');
  assert.equal(Object.prototype.hasOwnProperty.call(next, 'rawState'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(next, 'chosen'), false);
  assert.doesNotMatch(JSON.stringify(next), /PRIVATE TITLE|PRIVATE CARD|PRIVATE LABEL|private-value|vc27|PRIVATE ATTACHED CHOICE/);
});

test('online public milestones support board and win watches without raw private data', function () {
  [
    { id: 'snake-risk', roll: 1, status: 'practice' },
    { id: 'nemo-recovery', roll: 2, status: 'met' },
    { id: 'exact-finish', roll: 2, status: 'met' },
    { id: 'sequence-final', roll: 1, status: 'met' }
  ].forEach(function (item) {
    var drill = Coach.createDrill(Engine, item.id);
    var beforeRaw = clone(drill.state);
    Engine.apply(drill.state, { type: 'ROLL', value: item.roll, seat: 0 });
    var beforeView = Engine.view(beforeRaw, 0);
    var afterView = Engine.view(drill.state, 0);
    beforeView.publicMilestones = Coach.publicMilestones(beforeRaw);
    afterView.publicMilestones = Coach.publicMilestones(drill.state);
    assert.equal(Array.isArray(afterView.milestones), false, 'engine.view must not leak raw milestones');
    var watch = Coach.createLessonWatch(item.id, { seat: 0, version: beforeView.version });
    var next = Coach.observeLessonWatch(watch, beforeView, afterView, { type: 'ROLL', value: item.roll, seat: 0 });
    assert.equal(next.status, item.status, item.id + ' online watch');
  });

  var drill = Coach.createDrill(Engine, 'exact-finish');
  drill.state.milestones.push({ type: 'win', pid: 0, n: 999, tile: 100,
    reason: 'SECRET_WIN_REASON', cardId: 'vc27' });
  drill.state.players[1].hand = [{ id: 'gc11', text: 'SECRET_TIMELINE_HAND' }];
  drill.state.deck = [{ id: 'gc1', text: 'SECRET_TIMELINE_DECK' }];
  var timeline = Coach.publicMilestones(drill.state);
  var serialized = JSON.stringify(timeline);
  assert.doesNotMatch(serialized, /SECRET_WIN_REASON|SECRET_TIMELINE_HAND|SECRET_TIMELINE_DECK|vc27|cardId|reason/);
  assert.ok(timeline.every(function (milestone) {
    return ['roll', 'snake', 'ladder', 'nemo_in', 'nemo_out', 'exact_miss', 'seq', 'sequence_win', 'win'].indexOf(milestone.type) >= 0;
  }));
});

test('public prompt answers can fulfil a lesson without exposing the chosen label', function () {
  var drill = Coach.createDrill(Engine, 'decision-review');
  var state = drill.state;
  Engine.apply(state, { type: 'ROLL', value: 1, seat: 0 });
  var card = state.players[0].hand[0];
  var before = clone(state);
  Engine.apply(state, { type: 'PLAY_CARD', uid: card.uid, seat: 0 });
  var watch = Coach.createLessonWatch('decision-review', { seat: 0, version: before.version });
  watch = Coach.observeLessonWatch(watch, before, state, { type: 'PLAY_CARD', uid: card.uid, seat: 0 });
  before = clone(state);
  var publicLabel = state.prompt.options[0].label;
  var publicValue = state.prompt.options[0].value;
  Engine.apply(state, { type: 'ANSWER', seat: 0, value: publicValue });
  watch = Coach.observeLessonWatch(watch, before, state, { type: 'ANSWER', seat: 0, value: publicValue });
  assert.equal(watch.status, 'met');
  assert.equal(JSON.stringify(watch).indexOf(publicLabel) < 0, true);
});

test('overview keeps legacy forced rows and replaces numeric why text', function () {
  var payload = { moves: [{
    pid: 0, scored: true, tier: 'forced', rating: 50, referenceRating: 50,
    chosen: { label: 'ONLY PUBLIC LINE' }, why: 'Chosen action scored 50/100 versus reference 50/100.'
  }] };
  var overview = MatchFirst.buildOverview(payload, { seat: 0 });
  assert.equal(overview.moves.length, 1);
  assert.equal(overview.moves[0].tier, 'forced');
  assert.equal(overview.moves[0].tierLabel, 'Forced move');
  assert.doesNotMatch(overview.moves[0].why, /50\/100|reference 50/);
  assert.match(overview.moves[0].why, /public situation/i);
  assert.doesNotMatch(overview.method, /rating delta|best-to-worst/i);

  var withNotable = MatchFirst.buildOverview({ moves: payload.moves.concat([{
    pid: 0, scored: true, tier: 'good', rating: 60, referenceRating: 50,
    alternativeCount: 2, chosen: { label: 'NOTABLE LINE' }, why: 'A public choice.'
  }]) }, { seat: 0 });
  assert.equal(withNotable.moves.length, 1);
  assert.equal(withNotable.moves[0].tier, 'good');
});

test('overview preserves identical decisions with distinct public log context', function () {
  var why = 'You ended with 1 playable card in hand. Was that a deliberate hold for defence or a future line?';
  var moves = [19, 23].map(function (logN) {
    return {
      pid: 0, scored: true, tier: 'good', rating: 60, referenceRating: 50,
      alternativeCount: 3, logN: logN, chosen: { label: 'END TURN' }, why: why
    };
  });
  var overview = MatchFirst.buildOverview({ moves: moves }, { seat: 0 });
  assert.equal(overview.moves.length, 2, 'identical text on separate turns must remain separate');
  assert.deepEqual(overview.moves.map(function (row) { return row.logN; }), [19, 23]);
  assert.equal(overview.moves[0].why, overview.moves[1].why);
  assert.equal(MatchFirst.overviewLogContext(overview.moves[0]), 'MATCH LOG #19');
  assert.equal(MatchFirst.overviewLogContext(overview.moves[1]), 'MATCH LOG #23');
  assert.equal(MatchFirst.overviewLogContext({ logN: null }), '');
  assert.equal(MatchFirst.overviewLogContext({ logN: -1 }), '');
  assert.equal(MatchFirst.overviewLogContext({ logN: 1.5 }), '');
});

test('scenario why generation fails closed for private choices', function () {
  var why = MoveAnalysis.scenarioWhyFromEvent({
    privateOptions: false,
    chosen: { label: 'SECRET_PRIVATE_CHOICE', privateOptions: true },
    tags: ['public_choice']
  });
  assert.doesNotMatch(why, /SECRET_PRIVATE_CHOICE/);
  assert.match(why, /redacted/i);
});

// The browser controller is intentionally tested without adding a browser
// dependency. These small DOM stubs implement only the operations used by the
// controller; the engine, catalog, review, and watch modules remain real.
function fakeElement(id) {
  var classes = new Set();
  return {
    id: id || '', hidden: false, innerHTML: '', textContent: '', value: '', checked: false,
    dataset: {}, className: '', style: {
      setProperty: function () {}, removeProperty: function () {}
    },
    classList: {
      add: function () { Array.from(arguments).forEach(function (x) { classes.add(x); }); },
      remove: function () { Array.from(arguments).forEach(function (x) { classes.delete(x); }); },
      contains: function (x) { return classes.has(x); },
      toggle: function (x, force) { if (force) classes.add(x); else classes.delete(x); }
    },
    addEventListener: function () {}, focus: function () {}, scrollIntoView: function () {},
    setAttribute: function () {}, getAttribute: function () { return null; }, removeAttribute: function () {},
    querySelector: function () { return null; }, querySelectorAll: function () { return []; },
    getBoundingClientRect: function () { return { left: 0, top: 0, width: 1, height: 1 }; },
    closest: function () { return null; }
  };
}

function appHarness(options) {
  options = options || {};
  var elements = {};
  var timers = [];
  var nextTimer = 1;
  var localNames = [fakeElement('local-name-0'), fakeElement('local-name-1')];
  localNames[0].value = 'Learner'; localNames[1].value = 'Second';
  var practiceBotButton = fakeElement('practice-bot-button');
  practiceBotButton.dataset.n = '1';
  function element(selector) {
    if (!elements[selector]) elements[selector] = fakeElement(selector);
    return elements[selector];
  }
  ['#practiceName', '#createName', '#joinName'].forEach(function (selector) { element(selector).value = 'Learner'; });
  ['#optManual', '#optExact', '#optSequence', '#optMarkers', '#optPrivacy',
    '#optPracticeExact', '#optPracticeSequence', '#optPracticeMarkers'].forEach(function (selector) {
    element(selector).checked = true;
  });
  var document = {
    body: fakeElement('body'), activeElement: null,
    querySelector: function (selector) {
      if (selector === '#practiceBots button.on') return practiceBotButton;
      return element(selector);
    },
    querySelectorAll: function (selector) {
      if (selector === '.localName') return localNames;
      if (selector === '.screen') return [element('#screen-setup'), element('#screen-game')];
      return [];
    },
    createElement: function (tag) { return fakeElement(tag); },
    addEventListener: function () {}
  };
  var storage = {};
  var localStorage = {
    getItem: function (key) { return Object.prototype.hasOwnProperty.call(storage, key) ? storage[key] : null; },
    setItem: function (key, value) { storage[key] = String(value); },
    removeItem: function (key) { delete storage[key]; }
  };
  var controller = {
    currentAnimation: null, animationHold: false, panelMode: null,
    stop: function () {}, startMatch: function () {}, observe: function () {},
    privacyScreen: function () {}, isBusy: function () { return false; },
    openRecap: function () {}, openOverview: function () {}, refreshAnimation: function () {}
  };
  var MatchFirstStub = {
    create: function () { return controller; },
    snapshot: function (state, seat) { return Engine.view(state, seat); }
  };
  var DialogueStub = {
    createCompanion: function () {
      return { setVisible: function () {}, say: function () { return true; }, clearMessage: function () {}, stop: function () {}, updateSettings: function () {} };
    }
  };
  var window = {
    VusalEngine: Engine, VusalTutorCoach: Coach, VusalTutorReview: Review,
    VusalMatchFirstTutorial: MatchFirstStub, VusalTutorDialogue: DialogueStub,
    VusalTutorOnboarding: null, VusalMoveAnalysis: null, VusalMoveRecognition: null,
    localStorage: localStorage,
    matchMedia: function () { return { matches: false }; }, scrollTo: function () {}
  };
  var location = { protocol: 'https:', href: 'https://example.test/', pathname: '/', search: '' };
  function fakeSetTimeout(fn, delay) {
    var timer = { id: nextTimer++, fn: fn, delay: delay, cancelled: false };
    timers.push(timer);
    return timer.id;
  }
  function fakeClearTimeout(id) {
    timers.forEach(function (timer) { if (timer.id === id) timer.cancelled = true; });
  }
  var sandbox = {
    window: window, document: document, location: location, history: { replaceState: function () {} },
    navigator: {}, URLSearchParams: URLSearchParams, console: console,
    localStorage: localStorage,
    setTimeout: options.fakeTimers ? fakeSetTimeout : function () { return 1; },
    clearTimeout: options.fakeTimers ? fakeClearTimeout : function () {},
    fetch: function () { throw new Error('unexpected network request'); }
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  var source = fs.readFileSync(require.resolve('../app.js'), 'utf8');
  var marker = '\n  init();\n})();';
  assert.ok(source.indexOf(marker) >= 0, 'app controller test marker');
  source = source.replace(marker, '\n  globalThis.__vusalTest = { ui: ui, online: online, choosePostDrill: choosePostDrill, postDrillChoiceHtml: postDrillChoiceHtml, act: act, activatePendingLessonWatch: activatePendingLessonWatch, updateLessonWatch: updateLessonWatch, clearLessonWatch: clearLessonWatch, renderTutor: renderTutor, renderGameOverHtml: renderGameOverHtml, currentView: currentView, legacyTutorSidebarSuppressed: legacyTutorSidebarSuppressed, renderPracticeMode: renderPracticeMode, renderDrillMenu: renderDrillMenu, openDrillMenu: openDrillMenu, closeDrillMenu: closeDrillMenu, maybeBotTurn: maybeBotTurn, manualBotPrompt: manualBotPrompt, promptBot: promptBot, botPromptButtonHtml: botPromptButtonHtml, setAutoBotTurns: setAutoBotTurns, stopBots: stopBots };\n})();');
  vm.runInContext(source, sandbox, { filename: 'app.js' });
  return { api: sandbox.__vusalTest, elements: elements, storage: storage, timers: timers };
}

function armCompletedDrill(api, id) {
  var drill = Coach.createDrill(Engine, id || 'exact-finish');
  api.ui.localState = drill.state;
  api.ui.mode = 'local'; api.ui.screen = 'game';
  api.ui.practiceBot = true; api.ui.tutorMode = true; api.ui.noPrivacy = true;
  api.ui.drill = { id: drill.definition.id, definition: drill.definition, scenario: true,
    completed: true, choiceOpen: true, outcome: { text: 'Scenario finished.' } };
  return drill;
}

test('guided drills use a compact launcher and a complete popup menu', function () {
  var harness = appHarness(), api = harness.api;
  api.ui.screen = 'setup'; api.ui.mode = 'menu'; api.ui.practiceMode = 'tutor';
  api.renderPracticeMode();
  var launcher = harness.elements['#tutorDrills'];
  assert.equal(launcher.hidden, false);
  assert.match(launcher.innerHTML, /data-open-drill-menu/);
  assert.doesNotMatch(launcher.innerHTML, /data-drill="/);
  assert.doesNotMatch(launcher.innerHTML, /data-replay-tutor-intro/);

  api.openDrillMenu();
  var menu = harness.elements['#drillMenu'];
  assert.equal(api.ui.drillMenuOpen, true);
  assert.equal(menu.hidden, false);
  assert.match(menu.innerHTML, /role="dialog"/);
  assert.equal((menu.innerHTML.match(/data-drill="/g) || []).length, 17);
  assert.match(menu.innerHTML, /data-replay-tutor-intro/);
  assert.match(menu.innerHTML, /data-close-drill-menu/);

  api.closeDrillMenu();
  assert.equal(api.ui.drillMenuOpen, false);
  assert.equal(menu.hidden, true);
  assert.equal(menu.innerHTML, '');
  api.ui.practiceMode = 'bots';
  api.renderPracticeMode();
  assert.equal(launcher.hidden, true);
});

test('post-drill choice offers all four modes and replays the scenario', function () {
  var harness = appHarness(), api = harness.api;
  armCompletedDrill(api);
  var html = api.postDrillChoiceHtml();
  ['pass', 'tutor', 'bots', 'online'].forEach(function (mode) {
    assert.ok(html.indexOf('data-post-drill="' + mode + '"') >= 0, mode);
  });
  assert.ok(html.indexOf('data-drill-replay') >= 0);
  assert.match(html, /public moves only/i);
});

test('pass, tutor sandbox, and bot lobby hand off to a public lesson watch', function () {
  [
    { mode: 'pass', practiceBot: false, tutorMode: false },
    { mode: 'tutor', practiceBot: true, tutorMode: true },
    { mode: 'bots', practiceBot: true, tutorMode: false }
  ].forEach(function (expected) {
    var harness = appHarness(), api = harness.api;
    armCompletedDrill(api);
    api.choosePostDrill(expected.mode);
    assert.equal(api.ui.mode, 'local', expected.mode);
    assert.equal(api.ui.screen, 'game', expected.mode);
    assert.equal(api.ui.drill, null, expected.mode);
    assert.equal(api.ui.practiceBot, expected.practiceBot, expected.mode);
    assert.equal(api.ui.tutorMode, expected.tutorMode, expected.mode);
    assert.ok(api.ui.lessonWatch && api.ui.lessonWatch.active, expected.mode + ' watch');
    assert.equal(api.ui.pendingLessonWatch, null, expected.mode);
    assert.equal(api.legacyTutorSidebarSuppressed(), true, expected.mode + ' keeps compact presentation');
    assert.equal(harness.elements['#tutorPanel'].hidden, true, expected.mode + ' hides full coaching panel');
  });
});

test('online handoff waits for a room and keeps the watch public-only', function () {
  var harness = appHarness(), api = harness.api;
  armCompletedDrill(api);
  api.choosePostDrill('online');
  assert.equal(api.ui.mode, 'menu');
  assert.equal(api.ui.screen, 'setup');
  assert.equal(api.ui.drill, null);
  assert.ok(api.ui.pendingLessonWatch, 'online watch remains pending in the lobby');
  assert.equal(harness.elements['#onlineForms'].hidden, false);
  assert.equal(harness.elements['#roomCard'].hidden, true);

  var state = Engine.newGame({ players: 2, names: ['Learner', 'Opponent'], manualDice: true });
  Engine.apply(state, { type: 'START' });
  api.ui.mode = 'online'; api.online.code = 'ROOM'; api.online.seat = 0; api.online.token = 'token';
  api.online.version = state.version; api.online.state = Engine.view(state, 0); api.online.tutor = { enabled: true };
  var watch = api.activatePendingLessonWatch();
  assert.ok(watch && watch.active);
  assert.equal(watch.seat, 0);
  assert.equal(api.legacyTutorSidebarSuppressed(), true, 'online opt-in cannot restore private coaching');
  api.renderTutor(api.currentView());
  assert.equal(harness.elements['#tutorPanel'].hidden, true);

  state.players[0].tile = 98;
  Engine.apply(state, { type: 'ROLL', value: 2, seat: 0 });
  api.online.state = Engine.view(state, 0);
  var gameOver = api.renderGameOverHtml(api.currentView());
  assert.match(gameOver, /TUTOR LESSON WATCH/);
  assert.doesNotMatch(gameOver, /data-tutor-review/);
  assert.doesNotMatch(gameOver, /match-analysis/);
});

test('completed and active drills reject setup-changing and post-completion actions', function () {
  var harness = appHarness(), api = harness.api;
  var drill = armCompletedDrill(api);
  var before = JSON.stringify(drill.state);
  assert.equal(api.act({ type: 'DM_SET_TILE', pid: 0, tile: 99 }), false);
  assert.equal(api.act({ type: 'ROLL', value: 2 }), false);
  assert.equal(api.act({ type: 'UNDO' }), false);
  assert.equal(JSON.stringify(drill.state), before);

  var activeHarness = appHarness(), activeApi = activeHarness.api;
  var active = Coach.createDrill(Engine, 'exact-finish');
  activeApi.ui.localState = active.state; activeApi.ui.mode = 'local'; activeApi.ui.screen = 'game';
  activeApi.ui.practiceBot = true; activeApi.ui.tutorMode = true; activeApi.ui.noPrivacy = true;
  activeApi.ui.drill = { id: 'exact-finish', definition: active.definition, scenario: true, completed: false };
  var activeBefore = JSON.stringify(active.state);
  assert.equal(activeApi.act({ type: 'DM_SET_TILE', pid: 0, tile: 99 }), false);
  assert.equal(JSON.stringify(active.state), activeBefore);
});

test('UI action completes a drill and opens the mode choice', function () {
  var harness = appHarness(), api = harness.api;
  var drill = Coach.createDrill(Engine, 'exact-finish');
  api.ui.localState = drill.state; api.ui.mode = 'local'; api.ui.screen = 'game';
  api.ui.practiceBot = true; api.ui.tutorMode = true; api.ui.noPrivacy = true;
  api.ui.drill = { id: 'exact-finish', definition: drill.definition, scenario: true,
    completed: false, choiceOpen: false, outcome: null };
  api.act({ type: 'ROLL', value: 2, seat: 0 });
  assert.equal(drill.state.winner, 0);
  assert.equal(api.ui.drill.completed, true);
  assert.equal(api.ui.drill.choiceOpen, true);
  assert.match(api.postDrillChoiceHtml(), /PASS &amp; PLAY/);
});

function botTurnHarness(tutorMode, automatic) {
  var harness = appHarness({ fakeTimers: true }), api = harness.api;
  var state = Engine.newGame({
    players: 2, names: ['Learner', tutorMode ? 'Tutor Bot' : 'Bot 2'],
    manualDice: true, practiceBot: true, tutorMode: tutorMode
  });
  Engine.apply(state, { type: 'START' });
  // Use a real started engine state at seat 1's opening turn, with no card
  // resolution or banner obscuring the scheduling boundary under test.
  state.turnIndex = 1;
  state.turnCount = 1;
  state.round = 1;
  state.rolledThisTurn = false;
  state.canEndTurn = false;
  state.reveal = null; state.prompt = null; state.banners = []; state.lastElimination = null;
  api.ui.localState = state;
  api.ui.mode = 'local'; api.ui.screen = 'game';
  api.ui.practiceBot = true; api.ui.tutorMode = tutorMode; api.ui.tutorialMode = false;
  api.ui.noPrivacy = true; api.ui.autoBotTurns = automatic;
  api.ui.botBusy = false; api.ui.botTimer = null;
  return { harness: harness, api: api, state: state };
}

function pendingBotTimers(harness, api) {
  return harness.timers.filter(function (timer) {
    return !timer.cancelled && timer.id === api.ui.botTimer && (timer.delay === 900 || timer.delay === 600);
  });
}

test('automatic bot turns schedules both tutor and ordinary practice bots', function () {
  [false, true].forEach(function (tutorMode) {
    var fixture = botTurnHarness(tutorMode, true), api = fixture.api;
    api.maybeBotTurn();
    assert.equal(api.ui.botBusy, true, tutorMode ? 'Tutor Bot' : 'practice bot');
    assert.equal(pendingBotTimers(fixture.harness, api).filter(function (timer) { return timer.delay === 900; }).length, 1);
    assert.equal(api.manualBotPrompt(), false, 'automatic mode does not require a prompt');
  });
});

test('manual bot turns keeps prompt controls available for both bot modes', function () {
  [false, true].forEach(function (tutorMode) {
    var fixture = botTurnHarness(tutorMode, false), api = fixture.api;
    api.maybeBotTurn();
    assert.equal(api.ui.botBusy, false, tutorMode ? 'Tutor Bot' : 'practice bot');
    assert.equal(pendingBotTimers(fixture.harness, api).length, 0);
    assert.equal(api.manualBotPrompt(), true);
    assert.match(api.botPromptButtonHtml(), tutorMode ? /PROMPT TUTOR BOT/ : /PROMPT BOT/);
  });
});

test('a manual prompt advances one bot action without starting a timer chain', function () {
  var fixture = botTurnHarness(false, false), api = fixture.api, state = fixture.state;
  var before = state.version;
  assert.equal(api.promptBot(), true);
  assert.ok(state.version > before, 'the bot action reaches the engine');
  assert.equal(api.ui.botBusy, false);
  assert.equal(pendingBotTimers(fixture.harness, api).length, 0, 'no automatic continuation is scheduled');
});

test('an automatic tutor action schedules its continuation', function () {
  var fixture = botTurnHarness(true, true), api = fixture.api, state = fixture.state;
  api.maybeBotTurn();
  var timer = pendingBotTimers(fixture.harness, api).filter(function (item) { return item.delay === 900; })[0];
  assert.ok(timer, 'initial automatic turn timer');
  var before = state.version;
  timer.fn();
  assert.ok(state.version > before, 'the scheduled tutor action reaches the engine');
  assert.equal(pendingBotTimers(fixture.harness, api).filter(function (item) { return item.delay === 600; }).length, 1);
});

test('automatic bot preference is persisted and reflected in setup', function () {
  var harness = appHarness(), api = harness.api;
  api.ui.screen = 'setup'; api.ui.mode = 'menu';
  api.setAutoBotTurns(false);
  assert.equal(api.ui.autoBotTurns, false);
  assert.equal(harness.storage['vusal.autoBotTurns'], '0');
  assert.equal(harness.elements['#autoBotTurns'].checked, false);
  api.setAutoBotTurns(true);
  assert.equal(harness.storage['vusal.autoBotTurns'], '1');
  assert.equal(harness.elements['#autoBotTurns'].checked, true);
});

test('changing the preference cancels a pending automatic bot turn', function () {
  var fixture = botTurnHarness(true, true), api = fixture.api;
  api.maybeBotTurn();
  var timer = pendingBotTimers(fixture.harness, api)[0];
  assert.ok(timer, 'automatic turn is pending');
  api.setAutoBotTurns(false);
  assert.equal(timer.cancelled, true);
  assert.equal(api.ui.botBusy, false);
  assert.equal(api.ui.botTimer, null);
  assert.equal(api.manualBotPrompt(), true);
});

test('completed and answer-assessment drills never auto-play', function () {
  [
    { completed: true, assessment: false },
    { completed: false, assessment: true }
  ].forEach(function (drillState) {
    var fixture = botTurnHarness(true, true), api = fixture.api;
    api.ui.drill = drillState;
    api.maybeBotTurn();
    assert.equal(api.ui.botBusy, false);
    assert.equal(pendingBotTimers(fixture.harness, api).length, 0);
    assert.equal(api.manualBotPrompt(), false);
  });
});
