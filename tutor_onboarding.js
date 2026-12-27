/* VUSAL — Tutor Bot onboarding graph, player profile, and tutorial director.
 * This module is deliberately independent of the DOM, engine, cards, storage,
 * and historical game records. The browser controller supplies presentation.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.VusalTutorOnboarding = factory();
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  var PROFILE_KEY = 'vusal.tutorProfile.v1';
  var OPENING_BEATS = [
    { id: 'opening-experience', text: "Hey, I'm Tutor Bot! Say, uh... how experienced are you?", pauseAfterMs: 500, illustration: 'portrait', animation: 'wave' },
    { id: 'opening-correction', text: 'Ahem. Not like that.', pauseAfterMs: 400, illustration: 'portrait', animation: 'double-bleep' },
    { id: 'opening-question', text: 'How much have you played VUSAL?', pauseAfterMs: 200, illustration: 'coach' }
  ];

  var EXPERIENCE_OPTIONS = [
    { label: 'Not at all', value: 'not-at-all', proficiency: 1, level: 'beginner',
      response: "No worries. We'll start from the very beginning. I'll explain each bit as it comes.",
      profile: { definitions: true, repetitions: 'more', pacing: 'conceptual', deepDives: false, challenge: false } },
    { label: 'Hardly', value: 'hardly', proficiency: 2, level: 'beginner',
      response: "Okay. I'll cover the basics and keep the jargon to a minimum.",
      profile: { definitions: true, repetitions: 'fewer', pacing: 'plain-language', deepDives: false, challenge: false } },
    { label: 'A bit', value: 'a-bit', proficiency: 3, level: 'intermediate',
      response: "Nice. I'll focus on the parts that usually trip people up.",
      profile: { definitions: false, repetitions: 'fewer', pacing: 'risk-and-timing', deepDives: false, challenge: false } },
    { label: 'Quite a bit', value: 'quite-a-bit', proficiency: 4, level: 'advanced',
      response: "Great. I'll keep it short and point out the sharper edges.",
      profile: { definitions: false, repetitions: 'minimal', pacing: 'concise', deepDives: true, challenge: false, edgeCases: true } },
    { label: 'I know it well', value: 'i-know-it-well', proficiency: 5, level: 'advanced',
      response: "Then I'll keep this tight. Stop me if you want the deep dive.",
      profile: { definitions: false, repetitions: 'minimal', pacing: 'minimal', deepDives: true, challenge: true, advancedCounterfactuals: true } }
  ];

  var TUTORIAL_OPTIONS = [
    { label: 'Yes, show me the ropes', value: 'yes', next: 'onboarding.tutorialYes' },
    { label: "No thanks, I've got this", value: 'no', next: 'onboarding.tutorialNo' }
  ];
  var TUTORIAL_READY_OPTIONS = [
    { label: "Let's go", value: 'go', next: 'onboarding.guidedMatch' },
    { label: 'Not yet.', value: 'later', next: 'onboarding.menu' }
  ];

  var ONBOARDING_NODES = {
    boot: { id: 'boot', speaker: 'Tutor Bot', beats: [], next: 'onboarding.firstContact' },
    'onboarding.firstContact': {
      id: 'onboarding.firstContact', speaker: 'Tutor Bot', beats: OPENING_BEATS,
      options: EXPERIENCE_OPTIONS, next: 'onboarding.proficiencyResponse'
    },
    'onboarding.proficiencyResponse': {
      id: 'onboarding.proficiencyResponse', speaker: 'Tutor Bot', beats: [],
      response: true, next: 'onboarding.tutorialOffer'
    },
    'onboarding.tutorialOffer': {
      id: 'onboarding.tutorialOffer', speaker: 'Tutor Bot',
      beats: [{ id: 'tutorial-offer', text: 'Great! Just to check, do you want a tutorial?', pauseAfterMs: 350, illustration: 'board' }],
      options: TUTORIAL_OPTIONS
    },
    'onboarding.tutorialYes': {
      id: 'onboarding.tutorialYes', speaker: 'Tutor Bot',
      beats: [{ id: 'tutorial-ready', text: "Perfect. We'll play a practice match against bots. I'll pause now and then to explain. Ready?", pauseAfterMs: 350, illustration: 'board' }],
      options: TUTORIAL_READY_OPTIONS
    },
    'onboarding.tutorialNo': {
      id: 'onboarding.tutorialNo', speaker: 'Tutor Bot',
      beats: [{ id: 'tutorial-declined', text: "No problem. I'll be around if you want a hand. Have fun!", pauseAfterMs: 400, illustration: 'coach' }],
      next: 'onboarding.menu'
    },
    'onboarding.guidedMatch': { id: 'onboarding.guidedMatch', speaker: 'Tutor Bot', beats: [], result: { tutorial: 'yes', tutorialConfirmed: true } },
    'onboarding.menu': { id: 'onboarding.menu', speaker: 'Tutor Bot', beats: [], result: { tutorial: 'no', tutorialConfirmed: false } }
  };

  var TUTORIAL_BEATS = [
    { id: 'welcome', number: 1, trigger: 'match-start', focus: 'board', illustration: 'board',
      text: 'This is the board. You start here. Reach tile 100, complete 3 → 7 → 13 on separate turns, or use a winning card.' },
    { id: 'first-roll', number: 2, trigger: 'first-player-roll', focus: 'dice', illustration: 'dice',
      text: 'Roll the die, then watch the landing resolve. The dice are yours; I will not choose them for you.' },
    { id: 'snakes-ladders', number: 3, trigger: 'snake-or-ladder', focus: 'tile', illustration: 'snake',
      text: 'See that? Snakes move you backward and ladders move you forward. They resolve once; look at the landing tile.' },
    { id: 'card-draw', number: 4, trigger: 'even-tile-draw', focus: 'hand', illustration: 'cards',
      text: 'Even positive tiles normally draw a card after landing resolution. Read the card before you decide what to do.' },
    { id: 'play-hold', number: 5, trigger: 'playable-card', focus: 'hand', illustration: 'hand',
      text: 'You do not have to play every card. What does holding it buy you? Playing and holding are both real choices.' },
    { id: 'opponent-turn', number: 6, trigger: 'first-bot-turn', focus: 'turn', illustration: 'turn',
      text: 'This is who goes next. Watch the opponent token and the public log; the bot is not reading your hand.' },
    { id: 'point-nemo', number: 7, trigger: 'point-nemo', focus: 'nemo', illustration: 'nemo',
      text: 'Point Nemo pulls you back two before the roll. Let’s count the escape, and remember that landing on −9 is dangerous.' },
    { id: 'sequence', number: 8, trigger: 'sequence-step', focus: 'sequence', illustration: 'sequence',
      text: 'The sequence is 3 → 7 → 13 on separate turns. The final 13 is checked before its snake, but one turn cannot advance twice.' },
    { id: 'endgame', number: 9, trigger: 'endgame', focus: 'endgame', illustration: 'endgame',
      text: 'Near the finish, one face reaches 100 and the 99 face hits a snake. GC33 can change an overshoot; check the actual card.' },
    { id: 'debrief', number: 10, trigger: 'match-end', focus: 'board', illustration: 'flag',
      text: 'Let’s recap. You learned to read landings, cards, turn order, Point Nemo, the sequence, and the endgame. Choose what to try next.' }
  ];

  var TUTORIAL_DEPTH_TEXT = {
    welcome: {
      basic: 'The board is the path. You start at tile 1. Reach 100, complete 3 to 7 to 13 on separate turns, or play a winning card.',
      concise: 'Reach 100, finish 3 to 7 to 13 on separate turns, or use a winning card.',
      challenge: 'Name two ways to win besides reaching tile 100.'
    },
    'first-roll': {
      basic: 'Roll the die, move that many tiles, then resolve anything on the landing tile. You choose when to roll.',
      concise: 'Roll, move, then resolve the landing tile. The dice are yours.',
      challenge: 'What happens after the die moves you?'
    },
    'snakes-ladders': {
      basic: 'A snake moves you backward. A ladder moves you forward. Resolve the board event once, then read your final tile.',
      concise: 'Snakes move you back; ladders move you forward. Resolve once.',
      challenge: 'Which direction does each board event move you?'
    },
    'card-draw': {
      basic: 'After landing on many even positive tiles, draw a card. Read its full text before deciding whether to play it.',
      concise: 'Many even positive landings draw a card. Read it first.',
      challenge: 'When does the card draw happen?'
    },
    'play-hold': {
      basic: 'Playing and holding are both real choices. A card in hand stays available; playing it spends its effect now.',
      concise: 'Playing spends a card. Holding keeps a real option open.',
      challenge: 'What does holding this card give you?'
    },
    'opponent-turn': {
      basic: 'After your turn, the opponent takes a turn. Watch the active token and public log; hidden hands stay private.',
      concise: 'Watch the active token and public log. Hidden hands stay private.',
      challenge: 'What can the opponent know about your hand?'
    },
    'point-nemo': {
      basic: 'Point Nemo pulls you back two tiles before your roll. You must escape; landing on -9 is dangerous.',
      concise: 'Nemo pulls you back two before the roll. Avoid -9.',
      challenge: 'Where does Nemo pull you, and what tile is dangerous?'
    },
    sequence: {
      basic: 'Use separate turns to complete 3, then 7, then 13. The final 13 is checked before its snake; one turn cannot advance twice.',
      concise: 'Complete 3, 7, and 13 on separate turns. Final 13 wins before its snake.',
      challenge: 'Why can one turn not complete both steps of the sequence?'
    },
    endgame: {
      basic: 'At the finish, only the winning face reaches exactly 100. The 99 face hits a snake. GC33 can change an overshoot.',
      concise: 'Reach exactly 100. The 99 face is a snake; check GC33 for overshoots.',
      challenge: 'Which landing wins, and which landing hits the snake?'
    },
    debrief: {
      basic: 'Recap one thing you can do now: read a landing, choose play or hold, or explain Nemo and the sequence.',
      concise: 'Recap the landing, card, turn-order, Nemo, sequence, and finish rules.',
      challenge: 'Choose one rule to explain back without looking at the board.'
    }
  };

  var GLOSSARY = [
    { term: 'Exact finish', text: 'Reach tile 100 exactly unless a card rule explicitly changes an overshoot.' },
    { term: 'Point Nemo', text: 'A pull back two tiles before the roll; landing on -9 is dangerous.' },
    { term: 'Sequence', text: 'Complete 3, then 7, then 13 on separate turns. Final 13 is checked before its snake.' },
    { term: 'Play versus hold', text: 'Playing uses a card now; holding keeps it available for a later decision.' },
    { term: 'Landing resolution', text: 'Apply the tile, card, snake, ladder, Nemo, or sequence effect, then read the final tile.' }
  ];

  var DEFAULT_SETTINGS = {
    textSpeed: 32,
    instantText: false,
    muteBleeps: false,
    muteClicks: false,
    muteGame: false,
    bleepVolume: 0.35,
    clickVolume: 0.25,
    gameVolume: 0.5,
    reduceMotion: false,
    highContrast: false,
    fontScale: 'medium',
    dyslexiaFriendly: false,
    plainLanguage: false
  };

  function number(value, fallback) {
    var n = Number(value);
    return isFinite(n) ? n : fallback;
  }
  function clamp(value, low, high) { return Math.max(low, Math.min(high, value)); }
  function copy(value) { return JSON.parse(JSON.stringify(value)); }

  function normalizeProficiency(value) {
    if (value && typeof value === 'object') value = value.proficiency != null ? value.proficiency : (value.value != null ? value.value : value.label);
    var n = Number(value);
    if (isFinite(n) && n >= 1 && n <= 5 && Math.floor(n) === n) return n;
    var text = String(value == null ? '' : value).toLowerCase();
    for (var i = 0; i < EXPERIENCE_OPTIONS.length; i++) {
      var option = EXPERIENCE_OPTIONS[i];
      if (text === option.label.toLowerCase() || text === option.value || text === option.level) return option.proficiency;
    }
    if (text === 'beginner') return 1;
    if (text === 'intermediate') return 3;
    if (text === 'advanced') return 5;
    return 3;
  }
  function proficiencyToLevel(proficiency) {
    var p = normalizeProficiency(proficiency);
    return p <= 2 ? 'beginner' : (p === 3 ? 'intermediate' : 'advanced');
  }
  function proficiencyProfile(value) {
    var p = normalizeProficiency(value);
    var option = EXPERIENCE_OPTIONS[p - 1];
    return {
      proficiency: p,
      level: proficiencyToLevel(p),
      lessonKey: p <= 2 ? 'lesson1' : (p === 3 ? 'lesson2' : (p === 4 ? 'lesson5' : 'lesson6')),
      profile: copy(option.profile)
    };
  }
  function experienceOption(value) {
    var p = normalizeProficiency(value);
    return EXPERIENCE_OPTIONS[p - 1] || EXPERIENCE_OPTIONS[2];
  }

  function tutorialTextForProfile(beat, proficiency) {
    var p = normalizeProficiency(proficiency);
    var depth = TUTORIAL_DEPTH_TEXT[beat.id];
    if (!depth) return beat.text;
    if (p <= 2) {
      var plain = 'In plain language: ' + depth.basic;
      return p === 1 ? beat.text + ' ' + plain : plain;
    }
    if (p === 3) return beat.text;
    if (p === 4) return depth.concise;
    return depth.concise + ' ' + depth.challenge;
  }

  function normalizeSettings(value) {
    var input = value && typeof value === 'object' ? value : {};
    var settings = copy(DEFAULT_SETTINGS);
    var speed = number(input.textSpeed, DEFAULT_SETTINGS.textSpeed);
    if (typeof input.textSpeed === 'string' && !isFinite(Number(input.textSpeed))) {
      speed = input.textSpeed === 'slow' ? 18 : (input.textSpeed === 'fast' ? 48 : 32);
    }
    settings.textSpeed = clamp(speed, 12, 60);
    ['instantText', 'muteBleeps', 'muteClicks', 'muteGame', 'reduceMotion', 'highContrast', 'dyslexiaFriendly', 'plainLanguage'].forEach(function (key) {
      if (input[key] != null) settings[key] = !!input[key];
    });
    ['bleepVolume', 'clickVolume', 'gameVolume'].forEach(function (key) {
      if (input[key] != null) settings[key] = clamp(number(input[key], DEFAULT_SETTINGS[key]), 0, 1);
    });
    if (['small', 'medium', 'large'].indexOf(input.fontScale) >= 0) settings.fontScale = input.fontScale;
    return settings;
  }

  function createProfile(value, settings) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      var input = Object.assign({}, value);
      if (settings) input.settings = settings;
      return normalizeProfile(input);
    }
    return normalizeProfile({ proficiency: value == null ? 3 : value, settings: settings || DEFAULT_SETTINGS });
  }
  function normalizeProfile(value) {
    var input = value && typeof value === 'object' ? value : {};
    var profile = proficiencyProfile(input.proficiency != null ? input.proficiency : (input.experience || 3));
    var tutorialBeat = input.tutorialBeat;
    if (tutorialBeat == null && input.tutorial && input.tutorial.tutorialBeat) tutorialBeat = input.tutorial.tutorialBeat;
    return {
      proficiency: profile.proficiency,
      level: profile.level,
      experience: input.experience || experienceOption(profile.proficiency).value,
      lessonProfile: profile.profile,
      lessonKey: profile.lessonKey,
      tutorialAccepted: input.tutorialAccepted == null ? null : !!input.tutorialAccepted,
      tutorialBeat: tutorialBeat == null ? 'welcome' : String(tutorialBeat),
      tutorialDirector: input.tutorialDirector && typeof input.tutorialDirector === 'object' && !Array.isArray(input.tutorialDirector) ? copy(input.tutorialDirector) : null,
      onboardingDone: !!input.onboardingDone,
      settings: normalizeSettings(input.settings || input.accessibility)
    };
  }
  function loadProfile(storage) {
    try {
      var raw = storage && storage.getItem ? storage.getItem(PROFILE_KEY) : null;
      if (!raw) return createProfile(3);
      return normalizeProfile(JSON.parse(raw));
    } catch (e) { return createProfile(3); }
  }
  function saveProfile(storage, profile) {
    var normalized = normalizeProfile(profile);
    try { if (storage && storage.setItem) storage.setItem(PROFILE_KEY, JSON.stringify(normalized)); }
    catch (e) { /* Storage is optional; the in-memory profile still works. */ }
    return normalized;
  }
  function getOnboardingNode(id) {
    if (!id) return null;
    return ONBOARDING_NODES[id] || ONBOARDING_NODES[String(id).replace(/^onboarding\./, '')] || null;
  }

  function playerFrom(context, seat) {
    var state = context && context.state;
    if (!state || !state.players) return null;
    seat = seat == null ? 0 : Number(seat);
    return state.players[seat] || null;
  }
  function eventMatches(beat, context) {
    var action = context.action || {};
    var event = context.event || {};
    var type = String(event.type || action.type || '').toLowerCase();
    var player = playerFrom(context, context.playerSeat == null ? 0 : context.playerSeat);
    var before = playerFrom(context, context.playerSeat == null ? 0 : context.playerSeat);
    if (context.before && context.before.players) {
      before = context.before.players[context.playerSeat == null ? 0 : context.playerSeat];
    }
    var afterTile = player ? Number(player.tile) : null;
    var beforeTile = before ? Number(before.tile) : null;
    var handGrew = !!(player && before && Number(player.handCount != null ? player.handCount : (player.hand || []).length) > Number(before.handCount != null ? before.handCount : (before.hand || []).length));
    if (beat.id === 'welcome') return !!context.matchStart;
    if (beat.id === 'first-roll') return String(action.type || '').toLowerCase() === 'roll' && Number(action.seat == null ? context.playerSeat || 0 : action.seat) === Number(context.playerSeat || 0);
    if (beat.id === 'snakes-ladders') return type === 'snake' || type === 'ladder' || type === 'snake_landing' || type === 'ladder_landing' || !!(event.snake || event.ladder);
    if (beat.id === 'card-draw') return type === 'draw' || type === 'card_draw' || handGrew || !!event.draw;
    if (beat.id === 'play-hold') {
      var playable = !!(player && (player.hand || []).some(function (card) { return card && !card.sticky && !card.passive && card.playable !== false; }));
      return type === 'play_card' || playable || !!event.playableCard || !!event.hold;
    }
    if (beat.id === 'opponent-turn') return Number(action.seat) > 0 || Number(context.state && context.state.turnIndex) > 0 || !!event.opponentTurn;
    if (beat.id === 'point-nemo') return type.indexOf('nemo') >= 0 || (afterTile != null && afterTile <= 0) || !!event.nemo;
    if (beat.id === 'sequence') return type.indexOf('sequence') >= 0 || (player && Number(player.seq || 0) > 0) || (afterTile != null && [3, 7, 13].indexOf(afterTile) >= 0) || !!event.sequence;
    if (beat.id === 'endgame') return type === 'endgame' || (afterTile != null && afterTile >= 88) || !!event.endgame;
    return false;
  }

  function TutorialDirector(options) {
    options = options || {};
    this.fallbackAfter = Math.max(1, number(options.fallbackAfter, 4));
    this.beats = TUTORIAL_BEATS;
    this.profile = options.profile || null;
    this.reset(options.saved || options.profile || null);
  }
  TutorialDirector.prototype.reset = function (saved) {
    saved = saved || {};
    var profile = this.profile && this.profile.proficiency != null ? this.profile : (saved.proficiency != null ? saved : (this.profile || saved));
    this.proficiency = normalizeProficiency(profile && profile.proficiency);
    var index = Number(saved.beatIndex);
    if (!isFinite(index) && saved.tutorialBeat) {
      for (var i = 0; i < this.beats.length; i++) if (this.beats[i].id === saved.tutorialBeat) index = i;
    }
    if (!isFinite(index)) index = 0;
    this.index = clamp(Math.floor(index), 0, this.beats.length - 1);
    this.completed = Array.isArray(saved.completed) ? saved.completed.slice() : [];
    this.skipped = Array.isArray(saved.skipped) ? saved.skipped.slice() : [];
    this.fallbackShown = saved.fallbackShown && typeof saved.fallbackShown === 'object' ? copy(saved.fallbackShown) : {};
    this.actionsSinceBeat = Math.max(0, number(saved.actionsSinceBeat, 0));
    this.active = saved.active !== false;
    this.finished = !!saved.finished;
    this.debriefing = !!saved.debriefing;
    this.current = this.beats[this.index] || null;
    return this;
  };
  TutorialDirector.prototype.event = function (beat, extra) {
    if (!beat) return null;
    var out = copy(beat);
    out.text = tutorialTextForProfile(beat, this.proficiency);
    out.plainText = 'In plain language: ' + TUTORIAL_DEPTH_TEXT[beat.id].basic;
    out.explanationDepth = this.proficiency <= 2 ? 'full' : (this.proficiency === 3 ? 'standard' : (this.proficiency === 4 ? 'concise' : 'challenge'));
    Object.keys(extra || {}).forEach(function (key) { out[key] = extra[key]; });
    out.beatIndex = this.index;
    out.tutorialBeat = beat.id;
    return out;
  };
  TutorialDirector.prototype.start = function (saved) {
    if (saved) this.reset(saved);
    this.active = true;
    this.finished = false;
    this.debriefing = false;
    return this.event(this.current, { matchStart: this.index === 0, live: this.index === 0 });
  };
  TutorialDirector.prototype.observe = function (context) {
    context = context || {};
    if (!this.active || !this.current) return null;
    if (context.gameover || (context.state && context.state.gameover) || context.phase === 'gameover' || this.current.id === 'debrief') {
      return this.debrief();
    }
    if (context.action) this.actionsSinceBeat += 1;
    if (eventMatches(this.current, context)) return this.event(this.current, { live: true, event: copy(context.event || context.action || {}) });
    if (this.actionsSinceBeat >= this.fallbackAfter && !this.fallbackShown[this.current.id]) {
      this.fallbackShown[this.current.id] = true;
      return this.event(this.current, { fallback: true, live: false });
    }
    return null;
  };
  TutorialDirector.prototype.complete = function () {
    if (!this.active || !this.current) return null;
    if (this.current.id === 'debrief') {
      this.active = false;
      this.finished = true;
      return null;
    }
    if (this.completed.indexOf(this.current.id) < 0) this.completed.push(this.current.id);
    this.index = Math.min(this.index + 1, this.beats.length - 1);
    this.current = this.beats[this.index];
    this.actionsSinceBeat = 0;
    return this.event(this.current, { live: false, fallback: false });
  };
  TutorialDirector.prototype.next = TutorialDirector.prototype.complete;
  TutorialDirector.prototype.debrief = function () {
    if (!this.active) return null;
    this.index = this.beats.length - 1;
    this.current = this.beats[this.index];
    this.debriefing = true;
    this.actionsSinceBeat = 0;
    return this.event(this.current, { debrief: true, remaining: this.beats.slice(0, -1).filter(function (beat) {
      return this.completed.indexOf(beat.id) < 0 && this.skipped.indexOf(beat.id) < 0;
    }, this).map(function (beat) { return { id: beat.id, text: beat.text }; }) });
  };
  TutorialDirector.prototype.skipChapter = function () {
    if (!this.active || !this.current) return null;
    var skipped = this.current;
    if (this.skipped.indexOf(skipped.id) < 0) this.skipped.push(skipped.id);
    var summary = 'Skipped: ' + skipped.text;
    var next = this.complete();
    return { beat: skipped, summary: summary, next: next };
  };
  TutorialDirector.prototype.skip = TutorialDirector.prototype.skipChapter;
  TutorialDirector.prototype.resume = function (saved) { return this.reset(saved); };
  TutorialDirector.prototype.toJSON = function () {
    return {
      active: this.active, finished: this.finished, debriefing: this.debriefing,
      proficiency: this.proficiency,
      beatIndex: this.index, tutorialBeat: this.current ? this.current.id : 'debrief',
      completed: this.completed.slice(), skipped: this.skipped.slice(),
      fallbackShown: copy(this.fallbackShown), actionsSinceBeat: this.actionsSinceBeat
    };
  };
  TutorialDirector.prototype.serialize = TutorialDirector.prototype.toJSON;

  function tutorialBeatById(id) {
    for (var i = 0; i < TUTORIAL_BEATS.length; i++) if (TUTORIAL_BEATS[i].id === id) return TUTORIAL_BEATS[i];
    return null;
  }

  return {
    PROFILE_KEY: PROFILE_KEY,
    OPENING_BEATS: OPENING_BEATS,
    EXPERIENCE_OPTIONS: EXPERIENCE_OPTIONS,
    TUTORIAL_OPTIONS: TUTORIAL_OPTIONS,
    TUTORIAL_READY_OPTIONS: TUTORIAL_READY_OPTIONS,
    ONBOARDING_NODES: ONBOARDING_NODES,
    TUTORIAL_BEATS: TUTORIAL_BEATS,
    TUTORIAL_DEPTH_TEXT: TUTORIAL_DEPTH_TEXT,
    GLOSSARY: GLOSSARY,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    tutorialTextForProfile: tutorialTextForProfile,
    normalizeProficiency: normalizeProficiency,
    proficiencyToLevel: proficiencyToLevel,
    proficiencyProfile: proficiencyProfile,
    profileForProficiency: proficiencyProfile,
    experienceOption: experienceOption,
    normalizeSettings: normalizeSettings,
    createProfile: createProfile,
    normalizeProfile: normalizeProfile,
    loadProfile: loadProfile,
    saveProfile: saveProfile,
    getOnboardingNode: getOnboardingNode,
    TutorialDirector: TutorialDirector,
    tutorialBeatById: tutorialBeatById
  };
});
