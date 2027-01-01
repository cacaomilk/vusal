/* VUSAL — modal Tutor Bot onboarding, bleeped dialogue, and match companion.
 * Presentation and sound live here; private game state stays in app.js.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    var onboarding = null;
    try { onboarding = require('./tutor_onboarding.js'); } catch (e) { onboarding = null; }
    module.exports = factory(onboarding);
  } else root.VusalTutorDialogue = factory(root.VusalTutorOnboarding || null);
})(typeof self !== 'undefined' ? self : globalThis, function (Onboarding) {
  'use strict';

  var FALLBACK_SETTINGS = { textSpeed: 32, instantText: false, muteBleeps: false, muteClicks: false, muteGame: false,
    bleepVolume: 0.35, clickVolume: 0.25, gameVolume: 0.5, reduceMotion: false,
    highContrast: false, fontScale: 'medium', dyslexiaFriendly: false, plainLanguage: false };
  var EXPERIENCE_OPTIONS = Onboarding ? Onboarding.EXPERIENCE_OPTIONS : [
    { label: 'Not at all', value: 'not-at-all', proficiency: 1, level: 'beginner', response: "No worries. We'll start from the very beginning. I'll explain each bit as it comes." },
    { label: 'Hardly', value: 'hardly', proficiency: 2, level: 'beginner', response: "Okay. I'll cover the basics and keep the jargon to a minimum." },
    { label: 'A bit', value: 'a-bit', proficiency: 3, level: 'intermediate', response: "Nice. I'll focus on the parts that usually trip people up." },
    { label: 'Quite a bit', value: 'quite-a-bit', proficiency: 4, level: 'advanced', response: "Great. I'll keep it short and point out the sharper edges." },
    { label: 'I know it well', value: 'i-know-it-well', proficiency: 5, level: 'advanced', response: "Then I'll keep this tight. Stop me if you want the deep dive." }
  ];
  var TUTORIAL_OPTIONS = Onboarding ? Onboarding.TUTORIAL_OPTIONS : [
    { label: 'Yes, show me the ropes', value: 'yes' }, { label: "No thanks, I've got this", value: 'no' }
  ];
  var TUTORIAL_READY_OPTIONS = Onboarding ? Onboarding.TUTORIAL_READY_OPTIONS : [
    { label: "Let's go", value: 'go' }, { label: 'Not yet.', value: 'later' }
  ];
  var OPENING_BEATS = Onboarding ? Onboarding.OPENING_BEATS : [
    { id: 'opening-experience', text: "Hey, I'm Tutor Bot! Say, uh... how experienced are you?", illustration: 'portrait' },
    { id: 'opening-correction', text: 'Ahem. Not like that.', illustration: 'portrait' },
    { id: 'opening-question', text: 'How much have you played VUSAL?', illustration: 'coach' }
  ];
  // The recorded introduction is a separate compatibility flow. The newer
  // onboarding graph above remains available to its explicit guided-tutorial
  // routes; these local-manifest lines must not be silently rewritten by it.
  var RETAINED_EXPERIENCE_OPTIONS = [
    { label: 'Not at all', value: 'not-at-all', proficiency: 1, level: 'beginner', responseId: 'tb_onboarding_response_not_at_all', response: "Alrighty, we'll start with the basics!", audio: 'tb_onboarding_response_not_at_all.mp3' },
    { label: 'Hardly', value: 'hardly', proficiency: 2, level: 'beginner', responseId: 'tb_onboarding_response_hardly', response: 'I see, I see. Some practice is in order!', audio: 'tb_onboarding_response_hardly.mp3' },
    { label: 'A bit', value: 'a-bit', proficiency: 3, level: 'intermediate', responseId: 'tb_onboarding_response_a_bit', response: "Good to hear, yupyup! I'll help you shake things up.", audio: 'tb_onboarding_response_a_bit.mp3' },
    { label: 'Quite a bit', value: 'quite-a-bit', proficiency: 4, level: 'advanced', responseId: 'tb_onboarding_response_quite_a_bit', response: "Now we're talking. I'll cover trickier stuff!", audio: 'tb_onboarding_response_quite_a_bit.mp3' },
    { label: 'A lot', value: 'a-lot', proficiency: 5, level: 'advanced', responseId: 'tb_onboarding_response_a_lot', response: "...you know you're not forced to play, right?", audio: 'tb_onboarding_response_a_lot.mp3' }
  ];
  var RETAINED_TUTORIAL_OPTIONS = [
    { label: 'Yes, tutorial', value: 'yes' },
    { label: "No thanks, I've got this", value: 'no' }
  ];
  var GLOSSARY = Onboarding && Onboarding.GLOSSARY ? Onboarding.GLOSSARY : [
    { term: 'Exact finish', text: 'Reach tile 100 exactly unless a card rule explicitly changes an overshoot.' },
    { term: 'Point Nemo', text: 'A pull back two tiles before the roll; landing on -9 is dangerous.' },
    { term: 'Sequence', text: 'Complete 3, then 7, then 13 on separate turns.' },
    { term: 'Play versus hold', text: 'Playing uses a card now; holding keeps it available later.' }
  ];

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function speechDuration(text) {
    var length = String(text == null ? '' : text).length;
    return Math.max(1200, Math.min(9000, length * 55));
  }
  function clockNow(win) {
    try {
      if (win && win.performance && typeof win.performance.now === 'function') return win.performance.now();
    } catch (e) {}
    return Date.now();
  }
  var AUDIO_STALL_TIMEOUT = 700;
  function audioClockPosition(audio) {
    if (!audio) return null;
    var current = Number(audio.currentTime);
    if (!isFinite(current) || current < 0 || audio.paused === true) return null;
    return current;
  }
  function audioProgress(audio, fallbackDuration) {
    var current = audioClockPosition(audio), duration = Number(audio && audio.duration);
    // A media element can exist without actually playing (for example when
    // autoplay is blocked). Never let its zero position pin the text at zero.
    if (current == null) return null;
    if (isFinite(duration) && duration > 0) {
      // While metadata is loading or the clip is still at its first frame,
      // the caller uses its bounded wall clock. Once audio advances, its own
      // position remains the source of truth.
      if (current <= 0) return null;
      return Math.max(0, Math.min(1, current / duration));
    }
    if (fallbackDuration > 0 && current > 0) return Math.max(0, Math.min(1, current / (fallbackDuration / 1000)));
    return null;
  }
  function resetTypeClock(controller) {
    controller.typeAudioLastPosition = null;
    controller.typeAudioLastChangeAt = controller.typeStartedAt || 0;
    controller.typeAudioStalled = false;
    controller.typeFallbackStartedAt = controller.typeStartedAt || 0;
    controller.typeFallbackStartProgress = 0;
  }
  function typewriterProgress(controller, index, textLength) {
    var now = clockNow(controller.window), audio = controller.typeAudio;
    var current = audioClockPosition(audio);
    if (current != null && (controller.typeAudioLastPosition == null || current !== controller.typeAudioLastPosition)) {
      controller.typeAudioLastPosition = current;
      controller.typeAudioLastChangeAt = now;
    }
    var position = audioProgress(audio, controller.typeFallbackDuration);
    var lastChange = controller.typeAudioLastChangeAt == null ? controller.typeStartedAt : controller.typeAudioLastChangeAt;
    // A clip can advance to a non-zero position and then freeze. Once its
    // clock has been still for a bounded interval, continue with a bounded
    // wall-clock fallback instead of pinning the visible text forever.
    if (!controller.typeAudioStalled && current != null && current > 0 && now - lastChange >= AUDIO_STALL_TIMEOUT) {
      controller.typeAudioStalled = true;
      controller.typeFallbackStartedAt = now;
      controller.typeFallbackStartProgress = textLength > 0 ? Math.max(0, Math.min(1, index / textLength)) : 0;
    }
    if (controller.typeAudioStalled) {
      var start = controller.typeFallbackStartProgress || 0;
      var remaining = Math.max(400, controller.typeFallbackDuration * (1 - start));
      return { progress: start + Math.max(0, now - controller.typeFallbackStartedAt) / remaining, fallback: true };
    }
    if (position == null) {
      return { progress: controller.typeFallbackDuration > 0 ? Math.max(0, now - controller.typeStartedAt) / controller.typeFallbackDuration : 1, fallback: true };
    }
    return { progress: position, fallback: false };
  }
  function copy(value) { return JSON.parse(JSON.stringify(value || {})); }
  function normalizeSettings(value) {
    if (Onboarding) return Onboarding.normalizeSettings(value);
    var out = copy(FALLBACK_SETTINGS), input = value || {};
    Object.keys(out).forEach(function (key) { if (input[key] != null) out[key] = input[key]; });
    out.textSpeed = Math.max(12, Math.min(60, Number(out.textSpeed) || 32));
    return out;
  }
  function proficiencyLevel(value) {
    if (Onboarding) return Onboarding.proficiencyToLevel(value);
    var n = Number(value) || 3;
    return n <= 2 ? 'beginner' : (n === 3 ? 'intermediate' : 'advanced');
  }
  function proficiencyNumber(value) {
    if (Onboarding) return Onboarding.normalizeProficiency(value);
    var n = Number(value);
    return n >= 1 && n <= 5 ? n : 3;
  }
  function profileFor(value, experience, tutorialAccepted, tutorialBeat, settings) {
    if (Onboarding) return Onboarding.createProfile({ proficiency: value, experience: experience,
      tutorialAccepted: tutorialAccepted, tutorialBeat: tutorialBeat, settings: settings });
    return { proficiency: proficiencyNumber(value), level: proficiencyLevel(value), experience: experience || '',
      tutorialAccepted: tutorialAccepted == null ? null : !!tutorialAccepted, tutorialBeat: tutorialBeat || 'welcome', settings: normalizeSettings(settings) };
  }

  function tutorialDeclined(result) {
    return !!(result && (result.declined || result.tutorialChoice === 'no' ||
      result.tutorialChoice === 'later' || result.tutorial === 'no'));
  }
  function finishOnboarding(options, result) {
    // A refusal is not a request to start a Tutor match. In particular, do not
    // call the app's onDone completion path: it starts a match and marks the
    // introduction complete. An explicit EXIT still uses the normal path.
    if (tutorialDeclined(result) && !result.exit) {
      result.declined = true;
      if (options.onDecline) options.onDecline(result);
      return;
    }
    if (options.onDone) options.onDone(result);
  }

  function illustrationHtml(type) {
    type = String(type || 'coach');
    var labels = {
      board: 'Board path from tile 1 to tile 100', card: 'A game card', cards: 'Private decision cards',
      snake: 'Snake moving a pawn backward', ladder: 'Ladder moving a pawn forward',
      nemo: 'Point Nemo below tile 1', turn: 'Roll the die and move', hand: 'Choose a card or end the turn',
      flag: 'Winning path', coach: 'Tutor Bot robot', portrait: 'Tutor Bot robot portrait',
      dice: 'Six die faces and a roll', sequence: 'Sequence from tile 3 to 7 to 13',
      endgame: 'Exact finish tiles 93 to 100 and the 99 snake', tile: 'Highlighted landing tile'
    };
    if (!labels[type]) type = 'coach';
    var body = '';
    if (type === 'portrait' || type === 'coach') {
      body = '<rect x="91" y="17" width="138" height="88" rx="8" fill="none" stroke="currentColor" stroke-width="3"/>' +
        '<path d="M160 17V7M150 7h20" stroke="currentColor" stroke-width="3"/>' +
        '<circle cx="130" cy="48" r="7" fill="currentColor"/><circle cx="190" cy="48" r="7" fill="currentColor"/>' +
        '<path d="M130 82h60" stroke="currentColor" stroke-width="3"/>' +
        '<text x="160" y="128" text-anchor="middle" font-family="monospace" font-size="12" font-weight="700" fill="currentColor">TUTOR BOT</text>';
    } else if (type === 'board' || type === 'tile') {
      body = '<rect x="12" y="18" width="296" height="70" fill="none" stroke="currentColor" stroke-width="2"/>' +
        '<path d="M25 75L82 42L145 72L211 32L292 61" fill="none" stroke="currentColor" stroke-width="3" stroke-dasharray="5 4"/>' +
        '<circle cx="25" cy="75" r="5" fill="currentColor"/><circle cx="82" cy="42" r="5" fill="currentColor"/>' +
        '<circle cx="145" cy="72" r="5" fill="currentColor"/><circle cx="211" cy="32" r="5" fill="currentColor"/>' +
        '<circle cx="292" cy="61" r="5" fill="currentColor"/>' +
        '<text x="160" y="108" text-anchor="middle" font-family="monospace" font-size="12" fill="currentColor">' + (type === 'tile' ? 'LANDING TILE' : '1 → 3 → 7 → 13 → 100') + '</text>';
    } else if (type === 'card' || type === 'cards' || type === 'hand') {
      var count = type === 'card' ? 1 : 3;
      for (var i = 0; i < count; i++) {
        var x = 160 - (count * 42) / 2 + i * 46;
        body += '<rect x="' + x + '" y="19" width="38" height="60" rx="3" fill="none" stroke="currentColor" stroke-width="2"/>' +
          '<text x="' + (x + 19) + '" y="57" text-anchor="middle" font-family="monospace" font-size="25" fill="currentColor">?</text>';
      }
      body += '<text x="160" y="103" text-anchor="middle" font-family="monospace" font-size="11" fill="currentColor">' + (type === 'hand' ? 'CARD / END TURN' : 'READ THE CARD') + '</text>';
    } else if (type === 'snake' || type === 'ladder') {
      if (type === 'snake') {
        body = '<path d="M65 22C250 22 55 92 245 92" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>' +
          '<path d="M235 78l18 14-20 7" fill="none" stroke="currentColor" stroke-width="4"/>' +
          '<circle cx="65" cy="22" r="8" fill="currentColor"/>';
      } else {
        body = '<path d="M105 105L145 15M215 105L255 15" stroke="currentColor" stroke-width="4"/>' +
          '<path d="M116 82h111M124 61h111M133 40h111M141 20h111" stroke="currentColor" stroke-width="3"/>' +
          '<path d="M245 28l10-18 10 18" fill="none" stroke="currentColor" stroke-width="4"/>';
      }
      body += '<text x="160" y="116" text-anchor="middle" font-family="monospace" font-size="10" fill="currentColor">' + (type === 'snake' ? 'MOVE BACKWARD' : 'MOVE FORWARD') + '</text>';
    } else if (type === 'nemo') {
      body = '<path d="M35 25h250M35 55h250M35 85h250" stroke="currentColor" stroke-width="2" stroke-dasharray="4 5"/>' +
        '<text x="160" y="50" text-anchor="middle" font-family="monospace" font-size="25" font-weight="700" fill="currentColor">−9 … 0</text>' +
        '<path d="M160 61v35m-10-10 10 10 10-10" fill="none" stroke="currentColor" stroke-width="3"/>';
    } else if (type === 'turn' || type === 'dice') {
      if (type === 'dice') {
        for (var d = 0; d < 6; d++) {
          var dx = 35 + d * 42;
          body += '<rect x="' + dx + '" y="30" width="30" height="30" rx="4" fill="none" stroke="currentColor" stroke-width="2"/>' +
            '<text x="' + (dx + 15) + '" y="51" text-anchor="middle" font-family="monospace" font-size="17" fill="currentColor">' + (d + 1) + '</text>';
        }
        body += '<text x="160" y="103" text-anchor="middle" font-family="monospace" font-size="11" fill="currentColor">ROLL → MOVE → RESOLVE</text>';
      } else {
        body = '<rect x="55" y="25" width="60" height="60" rx="4" fill="none" stroke="currentColor" stroke-width="3"/>' +
          '<circle cx="75" cy="45" r="4" fill="currentColor"/><circle cx="95" cy="65" r="4" fill="currentColor"/>' +
          '<path d="M145 55h105m-18-14 18 14-18 14" fill="none" stroke="currentColor" stroke-width="4"/>' +
          '<text x="160" y="108" text-anchor="middle" font-family="monospace" font-size="11" fill="currentColor">ROLL → MOVE</text>';
      }
    } else if (type === 'sequence') {
      body = '<path d="M45 75h230" stroke="currentColor" stroke-width="3" stroke-dasharray="5 4"/>' +
        '<circle cx="65" cy="75" r="12" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="160" cy="75" r="12" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="255" cy="75" r="12" fill="none" stroke="currentColor" stroke-width="3"/>' +
        '<text x="65" y="80" text-anchor="middle" font-family="monospace" font-size="15" fill="currentColor">3</text><text x="160" y="80" text-anchor="middle" font-family="monospace" font-size="15" fill="currentColor">7</text><text x="255" y="80" text-anchor="middle" font-family="monospace" font-size="15" fill="currentColor">13</text>' +
        '<text x="160" y="110" text-anchor="middle" font-family="monospace" font-size="10" fill="currentColor">SEPARATE TURNS</text>';
    } else if (type === 'endgame') {
      body = '<path d="M30 78h260" stroke="currentColor" stroke-width="3"/>' +
        '<text x="55" y="55" text-anchor="middle" font-family="monospace" font-size="13" fill="currentColor">93</text><text x="145" y="55" text-anchor="middle" font-family="monospace" font-size="13" fill="currentColor">99</text><text x="265" y="55" text-anchor="middle" font-family="monospace" font-size="13" fill="currentColor">100</text>' +
        '<path d="M145 62v32m-8-8 8 8 8-8" fill="none" stroke="currentColor" stroke-width="3"/><text x="160" y="108" text-anchor="middle" font-family="monospace" font-size="10" fill="currentColor">EXACT FINISH / 99 SNAKE</text>';
    } else if (type === 'flag') {
      body = '<path d="M80 105V15M80 18h120l-25 25 25 25H80" fill="none" stroke="currentColor" stroke-width="4"/>' +
        '<text x="160" y="112" text-anchor="middle" font-family="monospace" font-size="11" fill="currentColor">TILE 100 / WIN</text>';
    }
    // The robot caption sits below the robot, so give that illustration a
    // taller view box instead of clipping or overlapping the caption.
    var viewBox = (type === 'portrait' || type === 'coach') ? '0 0 320 140' : '0 0 320 120';
    return '<div class="tutor-illustration tutor-illustration-' + esc(type) + '">' +
      '<svg class="tutor-illustration-svg" viewBox="' + viewBox + '" role="img" aria-label="' + esc(labels[type]) + '">' + body + '</svg></div>';
  }

  function Controller(options) {
    options = options || {};
    this.document = options.document || (typeof document !== 'undefined' ? document : null);
    this.window = options.window || (typeof window !== 'undefined' ? window : null);
    this.root = options.root || (this.document ? this.document.getElementById('tutorDialogue') : null);
    this.onFocus = options.onFocus || function () {};
    this.onClose = options.onClose || null;
    this.onSettingsChange = options.onSettingsChange || null;
    this.onSkip = options.onSkip || null;
    this.setTimeout = options.setTimeout || (this.window && typeof this.window.setTimeout === 'function' ? this.window.setTimeout.bind(this.window) : (typeof setTimeout !== 'undefined' ? setTimeout : null));
    this.clearTimeout = options.clearTimeout || (this.window && typeof this.window.clearTimeout === 'function' ? this.window.clearTimeout.bind(this.window) : (typeof clearTimeout !== 'undefined' ? clearTimeout : null));
    this.now = options.now || function () { return Date.now(); };
    this.audioContext = null;
    this.recordedAudio = null;
    this.audioRequest = 0;
    this.audioDisabled = !!options.audioDisabled;
    this.settings = normalizeSettings(options.settings);
    this.soundEnabled = !this.settings.muteBleeps;
    this.active = false;
    this.mode = 'lines';
    this.lines = [];
    this.index = -1;
    this.current = null;
    this.node = null;
    this.nodeId = null;
    this.charIndex = 0;
    this.typing = false;
    this.timer = null;
    this.typeAudio = null;
    this.typeStartedAt = 0;
    this.typeFallbackDuration = 0;
    this.typeAudioLastPosition = null;
    this.typeAudioLastChangeAt = 0;
    this.typeAudioStalled = false;
    this.typeFallbackStartedAt = 0;
    this.typeFallbackStartProgress = 0;
    this.retainedIntro = false;
    this.onDone = null;
    this.onChoice = null;
    this.onExperience = null;
    this.onTutorialChoice = null;
    this.level = 'intermediate';
    this.proficiency = 3;
    this.experience = 'a-bit';
    this.tutorialChoice = null;
    this.tutorialOfferChoice = null;
    this.tutorialConfirmed = null;
    this.tutorialAccepted = null;
    this.tutorialBeat = 'welcome';
    this.selectedOption = null;
    this.nodeResult = {};
    this.skippedCurrent = false;
    this.exitRequested = false;
    this.history = [];
    this.historyOpen = false;
    this.settingsOpen = false;
    this.glossaryOpen = false;
    this.pauseOpen = false;
    this.lastAdvanceAt = -Infinity;
    this.lastChoiceAt = -Infinity;
    this.soundLockUntil = 0;
    this.focusedOption = -1;
    this.gamepadButtons = [];
    this.gamepadTimer = null;
    this.applySettingsToDocument();
    var self = this;
    if (this.root && this.root.addEventListener) {
      this.root.addEventListener('click', function (event) { self.handleClick(event); });
      this.root.addEventListener('input', function (event) { self.handleSettingInput(event); });
      this.root.addEventListener('change', function (event) { self.handleSettingInput(event); });
    }
    if (this.document && this.document.addEventListener) {
      this.document.addEventListener('keydown', function (event) { self.handleKey(event); });
    }
    if (this.root) {
      this.root.hidden = true;
      this.root.innerHTML = '';
      this.root.classList.remove('active');
    }
  }

  Controller.prototype.result = function () {
    var accepted = this.tutorialAccepted;
    if (accepted == null && this.tutorialOfferChoice != null) accepted = this.tutorialOfferChoice === 'yes';
    return {
      level: this.level, proficiency: this.proficiency, experience: this.experience,
      tutorial: this.tutorialChoice, tutorialConfirmed: this.tutorialConfirmed,
      tutorialAccepted: accepted, tutorialBeat: this.tutorialBeat,
      declined: this.tutorialChoice === 'no' || this.tutorialChoice === 'later',
      skipped: this.skippedCurrent, exit: !!this.exitRequested, settings: copy(this.settings),
      profile: profileFor(this.proficiency, this.experience, accepted, this.tutorialBeat, this.settings)
    };
  };
  Controller.prototype.prefersReducedMotion = function () {
    try {
      return !!(this.settings.reduceMotion || (this.window && typeof this.window.matchMedia === 'function' && this.window.matchMedia('(prefers-reduced-motion: reduce)').matches));
    } catch (e) { return !!this.settings.reduceMotion; }
  };
  Controller.prototype.applySettingsToDocument = function () {
    if (!this.document || !this.document.body) return;
    var body = this.document.body;
    body.classList.toggle('tutor-reduced-motion', !!this.settings.reduceMotion);
    body.classList.toggle('tutor-high-contrast', !!this.settings.highContrast);
    body.classList.toggle('tutor-font-small', this.settings.fontScale === 'small');
    body.classList.toggle('tutor-font-large', this.settings.fontScale === 'large');
    body.classList.toggle('tutor-dyslexia-friendly', !!this.settings.dyslexiaFriendly);
  };
  Controller.prototype.clearTimer = function () {
    if (this.timer != null && this.clearTimeout) this.clearTimeout(this.timer);
    this.timer = null;
  };
  Controller.prototype.reset = function () {
    this.stopRecordedAudio();
    this.clearTimer();
    this.typeAudio = null;
    this.typeStartedAt = 0;
    this.typeFallbackDuration = 0;
    this.typeAudioLastPosition = null;
    this.typeAudioLastChangeAt = 0;
    this.typeAudioStalled = false;
    this.typeFallbackStartedAt = 0;
    this.typeFallbackStartProgress = 0;
    if (this.gamepadTimer != null && this.clearTimeout) this.clearTimeout(this.gamepadTimer);
    this.gamepadTimer = null;
    this.active = false;
    this.typing = false;
    this.lines = [];
    this.index = -1;
    this.current = null;
    this.node = null;
    this.nodeId = null;
    this.onDone = null;
    this.onChoice = null;
    this.onExperience = null;
    this.onTutorialChoice = null;
    this.onSkip = null;
    this.historyOpen = false;
    this.settingsOpen = false;
    this.glossaryOpen = false;
    this.pauseOpen = false;
    this.focusedOption = -1;
    this.skippedCurrent = false;
    this.exitRequested = false;
    if (this.root) {
      this.root.hidden = true;
      this.root.innerHTML = '';
      this.root.classList.remove('active', 'modal-open', 'has-pause', 'has-settings', 'has-history', 'has-glossary');
      this.root.removeAttribute('aria-modal');
    }
    this.onFocus(null);
  };
  Controller.prototype.stop = function () {
    var wasActive = this.active;
    this.reset();
    if (wasActive && this.onClose) this.onClose('stop');
  };
  Controller.prototype.close = function () {
    var done = this.onDone, result = this.result(), wasActive = this.active;
    this.reset();
    if (wasActive && this.onClose) this.onClose('close');
    if (done) done(result);
  };
  Controller.prototype.start = function (lines, options) {
    options = options || {};
    this.retainedIntro = !!options.retainedIntro;
    this.reset();
    if (options.settings) this.updateSettings(options.settings, true);
    this.mode = options.mode || 'lines';
    this.lines = (lines || []).map(function (line) { return typeof line === 'string' ? { text: line } : line; });
    this.onDone = options.onDone || null;
    this.onChoice = options.onChoice || null;
    this.onSkip = options.onSkip || null;
    this.index = 0;
    this.history = [];
    this.nodeResult = {};
    this.active = this.lines.length > 0 && !!this.root;
    if (!this.active) {
      var done = this.onDone;
      this.onDone = null;
      if (done) done(this.result());
      return this;
    }
    this.showRoot();
    this.showCurrent();
    this.startGamepad();
    return this;
  };
  Controller.prototype.startOnboarding = function (options) {
    options = options || {};
    this.retainedIntro = false;
    this.reset();
    if (options.settings) this.updateSettings(options.settings, true);
    this.mode = 'onboarding';
    this.onDone = function (result) { finishOnboarding(options, result); };
    this.onChoice = options.onChoice || null;
    this.onExperience = options.onExperience || null;
    this.onTutorialChoice = options.onTutorialChoice || null;
    this.onSkip = options.onSkip || null;
    var profile = options.profile || null;
    this.proficiency = proficiencyNumber(profile && profile.proficiency != null ? profile.proficiency : 3);
    this.level = proficiencyLevel(this.proficiency);
    this.experience = profile && profile.experience ? profile.experience : EXPERIENCE_OPTIONS[this.proficiency - 1].value;
    this.tutorialChoice = null;
    this.tutorialOfferChoice = null;
    this.tutorialConfirmed = null;
    this.tutorialAccepted = profile && profile.tutorialAccepted != null ? profile.tutorialAccepted : null;
    this.tutorialBeat = profile && profile.tutorialBeat ? profile.tutorialBeat : 'welcome';
    this.selectedOption = null;
    this.nodeResult = {};
    this.history = [];
    this.active = !!this.root && !!Onboarding;
    if (!this.active) {
      // A small legacy fallback keeps old embeds usable if the pure module was
      // omitted. Current builds always load tutor_onboarding.js first.
      var self = this;
      this.active = !!this.root;
      this.lines = OPENING_BEATS.slice();
      this.index = 0;
      this.showRoot();
      this.showCurrent();
      return this;
    }
    this.showRoot();
    this.runNode('boot');
    this.startGamepad();
    return this;
  };
  Controller.prototype.startRetainedOnboarding = function (options) {
    options = options || {};
    var self = this, initial = options.profile || {};
    var initialProficiency = proficiencyNumber(initial.proficiency != null ? initial.proficiency : 3);
    this.level = proficiencyLevel(initialProficiency);
    this.proficiency = initialProficiency;
    this.experience = initial.experience || EXPERIENCE_OPTIONS[initialProficiency - 1].value;
    this.tutorialChoice = null;
    this.tutorialOfferChoice = null;
    this.tutorialConfirmed = null;
    this.tutorialAccepted = null;
    this.tutorialBeat = 'welcome';
    this.selectedOption = null;
    this.nodeResult = {};
    var lines = [
      { id: 'tb_onboarding_intro', text: "Hey, I'm Tutor Bot! Say, uh... how experienced are you?", audio: 'tb_onboarding_intro.mp3', illustration: 'portrait' },
      { id: 'tb_onboarding_correction', text: 'Ahem. Not like that.', audio: 'tb_onboarding_correction.mp3', illustration: 'portrait' },
      { id: 'tb_onboarding_experience_question', text: 'How much have you played VUSAL?', audio: 'tb_onboarding_experience_question.mp3', illustration: 'coach', options: RETAINED_EXPERIENCE_OPTIONS },
      { id: 'tb_onboarding_tutorial_question', text: 'And just to check, do you want a tutorial?', audio: 'tb_onboarding_tutorial_question.mp3', illustration: 'board', options: RETAINED_TUTORIAL_OPTIONS }
    ];
    return this.start(lines, {
      mode: 'lines', retainedIntro: true,
      settings: options.settings || (options.profile && options.profile.settings),
      onChoice: function (line, option) {
        if (line.id === 'tb_onboarding_experience_question') {
          self.level = option.level;
          self.proficiency = option.proficiency;
          self.experience = option.value;
          if (options.onExperience) options.onExperience(option.value, option.level, option);
          return [{ id: option.responseId, text: option.response, audio: option.audio, illustration: 'coach' }];
        }
        if (line.id === 'tb_onboarding_tutorial_question') {
          self.tutorialChoice = option.value;
          self.tutorialOfferChoice = option.value;
          self.tutorialAccepted = option.value === 'yes';
          self.tutorialConfirmed = option.value === 'yes';
          if (options.onTutorialChoice) options.onTutorialChoice(option.value, option);
          if (option.value === 'no') {
            return [{ id: 'tb_onboarding_response_tutorial_no', text: "No problem. I won't start the tutorial. Choose BOTS for a normal practice game.", illustration: 'coach' }];
          }
          return [{ id: 'tb_onboarding_response_tutorial_yes', text: "Let's walk on over to the board.", audio: 'tb_onboarding_response_tutorial_yes.mp3', illustration: 'board' }];
        }
        return null;
      },
      onDone: function (result) {
        result.retainedIntro = true;
        finishOnboarding(options, result);
      }
    });
  };
  Controller.prototype.startTutorial = function (beat, options) {
    options = options || {};
    var settings = normalizeSettings(options.settings || this.settings);
    var baseText = beat && beat.text ? beat.text : 'Tutorial coach.';
    var line = Object.assign({}, beat || {}, { baseText: baseText, text: settings.plainLanguage && beat && beat.plainText ? beat.plainText : baseText });
    return this.start([line], { mode: 'tutorial', settings: settings, onDone: options.onDone, onSkip: options.onSkip });
  };
  Controller.prototype.showRoot = function () {
    if (!this.root) return;
    this.root.hidden = false;
    this.root.classList.add('active', 'modal-open');
    this.root.setAttribute('aria-modal', 'true');
  };
  Controller.prototype.runNode = function (id) {
    if (!this.active) return;
    var node = Onboarding.getOnboardingNode(id);
    if (!node) { this.close(); return; }
    this.node = node;
    this.nodeId = node.id;
    if (node.response) {
      var option = this.selectedOption || EXPERIENCE_OPTIONS[this.proficiency - 1];
      this.lines = [{ id: 'proficiency-response', text: option.response, illustration: 'coach' }];
      this.index = 0;
      this.showCurrent();
      return;
    }
    if (!node.beats || !node.beats.length) {
      if (node.result) this.nodeResult = copy(node.result);
      if (node.next) this.runNode(node.next);
      else this.close();
      return;
    }
    this.lines = node.beats.map(function (line) { return Object.assign({}, line); });
    this.index = 0;
    this.showCurrent();
  };
  Controller.prototype.showCurrent = function (replay) {
    if (!this.active) return;
    if (this.index < 0 || this.index >= this.lines.length) {
      if (this.mode === 'onboarding') this.advanceNode();
      else this.close();
      return;
    }
    this.current = this.lines[this.index];
    if (this.mode === 'onboarding' && this.node) {
      this.current.nodeId = this.node.id;
      this.current.options = this.index === this.lines.length - 1 ? (this.node.options || []) : [];
      this.current.focus = this.current.focus || this.node.focus || null;
    }
    this.charIndex = 0;
    this.typing = true;
    this.typeStartedAt = clockNow(this.window);
    this.typeFallbackDuration = speechDuration(this.current.text);
    this.focusedOption = -1;
    this.renderShell();
    this.updateText();
    this.renderActions();
    this.playRecordedAudio();
    this.typeAudio = this.recordedAudio;
    this.typeStartedAt = clockNow(this.window);
    resetTypeClock(this);
    if (!replay) this.history.push({ speaker: 'Tutor Bot', text: String(this.current.text || '') });
    if (this.current.onShow) this.current.onShow(this.current);
    this.onFocus(this.current.focus ? this.current : null);
    if (this.settings.instantText || this.prefersReducedMotion()) this.finishTyping();
    else {
      this.focusControl();
      this.scheduleTick(0);
    }
  };
  Controller.prototype.advanceNode = function () {
    if (!this.active) return;
    if (this.mode !== 'onboarding') { this.close(); return; }
    if (this.node && this.node.next) this.runNode(this.node.next);
    else this.close();
  };
  Controller.prototype.renderShell = function () {
    if (!this.root || !this.current) return;
    var sound = this.settings.muteBleeps ? 'BLEEPS OFF' : 'BLEEPS ON';
    var illustration = illustrationHtml(this.current.illustration || 'portrait');
    this.root.innerHTML = '<div class="tutor-dialogue-backdrop" aria-hidden="true"></div>' +
      '<section class="tutor-intro-card tutor-modal-card" role="dialog" aria-modal="true" aria-labelledby="tutorDialogueTitle" tabindex="-1">' +
      '<div class="tutor-dialogue-speaker"><span class="tutor-bot-mark">TB</span><div class="tutor-dialogue-identity"><b id="tutorDialogueTitle">TUTOR BOT</b><small>BLEEPED DIALOGUE</small></div>' +
      '<button type="button" class="tutor-dialogue-sound" data-dialogue-sound aria-pressed="' + (!this.settings.muteBleeps ? 'true' : 'false') + '">' + sound + '</button></div>' +
      '<div class="tutor-dialogue-toolbar"><button type="button" class="ghost small" data-dialogue-history>HISTORY</button><button type="button" class="ghost small" data-dialogue-glossary>GLOSSARY</button><button type="button" class="ghost small" data-dialogue-settings>SETTINGS</button><button type="button" class="ghost small" data-dialogue-pause>PAUSE</button></div>' +
      '<div class="tutor-dialogue-illustration">' + illustration + '</div>' +
      '<p class="tutor-dialogue-text" aria-hidden="true"></p><div class="sr-only tutor-dialogue-announcement" aria-live="polite" aria-atomic="true"></div>' +
      '<div class="tutor-dialogue-options" role="group" aria-label="Choices" hidden></div>' +
      '<div class="tutor-dialogue-history" hidden></div>' +
      '<div class="tutor-dialogue-glossary" hidden></div>' +
      '<div class="tutor-dialogue-settings" hidden>' + this.settingsHtml() + '</div>' +
      '<div class="tutor-dialogue-pause" hidden><b>TUTOR BOT PAUSED</b><p>The match is paused. Nothing is timed.</p><div class="row"><button type="button" class="primary small" data-dialogue-resume>RESUME</button><button type="button" class="ghost small" data-dialogue-skip>SKIP CHAPTER</button><button type="button" class="ghost small" data-dialogue-settings>SETTINGS</button><button type="button" class="ghost small" data-dialogue-exit>EXIT TO MENU</button></div></div>' +
      '<div class="tutor-dialogue-footer"><span class="tutor-dialogue-hint">CLICK TO CONTINUE</span><div class="row"><button type="button" class="ghost small" data-dialogue-replay>REPLAY LINE</button><button type="button" class="ghost small" data-dialogue-skip>SKIP CHAPTER</button><button type="button" class="primary small" data-dialogue-next>SHOW FULL TEXT</button></div></div>' +
      '</section>';
    this.root.classList.toggle('has-history', this.historyOpen);
    this.root.classList.toggle('has-settings', this.settingsOpen);
    this.root.classList.toggle('has-glossary', this.glossaryOpen);
    this.root.classList.toggle('has-pause', this.pauseOpen);
    this.renderPanels();
  };
  Controller.prototype.settingsHtml = function () {
    var s = this.settings;
    function check(name, label, checked) {
      return '<label class="tutor-setting-check"><input type="checkbox" data-dialogue-setting="' + name + '"' + (checked ? ' checked' : '') + '> ' + label + '</label>';
    }
    function range(name, label, value) {
      return '<label class="tutor-setting-range">' + label + ' <output>' + value + '</output><input type="range" min="0" max="1" step="0.05" data-dialogue-setting="' + name + '" value="' + value + '"></label>';
    }
    return '<b>TUTOR ACCESSIBILITY</b>' +
      '<label class="tutor-setting-range">TEXT SPEED <output>' + s.textSpeed + ' chars/s</output><input type="range" min="12" max="60" step="1" data-dialogue-setting="textSpeed" value="' + s.textSpeed + '"></label>' +
      check('instantText', 'Instant text', s.instantText) +
      check('muteBleeps', 'Mute dialogue bleeps', s.muteBleeps) +
      check('muteClicks', 'Mute UI clicks', s.muteClicks) +
      check('muteGame', 'Mute game audio', s.muteGame) +
      range('bleepVolume', 'Dialogue volume', s.bleepVolume) + range('clickVolume', 'Click volume', s.clickVolume) + range('gameVolume', 'Game audio volume', s.gameVolume) +
      check('reduceMotion', 'Reduce motion', s.reduceMotion) + check('highContrast', 'High contrast', s.highContrast) +
      '<label class="tutor-setting-select">FONT SCALE <select data-dialogue-setting="fontScale"><option value="small"' + (s.fontScale === 'small' ? ' selected' : '') + '>Small</option><option value="medium"' + (s.fontScale === 'medium' ? ' selected' : '') + '>Medium</option><option value="large"' + (s.fontScale === 'large' ? ' selected' : '') + '>Large</option></select></label>' +
      check('dyslexiaFriendly', 'Dyslexia-friendly font', s.dyslexiaFriendly) +
      check('plainLanguage', 'Plain-language tutorial summaries', s.plainLanguage) +
      '<p class="muted">Text remains available without sound or motion. Proficiency never changes text speed.</p>' +
      '<button type="button" class="ghost small" data-dialogue-settings>CLOSE SETTINGS</button>';
  };
  Controller.prototype.renderPanels = function () {
    if (!this.root) return;
    var history = this.root.querySelector('.tutor-dialogue-history');
    if (history) {
      history.hidden = !this.historyOpen;
      history.innerHTML = '<b>DIALOGUE HISTORY</b>' + (this.history.length ? this.history.slice(-8).map(function (line) {
        return '<p><span>' + esc(line.speaker) + '</span> ' + esc(line.text) + '</p>';
      }).join('') : '<p>No lines yet.</p>') + '<button type="button" class="ghost small" data-dialogue-history>CLOSE HISTORY</button>';
    }
    var glossary = this.root.querySelector('.tutor-dialogue-glossary');
    if (glossary) {
      glossary.hidden = !this.glossaryOpen;
      if (!glossary.hidden) glossary.innerHTML = '<b>VUSAL GLOSSARY</b>' + GLOSSARY.map(function (entry) {
        return '<p><span>' + esc(entry.term) + '</span> ' + esc(entry.text) + '</p>';
      }).join('') + '<button type="button" class="ghost small" data-dialogue-glossary>CLOSE GLOSSARY</button>';
    }
    var settings = this.root.querySelector('.tutor-dialogue-settings');
    if (settings) { settings.hidden = !this.settingsOpen; if (!settings.hidden) settings.innerHTML = this.settingsHtml(); }
    var pause = this.root.querySelector('.tutor-dialogue-pause');
    if (pause) pause.hidden = !this.pauseOpen;
  };
  Controller.prototype.updateText = function () {
    if (!this.root || !this.current) return;
    var el = this.root.querySelector('.tutor-dialogue-text');
    var announcement = this.root.querySelector('.tutor-dialogue-announcement');
    var text = String(this.current.text || '');
    if (el) {
      el.textContent = text.slice(0, this.charIndex);
      el.classList.toggle('typing', this.typing);
      el.setAttribute('aria-label', text);
    }
    if (announcement && (!this.typing || this.charIndex === 0)) announcement.textContent = 'Tutor Bot: ' + text;
  };
  Controller.prototype.renderActions = function () {
    if (!this.root || !this.current) return;
    var options = this.root.querySelector('.tutor-dialogue-options');
    var next = this.root.querySelector('[data-dialogue-next]');
    var hint = this.root.querySelector('.tutor-dialogue-hint');
    if (!options || !next || !hint) return;
    if (this.typing) {
      options.hidden = true;
      next.hidden = false;
      next.textContent = 'SHOW FULL TEXT';
      hint.textContent = 'CLICK TO FINISH THE LINE';
      return;
    }
    var choices = this.current.options || [];
    if (choices.length) {
      options.hidden = false;
      options.innerHTML = choices.map(function (option, i) {
        return '<button type="button" class="tutor-dialogue-option" data-dialogue-option="' + esc(option.value) + '" data-option-index="' + i + '" style="--option-index:' + i + '"' + (option.disabled ? ' disabled' : '') + '>' + esc(option.label) + '</button>';
      }).join('');
      next.hidden = true;
      hint.textContent = 'CHOOSE AN OPTION · ARROW KEYS TO NAVIGATE';
    } else {
      options.hidden = true;
      next.hidden = false;
      var atEnd = this.retainedIntro ? this.index >= this.lines.length - 1 :
        (this.mode === 'onboarding' && this.index >= this.lines.length - 1 && !this.node.next);
      next.textContent = atEnd ? 'FINISH' : 'CONTINUE';
      hint.textContent = 'CLICK TO CONTINUE';
    }
  };
  Controller.prototype.focusControl = function () {
    if (!this.root || !this.current || !this.document || this.panelOpen()) return;
    if (this.root.contains(this.document.activeElement) && /input|textarea|select/i.test(this.document.activeElement.tagName || '')) return;
    var card = this.root.querySelector('.tutor-intro-card');
    if (card && card.focus && this.document.activeElement !== card) card.focus({ preventScroll: true });
  };
  Controller.prototype.scheduleTick = function (delay) {
    if (!this.active || !this.typing || !this.setTimeout || this.panelOpen()) return;
    this.clearTimer();
    var self = this;
    this.timer = this.setTimeout(function () { self.typeTick(); }, Math.max(0, delay));
  };
  Controller.prototype.typeTick = function () {
    if (!this.active || !this.typing || !this.current) return;
    var text = String(this.current.text || '');
    if (!text.length || this.charIndex >= text.length) { this.finishTyping(); return; }
    var recordedLine = !!this.current.audio;
    if (recordedLine) {
      var timing = typewriterProgress(this, this.charIndex, text.length);
      var usingFallback = timing.fallback, progress = timing.progress;
      progress = Math.max(0, Math.min(1, progress));
      var previous = this.charIndex;
      var next = progress >= 1 ? text.length : Math.floor(progress * text.length);
      if (next < previous) next = previous;
      // A failed, absent, or stalled clip must not leave an empty dialogue
      // frozen at character zero. Advancing audio still supplies the pace.
      if (usingFallback && previous === 0 && next === 0) next = 1;
      this.charIndex = next;
      this.updateText();
      if (progress >= 1 || this.charIndex >= text.length) { this.finishTyping(); return; }
      this.scheduleTick(32);
      return;
    }
    var chunk = Math.max(1, Math.min(4, Math.round(this.settings.textSpeed / 8)));
    var start = this.charIndex;
    this.charIndex = Math.min(text.length, start + chunk);
    this.updateText();
    if (!this.settings.muteBleeps) this.beep(text.slice(start, this.charIndex));
    if (this.charIndex >= text.length) { this.finishTyping(); return; }
    var delay = (this.charIndex - start) * 1000 / this.settings.textSpeed;
    var revealed = text.slice(start, this.charIndex);
    if (revealed.indexOf('...') >= 0) delay += 360;
    else if (/[.!?]/.test(revealed)) delay += 230;
    else if (/[,;:—]/.test(revealed)) delay += 120;
    this.scheduleTick(delay);
  };
  Controller.prototype.finishTyping = function () {
    if (!this.current) return;
    this.clearTimer();
    this.typeAudio = null;
    this.charIndex = String(this.current.text || '').length;
    this.typing = false;
    this.updateText();
    this.renderActions();
    var announcement = this.root && this.root.querySelector('.tutor-dialogue-announcement');
    if (announcement) announcement.textContent = 'Tutor Bot: ' + String(this.current.text || '');
    this.focusControl();
  };
  Controller.prototype.advance = function () {
    if (!this.active || this.panelOpen()) return;
    var now = this.now();
    if (now - this.lastAdvanceAt < 150) return;
    this.lastAdvanceAt = now;
    this.playClick();
    if (this.typing) { this.finishTyping(); return; }
    if (this.current && this.current.options && this.current.options.length) return;
    this.stopRecordedAudio();
    if (this.mode === 'onboarding') {
      if (this.index < this.lines.length - 1) { this.index += 1; this.showCurrent(); }
      else this.advanceNode();
    } else {
      this.index += 1;
      if (this.index >= this.lines.length) this.close();
      else this.showCurrent();
    }
  };
  Controller.prototype.choose = function (value) {
    if (!this.active || this.typing || !this.current || this.panelOpen()) return;
    var choices = this.current.options || [];
    var option = null;
    for (var i = 0; i < choices.length; i++) if (String(choices[i].value) === String(value) && !choices[i].disabled) { option = choices[i]; break; }
    if (!option) return;
    var now = this.now();
    if (now - this.lastChoiceAt < 150) return;
    this.lastChoiceAt = now;
    this.playClick();
    this.stopRecordedAudio();
    var line = this.current, nextLines = null;
    if (this.mode === 'onboarding') {
      if (line.nodeId === 'onboarding.firstContact') {
        this.proficiency = proficiencyNumber(option.proficiency);
        this.level = proficiencyLevel(this.proficiency);
        this.experience = option.value;
        this.selectedOption = option;
        if (this.onExperience) this.onExperience(option.value, option.proficiency, option);
      } else if (line.nodeId === 'onboarding.tutorialOffer') {
        this.tutorialOfferChoice = option.value;
        this.tutorialChoice = option.value;
        this.tutorialAccepted = option.value === 'yes';
        if (this.onTutorialChoice) this.onTutorialChoice(option.value, option);
      } else if (line.nodeId === 'onboarding.tutorialYes') {
        this.tutorialConfirmed = option.value === 'go';
        this.tutorialChoice = option.value === 'go' ? 'yes' : 'later';
        this.tutorialAccepted = option.value === 'go';
      }
      var next = option.next || (this.node && this.node.next);
      if (line.nodeId === 'onboarding.firstContact') next = 'onboarding.proficiencyResponse';
      if (!this.active || this.current !== line) return;
      if (next) this.runNode(next);
      else this.advanceNode();
      return;
    }
    if (this.onChoice) nextLines = this.onChoice(line, option);
    if (!nextLines && option.next) nextLines = typeof option.next === 'function' ? option.next() : option.next;
    if (nextLines && !Array.isArray(nextLines) && nextLines.lines) nextLines = nextLines.lines;
    if (Array.isArray(nextLines) && nextLines.length) this.lines = this.lines.slice(0, this.index + 1).concat(nextLines, this.lines.slice(this.index + 1));
    if (!this.active || this.current !== line) return;
    this.index += 1;
    if (this.index >= this.lines.length) this.close();
    else this.showCurrent();
  };
  Controller.prototype.replay = function () {
    if (!this.active || !this.current) return;
    this.clearTimer();
    this.stopRecordedAudio();
    this.typing = true;
    this.charIndex = 0;
    this.typeStartedAt = clockNow(this.window);
    this.typeFallbackDuration = speechDuration(this.current.text);
    this.updateText();
    this.renderActions();
    this.playRecordedAudio();
    this.typeAudio = this.recordedAudio;
    this.typeStartedAt = clockNow(this.window);
    resetTypeClock(this);
    if (this.settings.instantText || this.prefersReducedMotion()) this.finishTyping();
    else this.scheduleTick(0);
  };
  Controller.prototype.skipChapter = function () {
    if (!this.active) return;
    this.skippedCurrent = true;
    if (this.onSkip) this.onSkip(this.current, this.result());
    this.playClick();
    this.close();
  };
  Controller.prototype.exit = function () {
    if (!this.active) return;
    this.exitRequested = true;
    this.playClick();
    this.close();
  };
  Controller.prototype.panelOpen = function () {
    return !!(this.historyOpen || this.settingsOpen || this.glossaryOpen || this.pauseOpen);
  };
  Controller.prototype.closePanel = function () {
    var name = this.historyOpen ? 'history' : (this.settingsOpen ? 'settings' : (this.glossaryOpen ? 'glossary' : 'pause'));
    this.togglePanel(name);
    return name;
  };
  Controller.prototype.togglePanel = function (name) {
    if (!this.active) return;
    var wasOpen = name === 'history' ? this.historyOpen : (name === 'settings' ? this.settingsOpen : (name === 'glossary' ? this.glossaryOpen : this.pauseOpen));
    this.historyOpen = name === 'history' && !wasOpen;
    this.settingsOpen = name === 'settings' && !wasOpen;
    this.glossaryOpen = name === 'glossary' && !wasOpen;
    this.pauseOpen = name === 'pause' && !wasOpen;
    if (this.panelOpen()) this.clearTimer();
    this.root.classList.toggle('has-history', this.historyOpen);
    this.root.classList.toggle('has-settings', this.settingsOpen);
    this.root.classList.toggle('has-glossary', this.glossaryOpen);
    this.root.classList.toggle('has-pause', this.pauseOpen);
    this.renderPanels();
    if (!this.panelOpen()) {
      if (this.typing) this.scheduleTick(70);
      this.focusControl();
      return;
    }
    var panel = this.root.querySelector(this.pauseOpen ? '.tutor-dialogue-pause' : (this.settingsOpen ? '.tutor-dialogue-settings' : (this.glossaryOpen ? '.tutor-dialogue-glossary' : '.tutor-dialogue-history')));
    var control = panel && panel.querySelector('button:not([disabled]), input:not([disabled]), select:not([disabled])');
    if (control && control.focus) control.focus({ preventScroll: true });
  };
  Controller.prototype.handleClick = function (event) {
    if (!this.active) return;
    var target = event.target;
    var button = target && target.closest ? target.closest('button') : null;
    if (button) {
      var option = button.getAttribute('data-dialogue-option');
      if (option != null) { event.preventDefault(); this.choose(option); return; }
      if (button.hasAttribute('data-dialogue-sound')) { this.toggleSound(); return; }
      if (button.hasAttribute('data-dialogue-history')) { this.togglePanel('history'); return; }
      if (button.hasAttribute('data-dialogue-glossary')) { this.togglePanel('glossary'); return; }
      if (button.hasAttribute('data-dialogue-settings')) { this.togglePanel('settings'); return; }
      if (button.hasAttribute('data-dialogue-pause')) { this.togglePanel('pause'); return; }
      if (button.hasAttribute('data-dialogue-resume')) { this.togglePanel('pause'); return; }
      if (button.hasAttribute('data-dialogue-replay')) { this.replay(); return; }
      if (button.hasAttribute('data-dialogue-skip')) { this.skipChapter(); return; }
      if (button.hasAttribute('data-dialogue-exit')) { this.exit(); return; }
      if (button.hasAttribute('data-dialogue-next')) { this.advance(); return; }
      return;
    }
    if (target && target.closest && target.closest('input, textarea, select, summary')) return;
    if (this.panelOpen()) return;
    if (this.current && this.current.options && this.current.options.length && !this.typing) return;
    this.advance();
  };
  Controller.prototype.handleKey = function (event) {
    if (!this.active) return;
    var target = event.target;
    if (event.key === 'Tab' && this.panelOpen() && this.root && this.document) {
      var openPanel = this.root.querySelector(this.pauseOpen ? '.tutor-dialogue-pause' : (this.settingsOpen ? '.tutor-dialogue-settings' : (this.glossaryOpen ? '.tutor-dialogue-glossary' : '.tutor-dialogue-history')));
      var panelControls = openPanel ? Array.prototype.slice.call(openPanel.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled])')).filter(function (el) { return !el.closest('[hidden]'); }) : [];
      if (!panelControls.length) { event.preventDefault(); return; }
      var panelFirst = panelControls[0], panelLast = panelControls[panelControls.length - 1], panelActive = this.document.activeElement;
      if (event.shiftKey && (panelActive === panelFirst || !openPanel.contains(panelActive))) { event.preventDefault(); panelLast.focus(); return; }
      if (!event.shiftKey && (panelActive === panelLast || !openPanel.contains(panelActive))) { event.preventDefault(); panelFirst.focus(); return; }
      return;
    }
    if (event.key === 'Tab' && this.root && this.document) {
      var focusable = Array.prototype.slice.call(this.root.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]')).filter(function (el) { return !el.closest('[hidden]'); });
      if (!focusable.length) { event.preventDefault(); this.focusControl(); return; }
      var first = focusable[0], last = focusable[focusable.length - 1], active = this.document.activeElement;
      if (event.shiftKey && (active === first || !this.root.contains(active))) { event.preventDefault(); last.focus(); return; }
      if (!event.shiftKey && (active === last || !this.root.contains(active))) { event.preventDefault(); first.focus(); return; }
      if (active === this.root.querySelector('.tutor-intro-card')) { event.preventDefault(); (event.shiftKey ? last : first).focus(); return; }
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      if (this.panelOpen()) this.closePanel();
      else this.togglePanel('pause');
      return;
    }
    if (target && /input|textarea|select/i.test(target.tagName || '')) return;
    if (this.panelOpen()) return;
    var choices = this.current && this.current.options ? this.current.options : [];
    if (!this.typing && choices.length && /^(ArrowDown|ArrowRight|ArrowUp|ArrowLeft)$/.test(event.key)) {
      event.preventDefault();
      var direction = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : -1;
      var next = this.focusedOption < 0 ? (direction > 0 ? 0 : choices.length - 1) : (this.focusedOption + direction + choices.length) % choices.length;
      this.focusOption(next);
      return;
    }
    if ((event.key === 'Enter' || event.key === ' ') && target && target.closest && target.closest('button')) {
      var optionButton = target.closest('[data-dialogue-option]');
      var nextButton = target.closest('[data-dialogue-next]');
      if (optionButton) { event.preventDefault(); this.choose(optionButton.getAttribute('data-dialogue-option')); return; }
      if (nextButton) { event.preventDefault(); this.advance(); return; }
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (choices.length && !this.typing) { this.focusOption(this.focusedOption < 0 ? 0 : this.focusedOption); return; }
      this.advance();
      return;
    }
    if (/^[1-5]$/.test(event.key) && choices.length && !this.typing) {
      var option = choices[Number(event.key) - 1];
      if (option) { event.preventDefault(); this.choose(option.value); }
    }
  };
  Controller.prototype.focusOption = function (index) {
    if (!this.root) return;
    var buttons = this.root.querySelectorAll('.tutor-dialogue-option');
    if (!buttons.length) return;
    this.focusedOption = (index + buttons.length) % buttons.length;
    if (buttons[this.focusedOption] && buttons[this.focusedOption].focus) buttons[this.focusedOption].focus({ preventScroll: true });
  };
  Controller.prototype.handleGamepadPanel = function (button) {
    if (!this.panelOpen()) return false;
    if (button === 1 || button === 9) { this.closePanel(); return true; }
    var panel = this.root.querySelector(this.pauseOpen ? '.tutor-dialogue-pause' : (this.settingsOpen ? '.tutor-dialogue-settings' : (this.glossaryOpen ? '.tutor-dialogue-glossary' : '.tutor-dialogue-history')));
    if (!panel) return true;
    var controls = Array.prototype.slice.call(panel.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled])')).filter(function (el) { return !el.closest('[hidden]'); });
    if (!controls.length) return true;
    var active = this.document && this.document.activeElement;
    var index = controls.indexOf(active);
    if ([12, 13, 14, 15].indexOf(button) >= 0 && active && active.matches && active.matches('input[type="range"], select')) {
      var directionValue = button === 12 || button === 14 ? -1 : 1;
      if (active.matches('input[type="range"]')) {
        var step = Number(active.step) || 1;
        active.value = String(Math.max(Number(active.min), Math.min(Number(active.max), Number(active.value) + directionValue * step)));
        active.dispatchEvent(new this.window.Event('input', { bubbles: true }));
      } else {
        active.selectedIndex = (active.selectedIndex + directionValue + active.options.length) % active.options.length;
        active.dispatchEvent(new this.window.Event('change', { bubbles: true }));
      }
      return true;
    }
    if ([12, 13, 14, 15].indexOf(button) >= 0) {
      var direction = button === 12 || button === 14 ? -1 : 1;
      index = (index < 0 ? (direction > 0 ? 0 : controls.length - 1) : index + direction + controls.length) % controls.length;
      controls[index].focus({ preventScroll: true });
      return true;
    }
    if (button === 0) {
      if (index >= 0 && active.tagName === 'BUTTON') active.click();
      else if (index >= 0 && active.type === 'checkbox') active.click();
      else controls[0].focus({ preventScroll: true });
    }
    return true;
  };
  Controller.prototype.handleGamepad = function (button) {
    if (!this.active) return;
    if (this.handleGamepadPanel(button)) return;
    if (button === 9) { this.togglePanel('pause'); return; }
    var choices = this.current && this.current.options ? this.current.options : [];
    if (!this.typing && choices.length && (button === 12 || button === 13 || button === 14 || button === 15)) {
      var direction = button === 12 || button === 14 ? -1 : 1;
      this.focusOption(this.focusedOption < 0 ? (direction > 0 ? 0 : choices.length - 1) : this.focusedOption + direction);
      return;
    }
    if (button === 0) {
      if (choices.length && !this.typing) {
        if (this.focusedOption < 0) this.focusOption(0);
        else this.choose(choices[this.focusedOption].value);
      } else this.advance();
    } else if (button === 1) this.togglePanel('pause');
  };
  Controller.prototype.startGamepad = function () {
    var nav = this.window && this.window.navigator;
    if (!nav || typeof nav.getGamepads !== 'function' || !this.setTimeout) return;
    var self = this;
    function poll() {
      if (!self.active) { self.gamepadTimer = null; return; }
      try {
        var pads = nav.getGamepads() || [];
        for (var i = 0; i < pads.length; i++) {
          var pad = pads[i];
          if (!pad || !pad.buttons) continue;
          for (var b = 0; b < pad.buttons.length; b++) {
            var pressed = !!(pad.buttons[b] && pad.buttons[b].pressed);
            if (pressed && !self.gamepadButtons[b]) self.handleGamepad(b);
            self.gamepadButtons[b] = pressed;
          }
        }
      } catch (e) {}
      self.gamepadTimer = self.setTimeout(poll, 60);
    }
    poll();
  };
  Controller.prototype.handleSettingInput = function (event) {
    var input = event.target;
    if (!input || !input.getAttribute) return;
    var key = input.getAttribute('data-dialogue-setting');
    if (!key) return;
    var value = input.type === 'checkbox' ? input.checked : input.value;
    var patch = {}; patch[key] = value;
    this.updateSettings(patch);
  };
  Controller.prototype.updateSettings = function (patch, silent) {
    var next = Object.assign({}, this.settings, patch || {});
    var previousPlainLanguage = !!this.settings.plainLanguage;
    var previousMute = !!this.settings.muteBleeps;
    this.settings = normalizeSettings(next);
    this.soundEnabled = !this.settings.muteBleeps;
    if (this.settings.muteBleeps && !previousMute && typeof this.stopRecordedAudio === 'function') {
      this.stopRecordedAudio();
      if (this.typing) this.finishTyping();
    }
    if (this.settings.muteClicks) this.soundLockUntil = 0;
    this.applySettingsToDocument();
    if (this.current && this.mode === 'tutorial' && this.current.baseText && previousPlainLanguage !== !!this.settings.plainLanguage) {
      this.current.text = this.settings.plainLanguage && this.current.plainText ? this.current.plainText : this.current.baseText;
      this.finishTyping();
    }
    if (this.onSettingsChange && silent !== true) this.onSettingsChange(this.settings, false);
    if (this.root && this.settingsOpen) {
      var panel = this.root.querySelector('.tutor-dialogue-settings');
      if (panel) panel.innerHTML = this.settingsHtml();
      var sound = this.root.querySelector('[data-dialogue-sound]');
      if (sound) { sound.textContent = this.settings.muteBleeps ? 'BLEEPS OFF' : 'BLEEPS ON'; sound.setAttribute('aria-pressed', this.settings.muteBleeps ? 'false' : 'true'); }
    }
  };
  Controller.prototype.toggleSound = function () {
    var muting = !this.settings.muteBleeps;
    this.updateSettings({ muteBleeps: muting });
    if (muting) {
      this.stopRecordedAudio();
      if (this.typing) this.finishTyping();
    } else {
      this.playClick();
      if (this.active && this.current && this.current.audio) {
        this.playRecordedAudio();
        this.typeAudio = this.recordedAudio;
        this.typeStartedAt = clockNow(this.window);
        resetTypeClock(this);
        if (this.typing) this.scheduleTick(0);
      }
    }
  };
  Controller.prototype.recordedAudioPath = function (filename) {
    if (!filename) return '';
    var w = this.window, name = String(filename), embedded = w && w.VUSAL_AUDIO_FILES;
    if (w && w.VusalMatchFirstTutorial && w.VusalMatchFirstTutorial.audioPath) {
      return w.VusalMatchFirstTutorial.audioPath(filename, w);
    }
    if (embedded) {
      var literal = name.replace(/\.wav$/i, '');
      if (Object.prototype.hasOwnProperty.call(embedded, literal) && embedded[literal]) return embedded[literal];
      if (Object.prototype.hasOwnProperty.call(embedded, name) && embedded[name]) return embedded[name];
      return '';
    }
    if (!/\.wav$/i.test(name)) name += '.wav';
    return 'assets/audio/' + name;
  };
  Controller.prototype.stopRecordedAudio = function () {
    this.audioRequest = (this.audioRequest || 0) + 1;
    this.typeAudio = null;
    if (this.recordedAudio) {
      try { this.recordedAudio.pause(); } catch (e) {}
      try { this.recordedAudio.currentTime = 0; } catch (e) {}
    }
    this.recordedAudio = null;
  };
  Controller.prototype.playRecordedAudio = function () {
    this.stopRecordedAudio();
    if (this.settings.muteBleeps || this.audioDisabled || !this.current || !this.current.audio ||
        !this.window || typeof this.window.Audio !== 'function') return false;
    var src = this.recordedAudioPath(this.current.audio);
    if (!src) return false;
    var self = this, request = this.audioRequest, line = this.current, audio = null;
    try {
      audio = new this.window.Audio(src);
      this.recordedAudio = audio;
      audio.preload = 'auto';
      function fallback() {
        if (request !== self.audioRequest || self.current !== line) return;
        self.recordedAudio = null;
        if (self.typeAudio === audio) self.typeAudio = null;
        // Keep the exact text and let the bounded text-only clock continue.
        if (self.typing) self.scheduleTick(0);
      }
      audio.onended = function () {
        if (request !== self.audioRequest || self.current !== line) return;
        self.recordedAudio = null;
        if (self.typeAudio === audio) self.typeAudio = null;
        if (self.typing) self.finishTyping();
      };
      audio.onerror = fallback;
      var playing = audio.play();
      if (playing && playing.catch) playing.catch(fallback);
      return true;
    } catch (e) {
      if (this.recordedAudio === audio) this.recordedAudio = null;
      if (this.typeAudio === audio) this.typeAudio = null;
      if (this.typing) this.scheduleTick(0);
      return false;
    }
  };
  Controller.prototype.ensureAudio = function (kind) {
    if (this.audioDisabled) return null;
    if (kind === 'bleep' && this.settings.muteBleeps) return null;
    if (kind === 'click' && this.settings.muteClicks) return null;
    var w = this.window;
    var AudioContext = w && (w.AudioContext || w.webkitAudioContext);
    if (!AudioContext) return null;
    try {
      if (!this.audioContext) this.audioContext = new AudioContext();
      if (this.audioContext.state === 'suspended' && this.audioContext.resume) {
        var resumed = this.audioContext.resume();
        if (resumed && resumed.catch) resumed.catch(function () {});
      }
      return this.audioContext;
    } catch (e) { return null; }
  };
  Controller.prototype.tone = function (frequency, duration, type, volume, kind) {
    kind = kind || 'bleep';
    if (kind === 'bleep' && (this.settings.muteBleeps || this.now() < this.soundLockUntil)) return;
    if (kind === 'click' && this.settings.muteClicks) return;
    var ctx = this.ensureAudio(kind);
    if (!ctx) return;
    try {
      var oscillator = ctx.createOscillator(), gain = ctx.createGain(), now = ctx.currentTime;
      oscillator.type = type || 'sine';
      oscillator.frequency.setValueAtTime(frequency, now);
      var level = kind === 'click' ? this.settings.clickVolume : this.settings.bleepVolume;
      if (volume != null) level *= volume;
      gain.gain.setValueAtTime(Math.max(0.0001, level * 0.08), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      oscillator.connect(gain); gain.connect(ctx.destination);
      oscillator.start(now); oscillator.stop(now + duration);
    } catch (e) { /* Audio is an enhancement; dialogue remains usable. */ }
  };
  Controller.prototype.beep = function (characters) {
    var text = String(characters || 'a');
    var code = text.charCodeAt(0) || 97;
    var full = this.current && this.current.text ? String(this.current.text) : '';
    var atEnd = !!full && this.charIndex >= full.length;
    var question = /\?$/.test(text) || (atEnd && /\?$/.test(full));
    var ellipsis = text.indexOf('...') >= 0 || (atEnd && full.indexOf('...') >= 0);
    var statement = /[.]$/.test(text) || (atEnd && /[.]$/.test(full));
    var frequency = 330 + (code % 7) * 28;
    if (question) frequency += 45;
    else if (ellipsis) frequency -= 35;
    else if (statement) frequency -= 20;
    this.tone(frequency, 0.026, 'sine', 1, 'bleep');
  };
  Controller.prototype.playClick = function () {
    if (!this.settings.muteClicks) this.soundLockUntil = this.now() + 80;
    this.tone(210, 0.035, 'triangle', 1, 'click');
  };

  /* A small, non-modal speech companion for an active match. It uses the same
   * independent audio settings but does not trap focus or pause the game. */
  function Companion(options) {
    options = options || {};
    this.document = options.document || (typeof document !== 'undefined' ? document : null);
    this.window = options.window || (typeof window !== 'undefined' ? window : null);
    this.root = options.root || (this.document ? this.document.getElementById('tutorCompanion') : null);
    this.onTalk = options.onTalk || function () { return 'I am here when you want a hint.'; };
    this.onAnimate = options.onAnimate || function () {};
    this.onSettingsChange = options.onSettingsChange || null;
    this.setTimeout = options.setTimeout || (this.window && typeof this.window.setTimeout === 'function' ? this.window.setTimeout.bind(this.window) : (typeof setTimeout !== 'undefined' ? setTimeout : null));
    this.clearTimeout = options.clearTimeout || (this.window && typeof this.window.clearTimeout === 'function' ? this.window.clearTimeout.bind(this.window) : (typeof clearTimeout !== 'undefined' ? clearTimeout : null));
    this.now = options.now || function () { return Date.now(); };
    this.audioContext = null;
    this.audioDisabled = !!options.audioDisabled;
    this.settings = normalizeSettings(options.settings);
    this.soundEnabled = !this.settings.muteBleeps;
    this.visible = false;
    this.messageTimer = null;
    this.speakingTimer = null;
    this.typeTimer = null;
    this.fullText = '';
    this.charIndex = 0;
    this.typing = false;
    var self = this;
    if (this.root && this.root.addEventListener) this.root.addEventListener('click', function (event) { self.handleClick(event); });
    this.renderShell();
    if (this.root) this.root.hidden = true;
  }
  Companion.prototype.ensureAudio = Controller.prototype.ensureAudio;
  Companion.prototype.tone = Controller.prototype.tone;
  Companion.prototype.beep = Controller.prototype.beep;
  Companion.prototype.playClick = Controller.prototype.playClick;
  Companion.prototype.applySettingsToDocument = Controller.prototype.applySettingsToDocument;
  Companion.prototype.updateSettings = Controller.prototype.updateSettings;
  Companion.prototype.renderShell = function () {
    if (!this.root) return;
    this.root.classList.remove('has-message');
    this.root.innerHTML = '<button type="button" class="tutor-companion-icon" data-companion-talk aria-label="Ask Tutor Bot for a hint" aria-expanded="false" aria-controls="tutorCompanionCopy" title="Ask Tutor Bot">TB</button>' +
      '<div class="tutor-companion-copy" id="tutorCompanionCopy" hidden><div class="tutor-companion-meta"><b>TUTOR BOT</b><button type="button" class="tutor-companion-sound" data-companion-sound aria-pressed="' + (!this.settings.muteBleeps ? 'true' : 'false') + '">' + (this.settings.muteBleeps ? 'BLEEPS OFF' : 'BLEEPS ON') + '</button><button type="button" class="tutor-companion-dismiss" data-companion-dismiss aria-label="Dismiss Tutor Bot message" title="Dismiss message">×</button></div><p class="tutor-companion-text" aria-live="polite"></p></div>';
  };
  Companion.prototype.cancelTimers = function () {
    [this.messageTimer, this.speakingTimer, this.typeTimer].forEach(function (timer) { if (timer != null && this.clearTimeout) this.clearTimeout(timer); }, this);
    this.messageTimer = null; this.speakingTimer = null; this.typeTimer = null;
  };
  Companion.prototype.setVisible = function (visible) {
    this.visible = !!visible;
    if (this.root) this.root.hidden = !this.visible;
    if (!this.visible) this.clearMessage();
  };
  Companion.prototype.clearMessage = function () {
    this.cancelTimers();
    this.typing = false;
    if (!this.root) return;
    var copyNode = this.root.querySelector('.tutor-companion-copy'), text = this.root.querySelector('.tutor-companion-text'), icon = this.root.querySelector('.tutor-companion-icon');
    if (copyNode) copyNode.hidden = true;
    if (text) text.textContent = '';
    if (icon) { icon.classList.remove('speaking'); icon.setAttribute('aria-expanded', 'false'); }
    this.root.classList.remove('has-message');
  };
  Companion.prototype.stop = function () { this.setVisible(false); };
  Companion.prototype.finishTyping = function () {
    if (this.typeTimer != null && this.clearTimeout) this.clearTimeout(this.typeTimer);
    this.typeTimer = null; this.typing = false; this.charIndex = this.fullText.length;
    var text = this.root && this.root.querySelector('.tutor-companion-text');
    if (text) text.textContent = this.fullText;
    this.scheduleAutoHide();
  };
  Companion.prototype.typeTick = function () {
    if (!this.typing) return;
    var start = this.charIndex;
    this.charIndex = Math.min(this.fullText.length, start + 4);
    var text = this.root && this.root.querySelector('.tutor-companion-text');
    if (text) text.textContent = this.fullText.slice(0, this.charIndex);
    if (!this.settings.muteBleeps) this.beep(this.fullText.slice(start, this.charIndex));
    if (this.charIndex >= this.fullText.length) { this.finishTyping(); return; }
    var self = this;
    this.typeTimer = this.setTimeout(function () { self.typeTick(); }, 4 * 1000 / this.settings.textSpeed);
  };
  Companion.prototype.scheduleAutoHide = function () {
    if (this.messageTimer != null && this.clearTimeout) this.clearTimeout(this.messageTimer);
    this.messageTimer = null;
    if (!this.autoHide || !this.setTimeout) return;
    var self = this;
    this.messageTimer = this.setTimeout(function () { self.messageTimer = null; self.clearMessage(); }, this.autoHide);
  };
  Companion.prototype.say = function (text, options) {
    options = options || {};
    var value = String(text == null ? '' : text).trim();
    if (!value || !this.root) return false;
    this.clearMessage();
    this.visible = true; this.root.hidden = false; this.root.classList.add('has-message');
    var copyNode = this.root.querySelector('.tutor-companion-copy'), textNode = this.root.querySelector('.tutor-companion-text'), icon = this.root.querySelector('.tutor-companion-icon');
    if (copyNode) copyNode.hidden = false;
    if (textNode) textNode.textContent = '';
    if (icon) { icon.classList.add('speaking'); icon.setAttribute('aria-expanded', 'true'); }
    this.fullText = value; this.charIndex = 0; this.typing = true; this.autoHide = options.autoHide == null ? 8000 : Number(options.autoHide);
    this.playClick();
    if (this.onAnimate) this.onAnimate(options.animation || options.focus || null);
    var self = this;
    if (this.settings.instantText) this.finishTyping();
    else this.typeTimer = this.setTimeout(function () { self.typeTick(); }, 70);
    if (this.speakingTimer != null && this.clearTimeout) this.clearTimeout(this.speakingTimer);
    this.speakingTimer = this.setTimeout(function () { if (self.root) { var current = self.root.querySelector('.tutor-companion-icon'); if (current) current.classList.remove('speaking'); } }, 900);
    return true;
  };
  Companion.prototype.toggleSound = function () {
    this.updateSettings({ muteBleeps: !this.settings.muteBleeps });
    var button = this.root && this.root.querySelector('[data-companion-sound]');
    if (button) { button.textContent = this.settings.muteBleeps ? 'BLEEPS OFF' : 'BLEEPS ON'; button.setAttribute('aria-pressed', this.settings.muteBleeps ? 'false' : 'true'); }
  };
  Companion.prototype.handleClick = function (event) {
    var target = event.target, button = target && target.closest ? target.closest('button') : null;
    if (!button || !this.root || !this.root.contains(button)) return;
    if (button.hasAttribute('data-companion-dismiss')) { this.clearMessage(); return; }
    if (button.hasAttribute('data-companion-sound')) { this.toggleSound(); return; }
    if (!button.hasAttribute('data-companion-talk')) return;
    if (this.typing) { this.finishTyping(); return; }
    var result = this.onTalk() || {};
    if (typeof result === 'string') result = { text: result };
    this.say(result.text || 'I am here when you want a hint.', result);
  };

  function create(options) { return new Controller(options); }
  function createCompanion(options) { return new Companion(options); }

  return {
    create: create, createCompanion: createCompanion, Controller: Controller, Companion: Companion,
    EXPERIENCE_OPTIONS: EXPERIENCE_OPTIONS, TUTORIAL_OPTIONS: TUTORIAL_OPTIONS,
    TUTORIAL_READY_OPTIONS: TUTORIAL_READY_OPTIONS, OPENING_BEATS: OPENING_BEATS,
    RETAINED_EXPERIENCE_OPTIONS: RETAINED_EXPERIENCE_OPTIONS, RETAINED_TUTORIAL_OPTIONS: RETAINED_TUTORIAL_OPTIONS,
    GLOSSARY: GLOSSARY, illustrationHtml: illustrationHtml
  };
});
