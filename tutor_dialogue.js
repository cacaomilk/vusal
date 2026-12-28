/* VUSAL — bleeped Tutor Bot introduction and compact match speech.
 * Presentation and sound live here; private game state stays in app.js.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.VusalTutorDialogue = factory();
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  var EXPERIENCE_OPTIONS = [
    { label: 'Not at all', value: 'not-at-all', level: 'beginner', responseId: 'tb_onboarding_response_not_at_all', response: "Alrighty, we'll start with the basics!", audio: 'tb_onboarding_response_not_at_all.mp3' },
    { label: 'Hardly', value: 'hardly', level: 'beginner', responseId: 'tb_onboarding_response_hardly', response: 'I see, I see. Some practice is in order!', audio: 'tb_onboarding_response_hardly.mp3' },
    { label: 'A bit', value: 'a-bit', level: 'intermediate', responseId: 'tb_onboarding_response_a_bit', response: "Good to hear, yupyup! I'll help you shake things up.", audio: 'tb_onboarding_response_a_bit.mp3' },
    { label: 'Quite a bit', value: 'quite-a-bit', level: 'advanced', responseId: 'tb_onboarding_response_quite_a_bit', response: "Now we're talking. I'll cover trickier stuff!", audio: 'tb_onboarding_response_quite_a_bit.mp3' },
    { label: 'A lot', value: 'a-lot', level: 'advanced', responseId: 'tb_onboarding_response_a_lot', response: "...you know you're not forced to play, right?", audio: 'tb_onboarding_response_a_lot.mp3' }
  ];
  // The retained source ends at the recorded yes response. The later no
  // branch is intentionally not part of this introduction.
  var TUTORIAL_OPTIONS = [
    { label: 'Yes, tutorial', value: 'yes' }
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
  function audioProgress(audio, fallbackDuration) {
    if (!audio) return null;
    var current = Number(audio.currentTime), duration = Number(audio.duration);
    if (!isFinite(current) || current < 0) return null;
    if (isFinite(duration) && duration > 0) return Math.max(0, Math.min(1, current / duration));
    if (fallbackDuration > 0) return Math.max(0, Math.min(1, current / (fallbackDuration / 1000)));
    return null;
  }

  function illustrationHtml(type) {
    type = String(type || 'coach');
    var labels = {
      board: 'Board path from tile 1 to tile 100', card: 'A game card', cards: 'Private decision cards',
      snake: 'Snake moving a pawn backward', ladder: 'Ladder moving a pawn forward',
      nemo: 'Point Nemo below tile 1', turn: 'Roll the die and move', hand: 'Choose a card or end the turn',
      flag: 'Winning path', coach: 'Tutor Bot robot', portrait: 'Tutor Bot robot portrait'
    };
    if (!labels[type]) type = 'coach';
    var body = '';
    if (type === 'portrait' || type === 'coach') {
      body = '<rect x="91" y="17" width="138" height="88" rx="8" fill="none" stroke="currentColor" stroke-width="3"/>' +
        '<path d="M160 17V7M150 7h20" stroke="currentColor" stroke-width="3"/>' +
        '<circle cx="130" cy="48" r="7" fill="currentColor"/><circle cx="190" cy="48" r="7" fill="currentColor"/>' +
        '<path d="M130 82h60" stroke="currentColor" stroke-width="3"/>' +
        '<text x="160" y="108" text-anchor="middle" font-family="monospace" font-size="12" font-weight="700" fill="currentColor">TUTOR BOT</text>';
    } else if (type === 'board') {
      body = '<rect x="12" y="18" width="296" height="70" fill="none" stroke="currentColor" stroke-width="2"/>' +
        '<path d="M25 75L82 42L145 72L211 32L292 61" fill="none" stroke="currentColor" stroke-width="3" stroke-dasharray="5 4"/>' +
        '<circle cx="25" cy="75" r="5" fill="currentColor"/><circle cx="82" cy="42" r="5" fill="currentColor"/>' +
        '<circle cx="145" cy="72" r="5" fill="currentColor"/><circle cx="211" cy="32" r="5" fill="currentColor"/>' +
        '<circle cx="292" cy="61" r="5" fill="currentColor"/>' +
        '<text x="160" y="108" text-anchor="middle" font-family="monospace" font-size="12" fill="currentColor">1 → 3 → 7 → 13 → 100</text>';
    } else if (type === 'card' || type === 'cards') {
      var count = type === 'cards' ? 3 : 2;
      for (var i = 0; i < count; i++) {
        var x = 160 - (count * 42) / 2 + i * 46;
        body += '<rect x="' + x + '" y="19" width="38" height="60" rx="3" fill="none" stroke="currentColor" stroke-width="2"/>' +
          '<text x="' + (x + 19) + '" y="57" text-anchor="middle" font-family="monospace" font-size="25" fill="currentColor">?</text>';
      }
      body += '<text x="160" y="103" text-anchor="middle" font-family="monospace" font-size="11" fill="currentColor">' + (type === 'cards' ? 'PRIVATE DECISIONS' : 'READ THE CARD') + '</text>';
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
    } else if (type === 'turn') {
      body = '<rect x="55" y="25" width="60" height="60" rx="4" fill="none" stroke="currentColor" stroke-width="3"/>' +
        '<circle cx="75" cy="45" r="4" fill="currentColor"/><circle cx="95" cy="65" r="4" fill="currentColor"/>' +
        '<path d="M145 55h105m-18-14 18 14-18 14" fill="none" stroke="currentColor" stroke-width="4"/>' +
        '<text x="160" y="108" text-anchor="middle" font-family="monospace" font-size="11" fill="currentColor">ROLL → MOVE</text>';
    } else if (type === 'hand') {
      body = '<rect x="70" y="22" width="42" height="62" fill="none" stroke="currentColor" stroke-width="2"/>' +
        '<rect x="139" y="22" width="42" height="62" fill="none" stroke="currentColor" stroke-width="2"/>' +
        '<rect x="208" y="22" width="42" height="62" fill="none" stroke="currentColor" stroke-width="2"/>' +
        '<text x="160" y="108" text-anchor="middle" font-family="monospace" font-size="11" fill="currentColor">CARD / END TURN</text>';
    } else if (type === 'flag') {
      body = '<path d="M80 105V15M80 18h120l-25 25 25 25H80" fill="none" stroke="currentColor" stroke-width="4"/>' +
        '<text x="160" y="112" text-anchor="middle" font-family="monospace" font-size="11" fill="currentColor">TILE 100 / WIN</text>';
    }
    return '<div class="tutor-illustration tutor-illustration-' + esc(type) + '">' +
      '<svg class="tutor-illustration-svg" viewBox="0 0 320 120" role="img" aria-label="' + esc(labels[type]) + '">' + body + '</svg></div>';
  }

  function Controller(options) {
    options = options || {};
    this.document = options.document || (typeof document !== 'undefined' ? document : null);
    this.window = options.window || (typeof window !== 'undefined' ? window : null);
    this.root = options.root || (this.document ? this.document.getElementById('tutorDialogue') : null);
    this.onFocus = options.onFocus || function () {};
    this.onClose = options.onClose || null;
    this.setTimeout = options.setTimeout || (this.window && typeof this.window.setTimeout === 'function' ? this.window.setTimeout.bind(this.window) : (typeof setTimeout !== 'undefined' ? setTimeout : null));
    this.clearTimeout = options.clearTimeout || (this.window && typeof this.window.clearTimeout === 'function' ? this.window.clearTimeout.bind(this.window) : (typeof clearTimeout !== 'undefined' ? clearTimeout : null));
    this.audioContext = null;
    this.recordedAudio = null;
    this.audioRequest = 0;
    this.audioDisabled = !!options.audioDisabled;
    this.soundEnabled = options.soundEnabled !== false;
    this.active = false;
    this.lines = [];
    this.index = -1;
    this.current = null;
    this.charIndex = 0;
    this.typing = false;
    this.timer = null;
    this.typeAudio = null;
    this.typeStartedAt = 0;
    this.typeFallbackDuration = 0;
    this.onDone = null;
    this.onChoice = null;
    this.level = 'beginner';
    this.experience = '';
    this.tutorialChoice = null;
    var self = this;
    if (this.root && this.root.addEventListener) {
      this.root.addEventListener('click', function (event) { self.handleClick(event); });
    }
    if (this.document && this.document.addEventListener) {
      this.document.addEventListener('keydown', function (event) { self.handleKey(event); });
    }
    if (this.root) {
      this.root.hidden = true;
      this.root.innerHTML = '';
    }
  }

  Controller.prototype.result = function () {
    return { level: this.level, experience: this.experience, tutorial: this.tutorialChoice };
  };

  Controller.prototype.prefersReducedMotion = function () {
    try {
      if (this.document && this.document.body && this.document.body.classList &&
          (this.document.body.classList.contains('reduce-motion') || this.document.body.classList.contains('reduced-motion'))) return true;
      return !!(this.window && typeof this.window.matchMedia === 'function' && this.window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) { return false; }
  };

  Controller.prototype.reset = function () {
    this.stopRecordedAudio();
    if (this.timer != null && this.clearTimeout) this.clearTimeout(this.timer);
    this.timer = null;
    this.typeAudio = null;
    this.typeStartedAt = 0;
    this.typeFallbackDuration = 0;
    this.active = false;
    this.typing = false;
    this.lines = [];
    this.index = -1;
    this.current = null;
    this.onDone = null;
    this.onChoice = null;
    if (this.root) {
      this.root.hidden = true;
      this.root.innerHTML = '';
      this.root.classList.remove('active');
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
    this.reset();
    this.lines = (lines || []).slice();
    this.onDone = options.onDone || null;
    this.onChoice = options.onChoice || null;
    this.index = 0;
    this.active = this.lines.length > 0 && !!this.root;
    if (!this.active) {
      var done = this.onDone;
      this.onDone = null;
      if (done) done(this.result());
      return this;
    }
    this.ensureAudio();
    this.root.hidden = false;
    this.root.classList.add('active');
    this.showCurrent();
    return this;
  };

  Controller.prototype.startOnboarding = function (options) {
    options = options || {};
    var self = this;
    this.level = 'beginner';
    this.experience = '';
    this.tutorialChoice = null;
    var lines = [
      { id: 'tb_onboarding_intro', text: "Hey, I'm Tutor Bot! Say, uh... how experienced are you?", audio: 'tb_onboarding_intro.mp3', illustration: 'portrait' },
      { id: 'tb_onboarding_correction', text: 'Ahem. Not like that.', audio: 'tb_onboarding_correction.mp3', illustration: 'portrait' },
      { id: 'tb_onboarding_experience_question', text: 'How much have you played VUSAL?', audio: 'tb_onboarding_experience_question.mp3', illustration: 'coach', options: EXPERIENCE_OPTIONS },
      { id: 'tb_onboarding_tutorial_question', text: 'And just to check, do you want a tutorial?', audio: 'tb_onboarding_tutorial_question.mp3', illustration: 'board', options: TUTORIAL_OPTIONS }
    ];
    return this.start(lines, {
      onChoice: function (line, option) {
        if (line.id === 'tb_onboarding_experience_question') {
          self.level = option.level;
          self.experience = option.value;
          if (options.onExperience) options.onExperience(option.value, option.level);
          return [{ id: option.responseId, text: option.response, audio: option.audio, illustration: 'coach' }];
        }
        if (line.id === 'tb_onboarding_tutorial_question') {
          self.tutorialChoice = option.value;
          if (options.onTutorialChoice) options.onTutorialChoice(option.value);
          return [{ id: 'tb_onboarding_response_tutorial_yes', text: "Let's walk on over to the board.", audio: 'tb_onboarding_response_tutorial_yes.mp3', illustration: 'board' }];
        }
        return null;
      },
      onDone: options.onDone
    });
  };

  Controller.prototype.showCurrent = function () {
    if (!this.active || this.index < 0 || this.index >= this.lines.length) {
      this.close();
      return;
    }
    this.current = this.lines[this.index];
    this.charIndex = 0;
    this.typing = true;
    this.typeStartedAt = clockNow(this.window);
    this.typeFallbackDuration = speechDuration(this.current.text);
    this.renderShell();
    this.updateText();
    this.renderActions();
    this.playRecordedAudio();
    this.typeAudio = this.recordedAudio;
    this.typeStartedAt = clockNow(this.window);
    if (this.current.onShow) this.current.onShow(this.current);
    this.onFocus(this.current.focus || null);
    if (this.prefersReducedMotion()) {
      this.charIndex = String(this.current.text || '').length;
      this.typing = false;
      this.typeAudio = null;
      this.updateText();
      this.renderActions();
    }
    this.focusControl();
    if (!this.typing) return;
    this.scheduleTick(0);
  };

  Controller.prototype.renderShell = function () {
    if (!this.root || !this.current) return;
    var sound = this.soundEnabled ? 'SOUND ON' : 'SOUND OFF';
    // Onboarding is a sequential panel in the setup screen, never a modal.
    // Keeping one text node and one set of controls avoids overlapping portraits,
    // illustrations, spotlight layers, and board-covering speech.
    this.root.innerHTML = '<section class="tutor-intro-card" role="region" aria-label="Tutor Bot introduction">' +
      '<div class="tutor-dialogue-speaker"><span class="tutor-bot-mark">TB</span><div class="tutor-dialogue-identity"><b>TUTOR BOT</b><small>BLEEPED INTRODUCTION</small></div>' +
      '<button type="button" class="tutor-dialogue-sound" data-dialogue-sound aria-pressed="' + (this.soundEnabled ? 'true' : 'false') + '">' + sound + '</button></div>' +
      '<p class="tutor-dialogue-text" aria-live="polite"></p>' +
      '<div class="tutor-dialogue-options" hidden></div>' +
      '<div class="tutor-dialogue-footer"><span class="tutor-dialogue-hint">CLICK TO CONTINUE</span>' +
      '<button type="button" class="primary small" data-dialogue-next>SHOW FULL TEXT</button></div>' +
      '</section>';
  };

  Controller.prototype.updateText = function () {
    if (!this.root || !this.current) return;
    var el = this.root.querySelector('.tutor-dialogue-text');
    if (!el) return;
    var text = String(this.current.text || '');
    el.textContent = text.slice(0, this.charIndex);
    el.classList.toggle('typing', this.typing);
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
        return '<button type="button" class="tutor-dialogue-option" data-dialogue-option="' + esc(option.value) + '" style="--option-index:' + i + '"' + (option.disabled ? ' disabled' : '') + '>' + esc(option.label) + '</button>';
      }).join('');
      next.hidden = true;
      hint.textContent = 'CHOOSE AN OPTION';
    } else {
      options.hidden = true;
      next.hidden = false;
      next.textContent = this.index >= this.lines.length - 1 ? 'FINISH' : 'CONTINUE';
      hint.textContent = 'CLICK TO CONTINUE';
    }
  };

  Controller.prototype.focusControl = function () {
    if (!this.root || !this.current || !this.document) return;
    // Do not steal focus from the setup controls or scroll the page when a
    // new line appears. Keyboard users can Tab into the non-modal panel.
    if (!this.root.contains(this.document.activeElement)) return;
    var target = null;
    if (!this.typing && this.current.options && this.current.options.length) {
      var options = this.root.querySelector('.tutor-dialogue-options');
      if (options && options.querySelector) target = options.querySelector('button:not([disabled])');
    }
    if (!target) target = this.root.querySelector('[data-dialogue-next]');
    if (target && target.focus && this.document && this.document.activeElement !== target) target.focus();
  };

  Controller.prototype.scheduleTick = function (delay) {
    if (!this.active || !this.typing || !this.setTimeout) return;
    if (this.timer != null && this.clearTimeout) this.clearTimeout(this.timer);
    var self = this;
    this.timer = this.setTimeout(function () { self.typeTick(); }, delay);
  };

  Controller.prototype.typeTick = function () {
    if (!this.active || !this.typing || !this.current) return;
    var text = String(this.current.text || '');
    if (!text.length || this.charIndex >= text.length) { this.finishTyping(); return; }
    var progress = audioProgress(this.typeAudio, this.typeFallbackDuration);
    if (progress == null) {
      var elapsed = Math.max(0, clockNow(this.window) - this.typeStartedAt);
      progress = this.typeFallbackDuration > 0 ? elapsed / this.typeFallbackDuration : 1;
    }
    progress = Math.max(0, Math.min(1, progress));
    var previous = this.charIndex;
    var next = progress >= 1 ? text.length : Math.floor(progress * text.length);
    if (next < previous) next = previous;
    if (!this.typeAudio && previous === 0 && next === 0 && text.length) next = 1;
    this.charIndex = next;
    this.updateText();
    if (this.soundEnabled && !(this.current && this.current.audio) && next > previous) this.beep(text.charAt(next - 1));
    if (progress >= 1 || this.charIndex >= text.length) { this.finishTyping(); return; }
    this.scheduleTick(32);
  };

  Controller.prototype.finishTyping = function () {
    if (!this.current) return;
    if (this.timer != null && this.clearTimeout) this.clearTimeout(this.timer);
    this.timer = null;
    this.typeAudio = null;
    this.charIndex = String(this.current.text || '').length;
    this.typing = false;
    this.updateText();
    this.renderActions();
    this.focusControl();
  };

  Controller.prototype.advance = function () {
    if (!this.active) return;
    this.playClick();
    if (this.typing) { this.finishTyping(); return; }
    if (this.current && this.current.options && this.current.options.length) return;
    this.stopRecordedAudio();
    this.index += 1;
    if (this.index >= this.lines.length) this.close();
    else this.showCurrent();
  };

  Controller.prototype.choose = function (value) {
    if (!this.active || this.typing || !this.current) return;
    var choices = this.current.options || [];
    var option = null;
    for (var i = 0; i < choices.length; i++) {
      if (String(choices[i].value) === String(value) && !choices[i].disabled) { option = choices[i]; break; }
    }
    if (!option) return;
    this.playClick();
    this.stopRecordedAudio();
    var line = this.current, nextLines = null;
    if (this.onChoice) nextLines = this.onChoice(line, option);
    if (!nextLines && option.next) nextLines = typeof option.next === 'function' ? option.next() : option.next;
    if (nextLines && !Array.isArray(nextLines) && nextLines.lines) nextLines = nextLines.lines;
    if (Array.isArray(nextLines) && nextLines.length) {
      this.lines = this.lines.slice(0, this.index + 1).concat(nextLines, this.lines.slice(this.index + 1));
    }
    if (!this.active || this.current !== line) return;
    this.index += 1;
    if (this.index >= this.lines.length) this.close();
    else this.showCurrent();
  };

  Controller.prototype.handleClick = function (event) {
    if (!this.active) return;
    var target = event.target;
    var button = target && target.closest ? target.closest('button') : null;
    if (button) {
      var option = button.getAttribute('data-dialogue-option');
      var sound = button.getAttribute('data-dialogue-sound');
      var next = button.getAttribute('data-dialogue-next');
      if (option != null) { this.choose(option); return; }
      if (sound != null) { this.toggleSound(); return; }
      if (next != null) { this.advance(); return; }
      return;
    }
    this.advance();
  };

  Controller.prototype.handleKey = function (event) {
    if (!this.active) return;
    var target = event.target;
    // Onboarding is not a modal: keys outside its panel must remain with the
    // game, menu, or other focused control.
    if (!target || !this.root || !this.root.contains(target)) return;
    var interactive = target && target.closest ? target.closest('button, input, textarea, select, a') : null;
    if ((event.key === 'Enter' || event.key === ' ') && interactive) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.advance();
      return;
    }
    if (/^[1-5]$/.test(event.key) && this.current && this.current.options && !this.typing) {
      var option = this.current.options[Number(event.key) - 1];
      if (option) { event.preventDefault(); this.choose(option.value); }
    }
  };

  Controller.prototype.toggleSound = function () {
    this.soundEnabled = !this.soundEnabled;
    if (!this.soundEnabled) {
      this.stopRecordedAudio();
      this.typeAudio = null;
      if (this.typing) this.finishTyping();
    } else {
      this.playClick();
      if (this.active && this.typing) this.showCurrent();
      else {
        this.playRecordedAudio();
        this.typeAudio = this.recordedAudio;
      }
    }
    if (this.root) {
      var button = this.root.querySelector('[data-dialogue-sound]');
      if (button) {
        button.textContent = this.soundEnabled ? 'SOUND ON' : 'SOUND OFF';
        button.setAttribute('aria-pressed', this.soundEnabled ? 'true' : 'false');
      }
    }
  };

  Controller.prototype.recordedAudioPath = function (filename) {
    if (!filename) return '';
    var w = this.window;
    if (w && w.VusalMatchFirstTutorial && w.VusalMatchFirstTutorial.audioPath) {
      return w.VusalMatchFirstTutorial.audioPath(filename, w);
    }
    if (w && w.VUSAL_AUDIO_FILES && w.VUSAL_AUDIO_FILES[filename]) return w.VUSAL_AUDIO_FILES[filename];
    var name = String(filename);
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
    if (!this.soundEnabled || this.audioDisabled || !this.current || !this.current.audio ||
        !this.window || typeof this.window.Audio !== 'function') return false;
    this.stopRecordedAudio();
    var self = this, request = this.audioRequest, line = this.current;
    var src = this.recordedAudioPath(line.audio);
    if (!src) return false;
    try {
      var audio = new this.window.Audio(src);
      this.recordedAudio = audio;
      audio.preload = 'auto';
      function failed() {
        if (request !== self.audioRequest || self.current !== line) return;
        self.recordedAudio = null;
        if (self.typeAudio === audio) self.typeAudio = null;
        if (self.typing) self.finishTyping();
      }
      audio.onended = function () {
        if (request !== self.audioRequest || self.current !== line) return;
        self.recordedAudio = null;
        if (self.typeAudio === audio) self.typeAudio = null;
        if (self.typing) self.finishTyping();
      };
      audio.onerror = failed;
      var playing = audio.play();
      if (playing && playing.catch) playing.catch(failed);
      return true;
    } catch (e) {
      this.recordedAudio = null;
      this.typeAudio = null;
      if (this.typing) this.finishTyping();
      return false;
    }
  };

  Controller.prototype.ensureAudio = function () {
    if (!this.soundEnabled || this.audioDisabled) return null;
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

  Controller.prototype.tone = function (frequency, duration, type, volume) {
    var ctx = this.ensureAudio();
    if (!ctx) return;
    try {
      var oscillator = ctx.createOscillator(), gain = ctx.createGain(), now = ctx.currentTime;
      oscillator.type = type || 'square';
      oscillator.frequency.setValueAtTime(frequency, now);
      gain.gain.setValueAtTime(volume || 0.025, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start(now);
      oscillator.stop(now + duration);
    } catch (e) { /* Audio is an enhancement; dialogue remains usable. */ }
  };

  Controller.prototype.beep = function (character) {
    var code = String(character || 'a').charCodeAt(0) || 97;
    this.tone(300 + (code % 8) * 32, 0.022, 'square', 0.014);
  };

  Controller.prototype.playClick = function () {
    this.tone(170, 0.035, 'triangle', 0.03);
  };

  /* A small, non-modal speech companion for an active match. Unlike the
   * onboarding Controller, this has no typing queue or focus trap: a click
   * asks for one short line and the existing board remains fully interactive. */
  function Companion(options) {
    options = options || {};
    this.document = options.document || (typeof document !== 'undefined' ? document : null);
    this.window = options.window || (typeof window !== 'undefined' ? window : null);
    this.root = options.root || (this.document ? this.document.getElementById('tutorCompanion') : null);
    this.onTalk = options.onTalk || function () { return 'I am here when you want a hint.'; };
    this.onAnimate = options.onAnimate || function () {};
    this.setTimeout = options.setTimeout || (this.window && typeof this.window.setTimeout === 'function' ? this.window.setTimeout.bind(this.window) : (typeof setTimeout !== 'undefined' ? setTimeout : null));
    this.clearTimeout = options.clearTimeout || (this.window && typeof this.window.clearTimeout === 'function' ? this.window.clearTimeout.bind(this.window) : (typeof clearTimeout !== 'undefined' ? clearTimeout : null));
    this.audioContext = null;
    this.audioDisabled = !!options.audioDisabled;
    this.soundEnabled = options.soundEnabled !== false;
    this.visible = false;
    this.messageTimer = null;
    this.speakingTimer = null;
    var self = this;
    if (this.root && this.root.addEventListener) {
      this.root.addEventListener('click', function (event) { self.handleClick(event); });
    }
    this.renderShell();
    if (this.root) this.root.hidden = true;
  }

  // Reuse the same synthesized audio as onboarding, without sharing its
  // modal state, timers, or focus handling.
  Companion.prototype.prefersReducedMotion = Controller.prototype.prefersReducedMotion;
  Companion.prototype.ensureAudio = Controller.prototype.ensureAudio;
  Companion.prototype.tone = Controller.prototype.tone;
  Companion.prototype.beep = Controller.prototype.beep;
  Companion.prototype.playClick = Controller.prototype.playClick;

  Companion.prototype.renderShell = function () {
    if (!this.root) return;
    this.root.classList.remove('has-message');
    this.root.innerHTML = '<button type="button" class="tutor-companion-icon" data-companion-talk aria-label="Ask Tutor Bot for a hint" aria-expanded="false" aria-controls="tutorCompanionCopy" title="Ask Tutor Bot">TB</button>' +
      '<div class="tutor-companion-copy" id="tutorCompanionCopy" hidden>' +
      '<div class="tutor-companion-meta"><b>TUTOR BOT</b>' +
      '<button type="button" class="tutor-companion-sound" data-companion-sound aria-pressed="' + (this.soundEnabled ? 'true' : 'false') + '">' + (this.soundEnabled ? 'SOUND ON' : 'SOUND OFF') + '</button>' +
      '<button type="button" class="tutor-companion-dismiss" data-companion-dismiss aria-label="Dismiss Tutor Bot message" title="Dismiss message">×</button></div>' +
      '<p class="tutor-companion-text" aria-live="polite"></p></div>';
  };

  Companion.prototype.cancelTimers = function () {
    if (this.messageTimer != null && this.clearTimeout) this.clearTimeout(this.messageTimer);
    if (this.speakingTimer != null && this.clearTimeout) this.clearTimeout(this.speakingTimer);
    this.messageTimer = null;
    this.speakingTimer = null;
  };

  Companion.prototype.setVisible = function (visible) {
    this.visible = !!visible;
    if (this.root) this.root.hidden = !this.visible;
    if (!this.visible) this.clearMessage();
  };

  Companion.prototype.clearMessage = function () {
    this.cancelTimers();
    if (!this.root) return;
    var copy = this.root.querySelector('.tutor-companion-copy');
    var text = this.root.querySelector('.tutor-companion-text');
    var icon = this.root.querySelector('.tutor-companion-icon');
    if (copy) copy.hidden = true;
    if (text) text.textContent = '';
    if (icon) {
      icon.classList.remove('speaking');
      icon.setAttribute('aria-expanded', 'false');
    }
    this.root.classList.remove('has-message');
  };

  Companion.prototype.stop = function () {
    this.setVisible(false);
  };

  Companion.prototype.say = function (text, options) {
    options = options || {};
    var value = String(text == null ? '' : text).trim();
    if (!value || !this.root) return false;
    this.clearMessage();
    this.visible = true;
    this.root.hidden = false;
    this.root.classList.add('has-message');
    var copy = this.root.querySelector('.tutor-companion-copy');
    var textNode = this.root.querySelector('.tutor-companion-text');
    var icon = this.root.querySelector('.tutor-companion-icon');
    if (copy) copy.hidden = false;
    if (textNode) textNode.textContent = value;
    if (icon) {
      icon.classList.add('speaking');
      icon.setAttribute('aria-expanded', 'true');
    }
    if (this.soundEnabled) {
      this.playClick();
      this.beep('t');
    }
    if (this.onAnimate) this.onAnimate(options.animation || options.focus || null);

    // A message is temporary, not a persistent interruption. Clicked hints
    // get a little longer than the one-time welcome and rated reactions;
    // autoHide: 0 can be used by a caller that explicitly wants it to persist.
    var autoHide = options.autoHide == null ? 8000 : Number(options.autoHide);
    var self = this;
    if (this.setTimeout) {
      this.speakingTimer = this.setTimeout(function () {
        self.speakingTimer = null;
        var currentIcon = self.root && self.root.querySelector('.tutor-companion-icon');
        if (currentIcon) currentIcon.classList.remove('speaking');
      }, 900);
      if (autoHide > 0) {
        this.messageTimer = this.setTimeout(function () {
          self.messageTimer = null;
          self.clearMessage();
        }, autoHide);
      }
    }
    return true;
  };

  Companion.prototype.toggleSound = function () {
    this.soundEnabled = !this.soundEnabled;
    if (this.soundEnabled) this.playClick();
    var button = this.root && this.root.querySelector('[data-companion-sound]');
    if (button) {
      button.textContent = this.soundEnabled ? 'SOUND ON' : 'SOUND OFF';
      button.setAttribute('aria-pressed', this.soundEnabled ? 'true' : 'false');
    }
  };

  Companion.prototype.handleClick = function (event) {
    var target = event.target;
    var button = target && target.closest ? target.closest('button') : null;
    if (!button || !this.root || !this.root.contains(button)) return;
    if (button.hasAttribute('data-companion-dismiss')) { this.clearMessage(); return; }
    if (button.hasAttribute('data-companion-sound')) { this.toggleSound(); return; }
    if (!button.hasAttribute('data-companion-talk')) return;
    var result = this.onTalk() || {};
    if (typeof result === 'string') result = { text: result };
    this.say(result.text || 'I am here when you want a hint.', result);
  };

  function create(options) { return new Controller(options); }
  function createCompanion(options) { return new Companion(options); }

  return {
    create: create,
    createCompanion: createCompanion,
    Controller: Controller,
    Companion: Companion,
    EXPERIENCE_OPTIONS: EXPERIENCE_OPTIONS,
    TUTORIAL_OPTIONS: TUTORIAL_OPTIONS,
    illustrationHtml: illustrationHtml
  };
});
