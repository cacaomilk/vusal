/* VUSAL — match-first Tutor Bot presentation and public Move Overview.
 * Dialogue is data-only. Event snapshots contain signals, never hands, decks,
 * prompt options, private choices, or undo snapshots.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.VusalMatchFirstTutorial = factory();
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  var INTRODUCTION = [
  {
    "id": "tb_onboarding_intro",
    "audio": "tb_onboarding_intro.mp3",
    "kind": "spoken",
    "text": "Hey, I'm Tutor Bot! Say, uh... how experienced are you?",
    "trigger": "onboarding_intro",
    "key": "",
    "sequence": "onboarding:1",
    "element": "#tutorDialogue",
    "animation": "existing-introduction",
    "step": ""
  },
  {
    "id": "tb_onboarding_correction",
    "audio": "tb_onboarding_correction.mp3",
    "kind": "spoken",
    "text": "Ahem. Not like that.",
    "trigger": "onboarding_intro",
    "key": "",
    "sequence": "onboarding:2",
    "element": "#tutorDialogue",
    "animation": "existing-introduction",
    "step": ""
  },
  {
    "id": "tb_onboarding_experience_question",
    "audio": "tb_onboarding_experience_question.mp3",
    "kind": "spoken",
    "text": "How much have you played VUSAL?",
    "trigger": "onboarding_intro",
    "key": "",
    "sequence": "onboarding:3",
    "element": "#tutorDialogue",
    "animation": "existing-introduction",
    "step": ""
  },
  {
    "id": "tb_onboarding_response_not_at_all",
    "audio": "tb_onboarding_response_not_at_all.mp3",
    "kind": "spoken",
    "text": "Alrighty, we'll start with the basics!",
    "trigger": "onboarding_intro",
    "key": "",
    "sequence": "onboarding:3a:not_at_all",
    "element": "#tutorDialogue",
    "animation": "existing-introduction",
    "step": ""
  },
  {
    "id": "tb_onboarding_response_hardly",
    "audio": "tb_onboarding_response_hardly.mp3",
    "kind": "spoken",
    "text": "I see, I see. Some practice is in order!",
    "trigger": "onboarding_intro",
    "key": "",
    "sequence": "onboarding:3a:hardly",
    "element": "#tutorDialogue",
    "animation": "existing-introduction",
    "step": ""
  },
  {
    "id": "tb_onboarding_response_a_bit",
    "audio": "tb_onboarding_response_a_bit.mp3",
    "kind": "spoken",
    "text": "Good to hear, yupyup! I'll help you shake things up.",
    "trigger": "onboarding_intro",
    "key": "",
    "sequence": "onboarding:3a:a_bit",
    "element": "#tutorDialogue",
    "animation": "existing-introduction",
    "step": ""
  },
  {
    "id": "tb_onboarding_response_quite_a_bit",
    "audio": "tb_onboarding_response_quite_a_bit.mp3",
    "kind": "spoken",
    "text": "Now we're talking. I'll cover trickier stuff!",
    "trigger": "onboarding_intro",
    "key": "",
    "sequence": "onboarding:3a:quite_a_bit",
    "element": "#tutorDialogue",
    "animation": "existing-introduction",
    "step": ""
  },
  {
    "id": "tb_onboarding_response_a_lot",
    "audio": "tb_onboarding_response_a_lot.mp3",
    "kind": "spoken",
    "text": "...you know you're not forced to play, right?",
    "trigger": "onboarding_intro",
    "key": "",
    "sequence": "onboarding:3a:a_lot",
    "element": "#tutorDialogue",
    "animation": "existing-introduction",
    "step": ""
  },
  {
    "id": "tb_onboarding_tutorial_question",
    "audio": "tb_onboarding_tutorial_question.mp3",
    "kind": "spoken",
    "text": "And just to check, do you want a tutorial?",
    "trigger": "onboarding_intro",
    "key": "",
    "sequence": "onboarding:4",
    "element": "#tutorDialogue",
    "animation": "existing-introduction",
    "step": ""
  },
  {
    "id": "tb_onboarding_response_tutorial_yes",
    "audio": "tb_onboarding_response_tutorial_yes.mp3",
    "kind": "spoken",
    "text": "Let's walk on over to the board.",
    "trigger": "onboarding_intro",
    "key": "",
    "sequence": "onboarding:4a:yes",
    "element": "#tutorDialogue",
    "animation": "existing-introduction",
    "step": ""
  }
];
  var MATCH_BEATS = [
  {
    "id": "mt_match_start",
    "audio": "mt_match_start.mp3",
    "kind": "spoken",
    "text": "And here we are.",
    "trigger": "match_start",
    "key": "match_start_once",
    "sequence": "match:01.01",
    "element": "#tutorCompanion",
    "animation": "visual-novel-subtitle;trigger-animation-effects-sequence",
    "step": ""
  },
  {
    "id": "mt_match_start_02",
    "audio": "mt_match_start_02.mp3",
    "kind": "spoken",
    "text": "Take a look at the board.",
    "trigger": "match_start",
    "key": "match_start_once",
    "sequence": "match:01.02",
    "element": "#board; #tutorCompanion",
    "animation": "visual-novel-subtitle;borders-fall-apart;text-to-bottom-subtitles;board-slide-centre",
    "step": ""
  },
  {
    "id": "mt_match_start_03",
    "audio": "mt_match_start_03.mp3",
    "kind": "spoken",
    "text": "Look at that little guy.",
    "trigger": "match_start",
    "key": "match_start_once",
    "sequence": "match:01.03",
    "element": "#board [data-pawn].turn; #tutorCompanion",
    "animation": "visual-novel-subtitle;camera-zoom-player-pawn;background-dim",
    "step": ""
  },
  {
    "id": "mt_match_start_04",
    "audio": "mt_match_start_04.mp3",
    "kind": "spoken",
    "text": "That's you!",
    "trigger": "match_start",
    "key": "match_start_once",
    "sequence": "match:01.04",
    "element": "#board [data-pawn].turn; #tutorCompanion",
    "animation": "visual-novel-subtitle;camera-zoom-hold;background-dim",
    "step": ""
  },
  {
    "id": "mt_match_start_05",
    "audio": "mt_match_start_05.mp3",
    "kind": "spoken",
    "text": "Very unfair snakes and ladders is still snakes and ladders.",
    "trigger": "match_start",
    "key": "match_start_once",
    "sequence": "match:01.05",
    "element": "#board; #turnPanel; #tutorCompanion",
    "animation": "visual-novel-subtitle;zoom-out;transition-ordinary-ui",
    "step": ""
  },
  {
    "id": "mt_match_start_06",
    "audio": "mt_match_start_06.mp3",
    "kind": "spoken",
    "text": "So, roll the dice to start moving!",
    "trigger": "match_start",
    "key": "match_start_once",
    "sequence": "match:01.06",
    "element": "#turnPanel [data-roll]; #tutorCompanion",
    "animation": "visual-novel-subtitle;roll-d6-illuminate",
    "step": ""
  },
  {
    "id": "mt_roll_first",
    "audio": "mt_roll_first.mp3",
    "kind": "spoken",
    "text": "Long way to 100, huh?",
    "trigger": "first_roll",
    "key": "first_roll_once",
    "sequence": "match:02.01",
    "element": "#turnPanel .die; #board [data-pawn]",
    "animation": "visual-novel-subtitle;dice-roll;pawn-glide;tile-glow",
    "step": ""
  },
  {
    "id": "mt_ladder_first_intro",
    "audio": "mt_ladder_first_intro.mp3",
    "kind": "spoken",
    "text": "The 'l' in vusal.",
    "trigger": "first_ladder",
    "key": "first_ladder_once",
    "sequence": "match:03.01",
    "element": "#board ladder tile; #board [data-pawn]",
    "animation": "visual-novel-subtitle;ladder-glow;pawn-climb",
    "step": ""
  },
  {
    "id": "mt_ladder_first",
    "audio": "mt_ladder_first.mp3",
    "kind": "spoken",
    "text": "You've climbed a ladder!",
    "trigger": "first_ladder",
    "key": "first_ladder_once",
    "sequence": "match:03.02",
    "element": "#board ladder tile; #board [data-pawn]",
    "animation": "visual-novel-subtitle;ladder-glow;pawn-climb",
    "step": ""
  },
  {
    "id": "mt_ladder_first_02",
    "audio": "",
    "kind": "subtext",
    "text": "-# (now to remember it's there...)",
    "trigger": "first_ladder",
    "key": "first_ladder_once",
    "sequence": "match:03.03",
    "element": "#board ladder tile; #board [data-pawn]",
    "animation": "subtext-under-preceding-line",
    "step": ""
  },
  {
    "id": "mt_snake_first",
    "audio": "mt_snake_first.mp3",
    "kind": "spoken",
    "text": "That, my friend, was a snake.",
    "trigger": "first_snake",
    "key": "first_snake_once",
    "sequence": "match:04.01",
    "element": "#board snake tile; #board [data-pawn]",
    "animation": "visual-novel-subtitle;snake-trail;pawn-slide",
    "step": ""
  },
  {
    "id": "mt_snake_first_02",
    "audio": "mt_snake_first_02.mp3",
    "kind": "spoken",
    "text": "They suck.",
    "trigger": "first_snake",
    "key": "first_snake_once",
    "sequence": "match:04.02",
    "element": "#board snake tile; #board [data-pawn]",
    "animation": "visual-novel-subtitle;snake-trail;pawn-slide",
    "step": ""
  },
  {
    "id": "mt_snake_first_03",
    "audio": "",
    "kind": "subtext",
    "text": "-# (at least you know where one is, now...)",
    "trigger": "first_snake",
    "key": "first_snake_once",
    "sequence": "match:04.03",
    "element": "#board snake tile; #board [data-pawn]",
    "animation": "subtext-under-preceding-line",
    "step": ""
  },
  {
    "id": "mt_card_draw_first",
    "audio": "mt_card_draw_first.mp3",
    "kind": "spoken",
    "text": "You draw a card whenever you land on an even-numbered tile.",
    "trigger": "first_even_tile_draw",
    "key": "first_card_draw_once",
    "sequence": "match:05.01",
    "element": "#board .tile; #cardActivity; #cardBanner",
    "animation": "visual-novel-subtitle;highlight-non-nemo-even-tiles;card-flip",
    "step": ""
  },
  {
    "id": "mt_card_hold_first",
    "audio": "mt_card_hold_first.mp3",
    "kind": "spoken",
    "text": "Think about WHEN you should play it.",
    "trigger": "first_good_card_kept",
    "key": "first_good_card_hold_once",
    "sequence": "match:06.01",
    "element": "#handPanel",
    "animation": "visual-novel-subtitle;hand-highlight;privacy-icon",
    "step": ""
  },
  {
    "id": "mt_card_play_first",
    "audio": "mt_card_play_first.mp3",
    "kind": "spoken",
    "text": "We can look at why that choice fit the situation.",
    "trigger": "first_card_play",
    "key": "first_card_play_once",
    "sequence": "match:07.01",
    "element": "#handPanel; #cardActivity; #logPanel",
    "animation": "visual-novel-subtitle;card-play;log-highlight;move-rating-highlight",
    "step": ""
  },
  {
    "id": "mt_card_play_first_02",
    "audio": "mt_card_play_first_02.mp3",
    "kind": "spoken",
    "text": "What public cue would you use next time?",
    "trigger": "first_card_play",
    "key": "first_card_play_once",
    "sequence": "match:07.02",
    "element": "#handPanel; #cardActivity; #logPanel",
    "animation": "visual-novel-subtitle;card-play;log-highlight;move-rating-highlight",
    "step": ""
  },
  {
    "id": "mt_nemo_first",
    "audio": "mt_nemo_first.mp3",
    "kind": "spoken",
    "text": "Ooooh...",
    "trigger": "first_point_nemo_turn",
    "key": "first_nemo_turn_once",
    "sequence": "match:08.01",
    "element": "#board Point Nemo row; #board [data-pawn]",
    "animation": "visual-novel-subtitle;nemo-wave;dragback",
    "step": ""
  },
  {
    "id": "mt_nemo_first_02",
    "audio": "mt_nemo_first_02.mp3",
    "kind": "spoken",
    "text": "Point Nemo is tiles 0 to -9.",
    "trigger": "first_point_nemo_turn",
    "key": "first_nemo_turn_once",
    "sequence": "match:08.02",
    "element": "#board Point Nemo row; #board [data-pawn]",
    "animation": "visual-novel-subtitle;nemo-wave;dragback",
    "step": ""
  },
  {
    "id": "mt_nemo_first_03",
    "audio": "mt_nemo_first_03.mp3",
    "kind": "spoken",
    "text": "Every turn, you'll be dragged back two tiles.",
    "trigger": "first_point_nemo_turn",
    "key": "first_nemo_turn_once",
    "sequence": "match:08.03",
    "element": "#board Point Nemo row; #board [data-pawn]",
    "animation": "visual-novel-subtitle;nemo-wave;dragback",
    "step": ""
  },
  {
    "id": "mt_nemo_first_04",
    "audio": "mt_nemo_first_04.mp3",
    "kind": "spoken",
    "text": "Hit -9, you lose.",
    "trigger": "first_point_nemo_turn",
    "key": "first_nemo_turn_once",
    "sequence": "match:08.04",
    "element": "#board Point Nemo row; #board [data-pawn]",
    "animation": "visual-novel-subtitle;nemo-wave;dragback",
    "step": ""
  },
  {
    "id": "mt_nemo_first_05",
    "audio": "mt_nemo_first_05.mp3",
    "kind": "spoken",
    "text": "Roll perfectly onto 0, or 1 if you're on 0, to escape.",
    "trigger": "first_point_nemo_turn",
    "key": "first_nemo_turn_once",
    "sequence": "match:08.05",
    "element": "#board Point Nemo row; #board [data-pawn]",
    "animation": "visual-novel-subtitle;nemo-wave;dragback",
    "step": ""
  },
  {
    "id": "mt_exact_miss_first",
    "audio": "mt_exact_miss_first.mp3",
    "kind": "spoken",
    "text": "You can't overshoot!",
    "trigger": "first_exact_finish_miss",
    "key": "first_exact_miss_once",
    "sequence": "match:09.01",
    "element": "#board [data-tile=\"100\"]; #turnPanel .die",
    "animation": "visual-novel-subtitle;finish-dim;dice-pulse",
    "step": ""
  },
  {
    "id": "mt_exact_miss_first_02",
    "audio": "mt_exact_miss_first_02.mp3",
    "kind": "spoken",
    "text": "Roll exactly onto 100 to win.",
    "trigger": "first_exact_finish_miss",
    "key": "first_exact_miss_once",
    "sequence": "match:09.02",
    "element": "#board [data-tile=\"100\"]; #turnPanel .die",
    "animation": "visual-novel-subtitle;finish-dim;dice-pulse",
    "step": ""
  },
  {
    "id": "mt_sequence_win",
    "audio": "mt_sequence_win.mp3",
    "kind": "spoken",
    "text": "...huh.",
    "trigger": "first_sequence_win",
    "key": "first_sequence_win_once",
    "sequence": "match:11.01",
    "element": "#board .seqdot; #overlay .win-story",
    "animation": "visual-novel-subtitle;sequence-complete;win-pulse",
    "step": ""
  },
  {
    "id": "mt_sequence_win_02",
    "audio": "mt_sequence_win_02.mp3",
    "kind": "spoken",
    "text": "That's a win condition, alright, just unexpected.",
    "trigger": "first_sequence_win",
    "key": "first_sequence_win_once",
    "sequence": "match:11.02",
    "element": "#board .seqdot; #overlay .win-story",
    "animation": "visual-novel-subtitle;sequence-complete;win-pulse",
    "step": ""
  },
  {
    "id": "mt_win_first",
    "audio": "mt_win_first.mp3",
    "kind": "spoken",
    "text": "Winner winner, char siu.",
    "trigger": "first_match_win",
    "key": "first_match_win_once",
    "sequence": "match:12.01",
    "element": "#overlay .win-story; #logPanel",
    "animation": "visual-novel-subtitle;win-pulse;log-highlight",
    "step": ""
  },
  {
    "id": "mt_win_first_02",
    "audio": "",
    "kind": "subtext",
    "text": "-# (that's not how it goes, is it?)",
    "trigger": "first_match_win",
    "key": "first_match_win_once",
    "sequence": "match:12.02",
    "element": "#overlay .win-story; #logPanel",
    "animation": "subtext-under-preceding-line",
    "step": ""
  },
  {
    "id": "mt_loss_first",
    "audio": "mt_loss_first.mp3",
    "kind": "spoken",
    "text": "You'll get 'em next time!",
    "trigger": "first_match_loss_or_no_winner",
    "key": "first_match_loss_once",
    "sequence": "match:13.01",
    "element": "#overlay .win-story; #logPanel",
    "animation": "visual-novel-subtitle;result-settle;log-highlight",
    "step": ""
  },
  {
    "id": "mt_log_first",
    "audio": "mt_log_first.mp3",
    "kind": "spoken",
    "text": "If you're ever feeling lost, look in here.",
    "trigger": "first_log_review_after_event",
    "key": "first_log_review_once",
    "sequence": "match:14.01",
    "element": "#logPanel",
    "animation": "visual-novel-subtitle;log-highlight",
    "step": ""
  },
  {
    "id": "mt_log_first_02",
    "audio": "mt_log_first_02.mp3",
    "kind": "spoken",
    "text": "The log will always say what happened!",
    "trigger": "first_log_review_after_event",
    "key": "first_log_review_once",
    "sequence": "match:14.02",
    "element": "#logPanel",
    "animation": "visual-novel-subtitle;log-highlight",
    "step": ""
  },
  {
    "id": "mt_table_call_first",
    "audio": "mt_table_call_first.mp3",
    "kind": "spoken",
    "text": "Some things the game doesn't know.",
    "trigger": "first_table_call_prompt",
    "key": "first_table_call_once",
    "sequence": "match:15.01",
    "element": "#overlay prompt",
    "animation": "visual-novel-subtitle;prompt-pulse",
    "step": ""
  },
  {
    "id": "mt_table_call_first_02",
    "audio": "mt_table_call_first_02.mp3",
    "kind": "spoken",
    "text": "So, the players make the call!",
    "trigger": "first_table_call_prompt",
    "key": "first_table_call_once",
    "sequence": "match:15.02",
    "element": "#overlay prompt",
    "animation": "visual-novel-subtitle;prompt-pulse",
    "step": ""
  },
  {
    "id": "mt_privacy_first",
    "audio": "mt_privacy_first.mp3",
    "kind": "spoken",
    "text": "Cards aren't shown to other players until played.",
    "trigger": "first_private_reveal",
    "key": "first_private_reveal_once",
    "sequence": "match:16.01",
    "element": "#overlay.privacy-screen",
    "animation": "visual-novel-subtitle;privacy-veil",
    "step": ""
  }
];
  var RECAP = [
  {
    "id": "mt_recap_roll",
    "audio": "mt_recap_roll.mp3",
    "kind": "recap",
    "text": "Roll your die to move.",
    "trigger": "post_match_recap",
    "key": "",
    "sequence": "recap:01",
    "element": "#turnPanel .die; #board [data-pawn]",
    "animation": "dice-roll;pawn-glide",
    "step": "1"
  },
  {
    "id": "mt_recap_board",
    "audio": "mt_recap_board.mp3",
    "kind": "recap",
    "text": "Snakes move you back, ladders move you forward.",
    "trigger": "post_match_recap",
    "key": "",
    "sequence": "recap:02",
    "element": "#board snake and ladder tiles; #board [data-pawn]",
    "animation": "snake-trail;ladder-glow",
    "step": "2"
  },
  {
    "id": "mt_recap_cards",
    "audio": "mt_recap_cards.mp3",
    "kind": "recap",
    "text": "Land on an even-numbered tile, you draw a card.\n\nFeel free to say or conceal what you have!\n\nBut you can't show your hand.",
    "trigger": "post_match_recap",
    "key": "",
    "sequence": "recap:03",
    "element": "#board .tile; #cardActivity; #handPanel",
    "animation": "highlight-non-nemo-even-tiles;card-flip;hand-highlight",
    "step": "3"
  },
  {
    "id": "mt_recap_nemo",
    "audio": "mt_recap_nemo.mp3",
    "kind": "recap",
    "text": "Point Nemo drags you two tiles back.\n\nEnd up on -9, you lose. Roll onto 0 to leave.",
    "trigger": "post_match_recap",
    "key": "",
    "sequence": "recap:04",
    "element": "#board Point Nemo row; #board [data-pawn]",
    "animation": "nemo-wave;dragback",
    "step": "4"
  },
  {
    "id": "mt_recap_wins",
    "audio": "mt_recap_wins.mp3",
    "kind": "recap",
    "text": "Win by reaching 100, a card or being the last player standing.",
    "trigger": "post_match_recap",
    "key": "",
    "sequence": "recap:05",
    "element": "#board [data-tile=\"100\"]; #board .seqdot; #overlay .win-story",
    "animation": "finish-pulse;sequence-pulse;win-pulse",
    "step": "5"
  },
  {
    "id": "mt_recap_review",
    "audio": "mt_recap_review.mp3",
    "kind": "recap",
    "text": "Use the log to see what's happening.",
    "trigger": "post_match_recap",
    "key": "",
    "sequence": "recap:06",
    "element": "#logPanel",
    "animation": "log-highlight",
    "step": "6"
  }
];
  var TIER_ORDER = ['brilliant', 'good', 'forced', 'inaccuracy', 'mistake', 'blunder'];
  var TIER_LABELS = {
    brilliant: 'Brilliant move', good: 'Good move', forced: 'Forced move',
    inaccuracy: 'Inaccuracy', mistake: 'Mistake', blunder: 'Blunder'
  };
  var RATING_SFX = {
    brilliant: 'tutor_sfx_rating_brilliant.mp3',
    good: 'tutor_sfx_rating_good.mp3',
    forced: 'tutor_sfx_rating_forced.mp3',
    inaccuracy: 'tutor_sfx_rating_inaccuracy.mp3',
    mistake: 'tutor_sfx_rating_mistake.mp3',
    blunder: 'tutor_sfx_rating_blunder.mp3'
  };
  function ratingTier(delta, alternativeCount) {
    // Keep the display tier and its SFX on the same transparent bands. A
    // forced label describes the lack of choice, not a quality band.
    if (Number(alternativeCount) === 1) return 'forced';
    if (delta >= 15) return 'brilliant';
    if (delta >= 0) return 'good';
    if (delta <= -15) return 'blunder';
    if (delta <= -5) return 'mistake';
    return 'inaccuracy';
  }
  var SEEN_KEY = 'vusal.matchFirst.seen.v1';
  var SOUND_KEY = 'vusal.matchFirst.sound.v1';
  // Audio paces the reveal, but a completed sentence must remain readable.
  // The old 180 ms hand-off replaced most full lines almost immediately.
  var SEQUENCE_HOLD_MS = 1400;

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function finite(value) { return value != null && isFinite(Number(value)); }
  function finiteNumber(value) {
    if (value == null || typeof value === 'boolean' || (typeof value === 'string' && !value.trim())) return null;
    var n = Number(value);
    return isFinite(n) ? n : null;
  }
  function number(value, fallback) { return finite(value) ? Number(value) : fallback; }

  // Text is revealed from the audio clock, not from an unrelated timer. The
  // fallback duration is used only when a clip is absent or its metadata is
  // not available yet; it keeps text-only dialogue moving without pretending
  // that a missing recording exists.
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
  function recapParagraphs(text) {
    var full = String(text == null ? '' : text), rows = [], separator = /\n\n+/g, last = 0, match;
    while ((match = separator.exec(full))) {
      rows.push({ text: full.slice(last, match.index), start: last });
      last = separator.lastIndex;
    }
    rows.push({ text: full.slice(last), start: last });
    return rows;
  }
  function audioPath(filename, win) {
    if (!filename) return '';
    var name = String(filename);
    var embedded = win && win.VUSAL_AUDIO_FILES;
    if (embedded) {
      // In the standalone build this map is the complete supplied-audio
      // inventory. A missing entry is an intentional text-only fallback,
      // not a request for a nonexistent .wav file.
      var literal = name.replace(/\.wav$/i, '');
      if (Object.prototype.hasOwnProperty.call(embedded, literal) && embedded[literal]) return embedded[literal];
      if (Object.prototype.hasOwnProperty.call(embedded, name) && embedded[name]) return embedded[name];
      return '';
    }
    // The normal build serves the staged .mp3.wav files. If one is absent,
    // ClipPlayer's error path likewise leaves the dialogue text visible.
    if (!/\.wav$/i.test(name)) name += '.wav';
    return 'assets/audio/' + name;
  }

  /* A small, failure-tolerant WAV player. The standalone build supplies a
   * VUSAL_AUDIO_FILES data-URI map; the normal build uses assets/audio. */
  function ClipPlayer(options) {
    options = options || {};
    this.window = options.window || (typeof window !== 'undefined' ? window : null);
    this.soundEnabled = options.soundEnabled !== false;
    this.current = null;
    this.queue = [];
    this.token = 0;
  }
  ClipPlayer.prototype.stop = function () {
    this.token += 1;
    this.queue = [];
    if (this.current) {
      try { this.current.pause(); } catch (e) {}
      try { this.current.currentTime = 0; } catch (e) {}
    }
    this.current = null;
  };
  ClipPlayer.prototype.setSoundEnabled = function (enabled) {
    this.soundEnabled = !!enabled;
    if (!this.soundEnabled) this.stop();
  };
  ClipPlayer.prototype.makeAudio = function (filename) {
    if (!this.soundEnabled || !this.window || typeof this.window.Audio !== 'function') return null;
    var src = audioPath(filename, this.window);
    if (!src) return null;
    try {
      var audio = new this.window.Audio(src);
      audio.preload = 'auto';
      return audio;
    } catch (e) { return null; }
  };
  ClipPlayer.prototype.play = function (filename, options) {
    options = options || {};
    this.stop();
    var audio = this.makeAudio(filename);
    if (!audio) return false;
    var self = this, token = this.token;
    this.current = audio;
    audio.onended = function () {
      if (token !== self.token) return;
      self.current = null;
      if (options.onEnded) options.onEnded();
    };
    audio.onerror = function () {
      if (token !== self.token) return;
      self.current = null;
      if (options.onError) options.onError();
    };
    try {
      var playing = audio.play();
      if (playing && playing.catch) playing.catch(function () {
        if (token !== self.token) return;
        self.current = null;
        if (options.onError) options.onError();
      });
    } catch (e) {
      this.current = null;
      if (options.onError) options.onError();
    }
    return true;
  };
  ClipPlayer.prototype.playQueued = function (filename) {
    if (!this.soundEnabled || !filename) return false;
    this.queue.push(filename);
    if (!this.current) this.nextQueued();
    return true;
  };
  ClipPlayer.prototype.nextQueued = function () {
    if (this.current || !this.queue.length || !this.soundEnabled) return;
    var filename = this.queue.shift();
    var audio = this.makeAudio(filename);
    if (!audio) { this.nextQueued(); return; }
    var self = this, token = ++this.token;
    this.current = audio;
    audio.onended = function () {
      if (token !== self.token) return;
      self.current = null;
      self.nextQueued();
    };
    audio.onerror = function () {
      if (token !== self.token) return;
      self.current = null;
      self.nextQueued();
    };
    try {
      var playing = audio.play();
      if (playing && playing.catch) playing.catch(function () {
        if (token !== self.token) return;
        self.current = null;
        self.nextQueued();
      });
    } catch (e) {
      this.current = null;
      this.nextQueued();
    }
  };

  /* Convert a state into a deliberately small, non-private signal snapshot.
   * Raw log text and card objects are used only transiently to identify public
   * events; they are not retained in the snapshot or in local storage. */
  function snapshot(state, seat, detailed) {
    var out = {
      version: state ? number(state.version, 0) : 0,
      phase: state ? String(state.phase || '') : '',
      gameover: !!(state && state.gameover),
      winner: state && state.winner != null ? Number(state.winner) : null,
      turnIndex: state ? number(state.turnIndex, 0) : 0,
      turnCount: state ? number(state.turnCount, 0) : 0,
      eventCount: state && Array.isArray(state.log) ? state.log.length : 0,
      signals: [], players: [], reveal: null, prompt: null,
      banner: false, waiting: null, lastLanded: null,
      rolledThisTurn: !!(state && state.rolledThisTurn)
    };
    if (!state) return out;
    var players = Array.isArray(state.players) ? state.players : [];
    players.forEach(function (p, i) {
      out.players.push({ i: i, tile: number(p && p.tile, 0), alive: !p || p.alive !== false, seq: number(p && p.seq, 0) });
    });
    if (state.lastLanded && state.lastLanded.pid != null && finite(state.lastLanded.tile)) {
      out.lastLanded = { pid: Number(state.lastLanded.pid), tile: Number(state.lastLanded.tile) };
    }
    out.banner = !!((Array.isArray(state.banners) && state.banners.length) || state.banner);
    if (state.waiting && state.waiting.kind) out.waiting = String(state.waiting.kind);
    function pidForText(text) {
      var match = null;
      for (var i = 0; i < players.length; i++) {
        var name = players[i] && players[i].name;
        if (name && text.indexOf(String(name)) >= 0) {
          // Ambiguous/duplicate names cannot be safely attributed. Fail
          // closed instead of speaking about another player's event.
          if (match != null) return null;
          match = i;
        }
      }
      return match;
    }
    function add(signal) {
      if (!signal || !signal.kind) return;
      if (signal.pid != null) signal.pid = Number(signal.pid);
      if (signal.n != null) signal.n = Number(signal.n);
      out.signals.push(signal);
    }
    var milestones = detailed ? (Array.isArray(state.publicMilestones) ? state.publicMilestones :
      (Array.isArray(state.milestones) ? state.milestones : [])) : [];
    milestones.forEach(function (m) {
      if (!m || !m.type) return;
      var pid = m.pid == null ? null : Number(m.pid), n = m.n == null ? null : Number(m.n);
      if (m.type === 'start') add({ kind: 'start', pid: null, n: n });
      else if (['roll', 'ladder', 'snake', 'exact_miss', 'seq', 'win', 'no_win'].indexOf(m.type) >= 0) {
        var s = { kind: m.type, pid: pid, n: n };
        if (m.type === 'roll' && m.fromTile != null) s.from = Number(m.fromTile);
        else if (m.from != null) s.from = Number(m.from);
        if (m.to != null) s.to = Number(m.to);
        if (m.step != null) s.step = Number(m.step);
        add(s);
      }
    });
    (Array.isArray(state.log) ? state.log : []).forEach(function (entry) {
      if (!entry) return;
      var text = String(entry.text || ''), pid = pidForText(text), n = number(entry.n, null), kind = null, extra = {};
      if (/A new game begins/.test(text)) kind = 'start';
      else if (/rolled\s+/.test(text) && pid != null) kind = 'roll';
      else if (/climbed the ladder/.test(text) && pid != null) {
        kind = 'ladder';
        var ladder = text.match(/ladder at\s+(-?\d+)\s*→\s*(-?\d+)/);
        if (ladder) { extra.from = Number(ladder[1]); extra.to = Number(ladder[2]); }
      } else if (/hit the snake/.test(text) && pid != null) {
        kind = 'snake';
        var snake = text.match(/snake at\s+(-?\d+)\s*→\s*(-?\d+)/);
        if (snake) { extra.from = Number(snake[1]); extra.to = Number(snake[2]); }
      } else if (/Exact roll needed for tile 100/.test(text) && pid != null) kind = 'exact_miss';
      else if (/Point Nemo drags/.test(text) && pid != null) kind = 'nemo';
      else if (/plays\s+(?:BC|GC|VC)\d+/i.test(text) && pid != null) kind = 'card_play';
      else if (/completes\s+.*of the 3\s*→\s*7\s*→\s*13 sequence/.test(text) && pid != null) {
        kind = 'seq';
        var seq = text.match(/\((\d)\/3\)/);
        if (seq) extra.step = Number(seq[1]);
      } else if (/drew a\s+(good|bad|vertigo)\s+card/.test(text) && pid != null) {
        kind = 'draw';
        var landed = state.lastLanded;
        var drawPlayer = players[pid];
        if (landed && Number(landed.pid) === Number(pid) && finite(landed.tile)) extra.tile = Number(landed.tile);
        else if (drawPlayer && finite(drawPlayer.tile)) extra.tile = Number(drawPlayer.tile);
      }
      if (kind) {
        extra.kind = kind; extra.pid = pid; extra.n = n;
        add(extra);
      }
    });
    // De-duplicate milestone/log signals without retaining any source text.
    var seen = {};
    out.signals = out.signals.filter(function (s) {
      var key = [s.kind, s.pid == null ? '' : s.pid, s.n == null ? '' : s.n, s.from == null ? '' : s.from, s.to == null ? '' : s.to, s.step == null ? '' : s.step, s.tile == null ? '' : s.tile].join('|');
      if (seen[key]) return false;
      seen[key] = true;
      return true;
    });
    if (state.reveal) {
      var revealPid = number(state.reveal.pid, null), goodKept = false;
      var items = Array.isArray(state.reveal.cards) ? state.reveal.cards : (state.reveal.card ? [state.reveal] : []);
      if (revealPid === Number(seat)) {
        items.forEach(function (item) {
          if (item && item.kept && item.card && item.card.type === 'Good') goodKept = true;
        });
      }
      out.reveal = {
        pid: revealPid,
        public: !!state.reveal.public,
        goodKept: goodKept,
        privateOther: revealPid !== Number(seat) && !state.reveal.public
      };
    }
    if (state.prompt) {
      var prompt = state.prompt, op = prompt.data && prompt.data.op ? String(prompt.data.op) : '';
      var privatePrompt = !!(prompt.privateOptions || prompt.kind === 'cards' || prompt.peek ||
        (prompt.data && (prompt.data.card || Array.isArray(prompt.data.cards))));
      out.prompt = {
        forPid: number(prompt.forPid, null),
        tableCall: /table call/i.test(String(prompt.title || '')) || /table/i.test(op),
        private: privatePrompt || /private/i.test(op)
      };
    }
    return out;
  }

  function signalId(signal) {
    return [signal.kind, signal.pid == null ? '' : signal.pid, signal.n == null ? '' : signal.n,
      signal.from == null ? '' : signal.from, signal.to == null ? '' : signal.to,
      signal.step == null ? '' : signal.step, signal.tile == null ? '' : signal.tile].join('|');
  }
  function freshSignals(before, after) {
    var old = {};
    ((before && before.signals) || []).forEach(function (s) { old[signalId(s)] = true; });
    return ((after && after.signals) || []).filter(function (s) { return !old[signalId(s)]; });
  }

  function overviewLogContext(row) {
    var n = finiteNumber(row && row.logN);
    if (n == null || n <= 0 || Math.floor(n) !== n) return '';
    return 'MATCH LOG #' + n;
  }

  function overviewWhy(event) {
    var supplied = String(event && event.why || '').trim();
    // Older payloads sometimes stored the numeric reason in `why`. Never
    // render that legacy comparison to a learner; regenerate a public note.
    if (supplied && !/(?:\b\d+\s*\/\s*100\b|\breference\s+(?:\d|rating|score)|\bheuristic\s+score|\brating\s+delta\b)/i.test(supplied)) {
      return supplied.slice(0, 280);
    }
    var tags = event && Array.isArray(event.tags) ? event.tags : [];
    function has(tag) { return tags.indexOf(tag) >= 0; }
    if (has('nemo_exact_chosen')) return 'You used the Point Nemo arithmetic to plan the escape. Count the drag before your next roll.';
    if (has('exact_finish_chosen') || has('exact_finish')) return 'You used the exact finish. Check the exact face before your next roll.';
    if (has('sequence_chosen') || has('sequence_planning')) return 'You advanced the sequence. Keep each step on a separate turn.';
    if (has('snake_risk')) return 'A snake was on the landing. Compare the other faces for a safer route.';
    if (has('ladder_opportunity')) return 'A ladder was available. Weigh its boost against the other faces.';
    if (has('holding_cards')) return 'You held a playable card. Decide whether to spend it now or preserve it for later.';
    if (has('instant_win_card')) return 'You used an immediate winning card. Check for a counter before playing it next time.';
    return 'Review the public situation at this decision point and name the trade-off you would choose next time.';
  }

  /* Public, scored learner moves only. Sorting is deterministic: rating
   * delta, rating, public log order, then original match order. Forced moves
   * are omitted while another scored decision is available; if every scored
   * move was forced, they remain visible as the only available lessons. */
  function buildOverview(payload, options) {
    options = options || {};
    var moves = Array.isArray(payload) ? payload : (payload && payload.summary && Array.isArray(payload.summary.moves) ? payload.summary.moves :
      (payload && Array.isArray(payload.moves) ? payload.moves : []));
    var seat = options.seat == null ? 0 : finiteNumber(options.seat), rows = [], counts = {};
    if (seat == null) seat = NaN;
    TIER_ORDER.forEach(function (tier) { counts[tier] = 0; });
    moves.forEach(function (event, index) {
      if (!event || event.privateOptions || event.scored !== true || event.tier === 'unscored') return;
      // Fail closed: an event without an identifiable seat is not proof of a
      // learner-only public move, even if the payload omitted its pid.
      var eventSeat = finiteNumber(event.pid);
      if (eventSeat == null || eventSeat !== seat) return;
      var rating = finiteNumber(event.rating), reference = finiteNumber(event.referenceRating);
      if (rating == null || reference == null) return;
      var delta = event.ratingDelta == null ? rating - reference : finiteNumber(event.ratingDelta);
      if (delta == null || !isFinite(delta)) return;
      rating = Math.round(rating); reference = Math.round(reference); delta = Math.round(delta);
      var declaredTier = String(event.tier || '');
      if (TIER_ORDER.indexOf(declaredTier) < 0) return;
      var alternativeCount = finiteNumber(event.alternativeCount);
      var derivedTier = ratingTier(delta, alternativeCount);
      // Respect an existing forced label even when an older event did not
      // retain alternativeCount. A missing count must never make a forced
      // move look like an ordinary notable decision.
      var tier = declaredTier === 'forced' || derivedTier === 'forced' ? 'forced' : derivedTier;
      var chosen = event.chosen && typeof event.chosen === 'object' ? event.chosen : {};
      var label = String(chosen.label || 'PUBLIC MOVE').slice(0, 120);
      if (/PRIVATE DECISION/i.test(label)) return;
      rows.push({
        index: index, logN: finiteNumber(event.logN),
        label: label, rating: rating, referenceRating: reference,
        ratingDelta: delta, tier: tier, tierLabel: TIER_LABELS[tier],
        alternativeCount: alternativeCount, why: overviewWhy(event)
      });
    });
    var notable = rows.filter(function (row) { return row.tier !== 'forced'; });
    if (notable.length) rows = notable;
    rows.sort(function (a, b) {
      return (b.ratingDelta - a.ratingDelta) || (b.rating - a.rating) ||
        ((a.logN == null ? a.index : a.logN) - (b.logN == null ? b.index : b.logN)) || (a.index - b.index);
    });
    rows.forEach(function (row, i) { row.rank = i + 1; counts[row.tier] += 1; });
    return { moves: rows, tiers: counts, total: rows.length,
      method: 'Public learner decisions with short scenario notes. Forced moves are omitted when a notable scored decision is available.' };
  }

  function Controller(options) {
    options = options || {};
    this.document = options.document || (typeof document !== 'undefined' ? document : null);
    this.window = options.window || (typeof window !== 'undefined' ? window : null);
    this.root = options.root || (this.document ? this.document.getElementById('matchFirstTutorial') : null);
    this.onAnimate = options.onAnimate || function () {};
    this.onClear = options.onClear || function () {};
    this.onClose = options.onClose || function () {};
    this.storage = options.storage || null;
    if (!this.storage && this.window) {
      try { this.storage = this.window.localStorage; } catch (e) {}
    }
    this.seat = 0; this.mode = 'local'; this.active = false; this.gameId = '';
    this.seen = {}; this.pending = []; this.lastSnapshot = null; this.currentAnimation = null; this.animationHold = false;
    this.currentSequence = null; this.panelMode = null; this.recapIndex = 0; this.overview = null; this.revealed = 0; this.overviewCounts = {};
    this.privacyVisible = false;
    this.sequenceTimer = null; this.revealTimer = null; this.animationTimer = null; this.animatedElements = [];
    this.typeTimer = null; this.typeToken = 0; this.typeAudio = null; this.typeStartedAt = 0;
    this.typeFallbackDuration = 0; this.charIndex = 0; this.typing = false;
    this.typeAudioLastPosition = null; this.typeAudioLastChangeAt = 0; this.typeAudioStalled = false;
    this.typeFallbackStartedAt = 0; this.typeFallbackStartProgress = 0;
    this.recapCharIndex = 0; this.recapFullText = ''; this.recapParagraphs = [];
    this.soundEnabled = options.soundEnabled !== false;
    this.player = new ClipPlayer({ window: this.window, soundEnabled: this.soundEnabled });
    this.loadPreferences();
    this.ensureRoot();
    var self = this;
    if (this.root && this.root.addEventListener) this.root.addEventListener('click', function (event) { self.handleClick(event); });
    if (this.document && this.document.addEventListener) this.document.addEventListener('keydown', function (event) { self.handleKey(event); });
  }
  Controller.prototype.loadPreferences = function () {
    var valid = {};
    MATCH_BEATS.forEach(function (row) { if (row.key) valid[row.key] = true; });
    if (this.storage) {
      try {
        var raw = this.storage.getItem(SEEN_KEY), list = raw ? JSON.parse(raw) : [];
        if (Array.isArray(list)) list.forEach(function (key) { if (valid[key]) this.seen[key] = true; }, this);
        var sound = this.storage.getItem(SOUND_KEY);
        if (sound != null) this.soundEnabled = sound !== '0';
      } catch (e) {}
    }
    this.player.setSoundEnabled(this.soundEnabled);
  };
  Controller.prototype.saveSeen = function () {
    if (!this.storage) return;
    try { this.storage.setItem(SEEN_KEY, JSON.stringify(Object.keys(this.seen).sort())); } catch (e) {}
  };
  Controller.prototype.markSeen = function (key) {
    if (!key) return;
    this.seen[key] = true;
    this.saveSeen();
  };
  Controller.prototype.resetSeen = function () {
    // A learner explicitly starting a new Tutor session is asking for the
    // guided experience again. Keep the sound preference, but do not let an
    // earlier match's emitted keys hide every automatic explanation.
    this.seen = {};
    this.saveSeen();
  };
  Controller.prototype.prefersReducedMotion = function () {
    try {
      if (this.document && this.document.body && this.document.body.classList &&
          (this.document.body.classList.contains('reduce-motion') || this.document.body.classList.contains('reduced-motion') ||
            this.document.body.classList.contains('tutor-reduced-motion'))) return true;
      return !!(this.window && typeof this.window.matchMedia === 'function' && this.window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) { return false; }
  };
  Controller.prototype.ensureRoot = function () {
    if (!this.root || this.root.dataset.mtReady) return !!this.root;
    this.root.innerHTML = '<div class="mt-subtitle" hidden></div>' +
      '<div class="mt-panel-backdrop" hidden><section class="modal mt-panel" role="dialog" aria-modal="true" aria-label="Tutor Bot review"></section></div>';
    this.root.dataset.mtReady = '1';
    this.root.hidden = false;
    return true;
  };
  Controller.prototype.context = function (context) {
    context = context || {};
    if (context.seat != null) this.seat = Number(context.seat) || 0;
    if (context.mode) this.mode = context.mode;
    if (context.active != null) this.active = !!context.active;
    if (context.gameId != null) this.gameId = String(context.gameId || '');
    return { seat: this.seat, mode: this.mode, active: this.active, gameId: this.gameId };
  };
  Controller.prototype.startMatch = function (context, options) {
    options = options || {};
    this.stop();
    // Replay is deliberate for a new local Tutor session. A resumed match
    // uses the default path and retains its one-time explanation history.
    if (options.replay) this.resetSeen();
    var ctx = context || {};
    this.context(ctx);
    if (ctx.active == null) this.active = true;
  };
  Controller.prototype.stop = function () {
    this.clearTimers();
    this.player.stop();
    this.pending = [];
    this.currentSequence = null;
    this.panelMode = null;
    this.lastSnapshot = null;
    this.privacyVisible = false;
    this.active = false;
    this.clearAnimation();
    if (this.root) {
      var subtitle = this.root.querySelector('.mt-subtitle'), backdrop = this.root.querySelector('.mt-panel-backdrop');
      if (subtitle) { subtitle.hidden = true; subtitle.innerHTML = ''; }
      if (backdrop) backdrop.hidden = true;
    }
  };
  Controller.prototype.isBusy = function () { return !!(this.currentSequence || this.panelMode || this.pending.length); };
  Controller.prototype.cancelTypewriter = function () {
    this.typeToken = (this.typeToken || 0) + 1;
    if (this.typeTimer != null) {
      if (this.window && this.window.clearTimeout) this.window.clearTimeout(this.typeTimer);
      else if (typeof clearTimeout === 'function') clearTimeout(this.typeTimer);
    }
    this.typeTimer = null; this.typeAudio = null; this.typing = false;
    resetTypeClock(this);
  };
  Controller.prototype.clearTimers = function () {
    this.cancelTypewriter();
    if (this.sequenceTimer != null && this.window) this.window.clearTimeout(this.sequenceTimer);
    if (this.revealTimer != null && this.window) this.window.clearTimeout(this.revealTimer);
    if (this.animationTimer != null && this.window) this.window.clearTimeout(this.animationTimer);
    if (this.privacyTimer != null && this.window) this.window.clearTimeout(this.privacyTimer);
    this.sequenceTimer = null; this.revealTimer = null; this.animationTimer = null; this.privacyTimer = null;
  };
  Controller.prototype.queueCandidate = function (candidate) {
    if (!candidate || !candidate.key || this.seen[candidate.key]) return false;
    var duplicate = this.pending.some(function (p) { return p.key === candidate.key; });
    if (duplicate || (this.currentSequence && this.currentSequence.key === candidate.key)) return false;
    this.pending.push(candidate);
    this.pending.sort(function (a, b) { return b.priority - a.priority; });
    return true;
  };
  function isFinalTrigger(trigger) {
    return /^(first_match_win|first_match_loss_or_no_winner|first_sequence_win)$/.test(trigger || '');
  }
  Controller.prototype.canEmit = function (candidate) {
    // Never cover a privacy veil, card reveal, prompt, banner, or waiting
    // screen. Final result lines are allowed on the game-over display.
    if (this.privacyVisible) return false;
    var after = this.lastSnapshot || (candidate && candidate.after);
    if (!after) return true;
    if (after.gameover) return !!candidate && isFinalTrigger(candidate.trigger);
    return !(after.reveal || after.prompt || after.banner || after.waiting);
  };
  Controller.prototype.emitNext = function () {
    if (!this.active || this.currentSequence || this.panelMode || !this.pending.length) return false;
    while (this.pending.length) {
      var index = 0;
      // Do not let a stale opening/rule line prevent the final result from
      // appearing when the match ends with a nonempty queue.
      if (this.lastSnapshot && this.lastSnapshot.gameover) {
        index = this.pending.findIndex(function (item) { return isFinalTrigger(item.trigger); });
        if (index < 0) return false;
      }
      var candidate = this.pending[index];
      if (!this.canEmit(candidate)) return false;
      this.pending.splice(index, 1);
      if (this.seen[candidate.key]) continue;
      if (!this.emit(candidate)) continue;
      this.markSeen(candidate.key);
      return true;
    }
    return false;
  };
  Controller.prototype.observe = function (before, after, action, analysisEvent, context) {
    this.context(context || {});
    if (!this.active || !after) return false;
    this.lastSnapshot = after;
    var seat = this.seat, self = this, candidates = [];
    function own(pid) { return pid == null || Number(pid) === Number(seat); }
    function add(key, trigger, priority, signal) {
      if (!own(signal && signal.pid)) return;
      self.queueCandidate({ key: key, trigger: trigger, priority: priority, signal: signal || {}, after: after });
    }
    var signals = freshSignals(before, after);
    signals.forEach(function (signal) {
      if (!own(signal.pid) || (signal.kind !== 'start' && signal.pid == null)) return;
      if (signal.kind === 'start') add('match_start_once', 'match_start', 100, signal);
      else if (signal.kind === 'seq' && Number(signal.step) >= 3) add('first_sequence_win_once', 'first_sequence_win', 95, signal);
      else if (signal.kind === 'exact_miss') add('first_exact_miss_once', 'first_exact_finish_miss', 85, signal);
      else if (signal.kind === 'ladder') add('first_ladder_once', 'first_ladder', 80, signal);
      else if (signal.kind === 'snake') add('first_snake_once', 'first_snake', 81, signal);
      else if (signal.kind === 'nemo') add('first_nemo_turn_once', 'first_point_nemo_turn', 75, signal);
      else if (signal.kind === 'card_play') add('first_card_play_once', 'first_card_play', 78, signal);
      else if (signal.kind === 'draw') {
        var landed = after.lastLanded, previous = before && before.lastLanded;
        var newLanding = !!(landed && Number(landed.pid) === Number(signal.pid) &&
          (!previous || Number(previous.pid) !== Number(landed.pid) || Number(previous.tile) !== Number(landed.tile)));
        var rolled = !!(action && action.type === 'ROLL') ||
          !!(after.rolledThisTurn && (!before || !before.rolledThisTurn));
        if (finite(signal.tile) && Number(signal.tile) > 0 && Number(signal.tile) % 2 === 0 && (newLanding || rolled)) {
          add('first_card_draw_once', 'first_even_tile_draw', 70, signal);
        }
        if (after.reveal && after.reveal.goodKept &&
            (after.reveal.pid == null || Number(after.reveal.pid) === Number(signal.pid))) {
          add('first_good_card_hold_once', 'first_good_card_kept', 71, signal);
        }
      } else if (signal.kind === 'roll') add('first_roll_once', 'first_roll', 60, signal);
    });
    if (before && before.phase === 'lobby' && after.phase !== 'lobby' && !after.gameover) add('match_start_once', 'match_start', 100, {});
    if (after.gameover && (!before || !before.gameover)) {
      if (Number(after.winner) === Number(seat)) add('first_match_win_once', 'first_match_win', 90, { pid: seat });
      else add('first_match_loss_once', 'first_match_loss_or_no_winner', 90, { pid: seat });
    }
    var ownAction = !!(action && (action.seat == null || Number(action.seat) === Number(seat)));
    var eventPid = analysisEvent && analysisEvent.pid != null ? Number(analysisEvent.pid) : null;
    if (ownAction && action && action.type === 'PLAY_CARD' && analysisEvent &&
        analysisEvent.actionType === 'PLAY_CARD' && (eventPid == null || eventPid === Number(seat)) &&
        !signals.some(function (s) { return s.kind === 'card_play'; })) {
      add('first_card_play_once', 'first_card_play', 78, { pid: eventPid == null ? seat : eventPid });
    }
    if (ownAction && action && action.type === 'ROLL' && analysisEvent && analysisEvent.actionType === 'ROLL' &&
        !signals.some(function (s) { return s.kind === 'roll'; })) {
      add('first_roll_once', 'first_roll', 60, { pid: eventPid == null ? seat : eventPid });
    }
    if (after.prompt && after.prompt.tableCall && !after.prompt.private && after.prompt.forPid != null &&
        (!before || !before.prompt || before.prompt.forPid !== after.prompt.forPid)) {
      add('first_table_call_once', 'first_table_call_prompt', 88, { pid: after.prompt.forPid });
    }
    // Private-reveal guidance is queued by privacyScreen(), only when the
    // actual pass-and-play veil is visible. A bot's private reveal must not
    // produce a learner-facing privacy interruption when privacy is off.
    this.emitNext();
    return this.pending.length > 0 || !!this.currentSequence;
  };
  Controller.prototype.logOpened = function (context) {
    this.context(context || {});
    if (!this.active || !this.lastSnapshot || !this.lastSnapshot.eventCount) return false;
    this.queueCandidate({ key: 'first_log_review_once', trigger: 'first_log_review_after_event', priority: 50, signal: {}, after: this.lastSnapshot });
    return this.emitNext();
  };
  Controller.prototype.privacyScreen = function (context, visible) {
    this.context(context || {});
    this.privacyVisible = !!visible;
    if (!this.active) return false;
    if (visible) {
      if (this.privacyTimer != null && this.window) this.window.clearTimeout(this.privacyTimer);
      this.privacyTimer = null;
      this.queueCandidate({ key: 'first_private_reveal_once', trigger: 'first_private_reveal', priority: 87, signal: { pid: this.seat }, after: null });
      return false;
    }
    // render() can run before observe() synchronizes the new snapshot. Resume
    // after that call stack so a stale before-state cannot release the line.
    var self = this;
    if (this.window && this.window.setTimeout) {
      if (this.privacyTimer != null) this.window.clearTimeout(this.privacyTimer);
      this.privacyTimer = this.window.setTimeout(function () {
        self.privacyTimer = null;
        if (!self.privacyVisible) self.emitNext();
      }, 0);
      return false;
    }
    return this.emitNext();
  };
  Controller.prototype.rowsFor = function (trigger) {
    return MATCH_BEATS.filter(function (row) { return row.trigger === trigger; }).sort(function (a, b) {
      return String(a.sequence).localeCompare(String(b.sequence));
    });
  };
  Controller.prototype.emit = function (candidate) {
    var rows = this.rowsFor(candidate.trigger), beats = [];
    rows.forEach(function (row) {
      if (row.kind === 'subtext' && beats.length) beats[beats.length - 1].subtext = row.text;
      else beats.push({ text: row.text, audio: row.audio || '', subtext: '', row: row });
    });
    if (!beats.length) return false;
    this.currentSequence = { key: candidate.key, trigger: candidate.trigger, beats: beats, index: 0, candidate: candidate };
    this.showBeat();
    return true;
  };
  Controller.prototype.clearTypewriterTimer = function () {
    if (this.typeTimer != null) {
      if (this.window && this.window.clearTimeout) this.window.clearTimeout(this.typeTimer);
      else if (typeof clearTimeout === 'function') clearTimeout(this.typeTimer);
    }
    this.typeTimer = null;
  };
  Controller.prototype.updateBeatText = function (sequence, beat) {
    if (!this.root || this.currentSequence !== sequence) return;
    var subtitle = this.root.querySelector('.mt-subtitle'), line = subtitle && subtitle.querySelector('.mt-line');
    if (!line) return;
    var text = String(beat.text || '');
    line.textContent = text.slice(0, this.charIndex);
    if (line.classList) {
      if (this.typing) line.classList.add('typing');
      else line.classList.remove('typing');
    }
  };
  Controller.prototype.updateBeatActions = function (sequence) {
    if (!this.root || this.currentSequence !== sequence) return;
    var subtitle = this.root.querySelector('.mt-subtitle'), next = subtitle && subtitle.querySelector('[data-mt-next]');
    if (!next) return;
    next.textContent = this.typing ? 'SHOW FULL TEXT' : (sequence.index >= sequence.beats.length - 1 ? 'DONE' : 'NEXT');
  };
  Controller.prototype.finishTyping = function () {
    if (this.panelMode === 'recap') { this.finishRecapTyping(); return; }
    if (!this.currentSequence) return;
    var sequence = this.currentSequence, beat = sequence.beats[sequence.index];
    this.typeToken = (this.typeToken || 0) + 1;
    this.clearTypewriterTimer();
    this.charIndex = String(beat.text || '').length;
    this.typing = false;
    this.typeAudio = null;
    this.updateBeatText(sequence, beat);
    this.updateBeatActions(sequence);
    if (beat.subtext && this.root) {
      var subtitle = this.root.querySelector('.mt-subtitle'), subtext = subtitle && subtitle.querySelector('.mt-subtext');
      if (subtext) subtext.textContent = beat.subtext;
    }
  };
  Controller.prototype.scheduleSequenceAdvance = function (sequence, delay) {
    if (!this.window || !this.window.setTimeout || this.currentSequence !== sequence) return;
    var self = this, beatIndex = sequence.index;
    if (this.sequenceTimer != null) this.window.clearTimeout(this.sequenceTimer);
    this.sequenceTimer = this.window.setTimeout(function () {
      self.sequenceTimer = null;
      if (self.currentSequence === sequence && sequence.index === beatIndex) self.advanceSequence(true);
    }, Math.max(0, Number(delay) || 0));
  };
  Controller.prototype.scheduleTypewriterTick = function (token, delay) {
    if (!this.typing || token !== this.typeToken) return;
    var schedule = this.window && this.window.setTimeout ? this.window.setTimeout.bind(this.window) :
      (typeof setTimeout === 'function' ? setTimeout : null);
    if (!schedule) return;
    var self = this;
    this.clearTypewriterTimer();
    this.typeTimer = schedule(function () {
      self.typeTimer = null;
      if (self.typing && token === self.typeToken) self.typeTick(token);
    }, delay == null ? 32 : delay);
  };
  Controller.prototype.startTypewriter = function (sequence, beat, audio) {
    this.cancelTypewriter();
    var token = this.typeToken;
    this.typeAudio = audio || null;
    this.typeStartedAt = clockNow(this.window);
    this.typeFallbackDuration = speechDuration(beat.text);
    resetTypeClock(this);
    this.charIndex = 0;
    this.typing = true;
    this.updateBeatText(sequence, beat);
    this.updateBeatActions(sequence);
    if (!String(beat.text || '').length) {
      this.finishTyping();
      this.scheduleSequenceAdvance(sequence, SEQUENCE_HOLD_MS);
      return;
    }
    this.scheduleTypewriterTick(token, 0);
  };
  Controller.prototype.typeTick = function (token) {
    if (!this.typing || token !== this.typeToken) return;
    if (this.panelMode === 'recap') { this.recapTypeTick(token); return; }
    if (!this.currentSequence) return;
    var sequence = this.currentSequence, beat = sequence.beats[sequence.index];
    var text = String(beat.text || ''), timing = typewriterProgress(this, this.charIndex, text.length);
    var usingFallback = timing.fallback, progress = timing.progress;
    progress = Math.max(0, Math.min(1, progress));
    var next = progress >= 1 ? text.length : Math.floor(progress * text.length);
    if (next < this.charIndex) next = this.charIndex;
    // Show a first character even on the initial zero-time tick. A stalled
    // media element therefore cannot leave an empty subtitle on screen.
    if (usingFallback && this.charIndex === 0 && next === 0 && text.length) next = 1;
    this.charIndex = next;
    this.updateBeatText(sequence, beat);
    if (progress >= 1 || this.charIndex >= text.length) {
      this.finishTyping();
      this.scheduleSequenceAdvance(sequence, SEQUENCE_HOLD_MS);
      return;
    }
    this.scheduleTypewriterTick(token, 32);
  };
  Controller.prototype.showBeat = function () {
    if (!this.currentSequence || !this.root) return;
    var sequence = this.currentSequence, beat = sequence.beats[sequence.index], beatIndex = sequence.index, self = this;
    var subtitle = this.root.querySelector('.mt-subtitle');
    if (!subtitle) return;
    this.cancelTypewriter();
    if (this.sequenceTimer != null && this.window) this.window.clearTimeout(this.sequenceTimer);
    this.sequenceTimer = null;
    if (this.player && this.player.stop) this.player.stop();
    subtitle.hidden = false;
    if (subtitle.classList) {
      subtitle.classList.remove('animate');
      void subtitle.offsetWidth;
      subtitle.classList.add('animate');
    }
    subtitle.innerHTML = '<div class="mt-subtitle-meta"><b>TUTOR BOT</b>' +
      '<button type="button" data-mt-sound aria-pressed="' + (this.soundEnabled ? 'true' : 'false') + '">' + (this.soundEnabled ? 'SOUND ON' : 'SOUND OFF') + '</button></div>' +
      '<p class="mt-line" aria-live="polite" aria-atomic="true"></p>' + (beat.subtext ? '<small class="mt-subtext"></small>' : '') +
      '<div class="mt-subtitle-actions"><button type="button" class="ghost small" data-mt-skip>SKIP</button><button type="button" class="primary small" data-mt-next>NEXT</button></div>';
    var reduced = this.prefersReducedMotion();
    this.charIndex = reduced ? String(beat.text || '').length : 0;
    this.typing = false;
    this.updateBeatText(sequence, beat);
    if (beat.subtext && reduced) {
      var initialSubtext = subtitle.querySelector('.mt-subtext');
      if (initialSubtext) initialSubtext.textContent = beat.subtext;
    }
    this.updateBeatActions(sequence);
    var animation = this.animationFor(sequence.trigger, sequence.candidate, beat.row);
    this.animate(animation);
    if (subtitle.classList) {
      var pawnCamera = !reduced && (animation.selectors || []).some(function (item) {
        return item.className === 'mt-fx-pawn-focus';
      });
      subtitle.classList.toggle('mt-subtitle-pawn-focus', pawnCamera);
    }
    var played = false, finished = false;
    if (beat.audio && this.soundEnabled) {
      played = this.player.play(beat.audio, {
        onEnded: function () {
          if (finished || self.currentSequence !== sequence || sequence.index !== beatIndex) return;
          finished = true;
          self.finishTyping();
          self.scheduleSequenceAdvance(sequence, SEQUENCE_HOLD_MS);
        },
        onError: function () {
          if (finished || self.currentSequence !== sequence || sequence.index !== beatIndex) return;
          finished = true;
          self.typeAudio = null;
          if (reduced) {
            self.finishTyping();
            self.scheduleSequenceAdvance(sequence, SEQUENCE_HOLD_MS);
          } else {
            // Audio is optional: keep the same visible, animated line with a
            // bounded text-only clock instead of jumping to the full answer.
            self.startTypewriter(sequence, beat, null);
          }
        }
      });
    }
    if (finished) return;
    if (reduced) {
      if (!played) this.scheduleSequenceAdvance(sequence, speechDuration(beat.text) + SEQUENCE_HOLD_MS);
      return;
    }
    this.startTypewriter(sequence, beat, played && this.player.current ? this.player.current : null);
  };
  Controller.prototype.advanceSequence = function (force) {
    if (!this.currentSequence) return;
    if (this.typing && !force) { this.finishTyping(); return; }
    if (this.typing) this.finishTyping();
    this.cancelTypewriter();
    if (this.sequenceTimer != null && this.window) this.window.clearTimeout(this.sequenceTimer);
    this.sequenceTimer = null;
    this.player.stop();
    if (this.currentSequence.index < this.currentSequence.beats.length - 1) {
      this.currentSequence.index += 1;
      this.showBeat();
    } else this.closeSequence(false);
  };
  Controller.prototype.closeSequence = function (clearPending) {
    this.clearAnimation();
    this.cancelTypewriter();
    if (this.sequenceTimer != null && this.window) this.window.clearTimeout(this.sequenceTimer);
    this.sequenceTimer = null;
    this.player.stop();
    this.currentSequence = null;
    if (this.root) {
      var subtitle = this.root.querySelector('.mt-subtitle');
      if (subtitle) { subtitle.hidden = true; subtitle.innerHTML = ''; }
    }
    if (clearPending) this.pending = [];
    else this.emitNext();
  };
  function isCardDrawAnimation(animation) {
    if (!animation) return false;
    if (animation.trigger === 'first_even_tile_draw') return true;
    if ((animation.effects || []).indexOf('highlight-non-nemo-even-tiles') >= 0) return true;
    return (animation.selectors || []).some(function (item) {
      return item.className === 'mt-fx-even-highlight' || item.className === 'mt-even-highlight';
    });
  }
  // Manifest effect names are presentation metadata, not selectors to execute
  // blindly.  These fixed mappings only touch public, already-rendered match
  // elements.  In particular, no hand, deck, prompt option, or private choice
  // is ever inserted into a selector or an effect payload.
  function effectSelectors(animation, name) {
    var out = [], pid = animation.pid, tile = animation.tile;
    var from = animation.fromTile, to = animation.toTile != null ? animation.toTile : tile;
    // A recap has no event signal. Use the public snake/ladder head tiles,
    // rather than painting the whole board or relying on a current pawn tile.
    // Keep these lists synchronized with Engine.SNAKES and Engine.LADDERS.
    var recapSnakeTiles = [13, 17, 46, 73, 84, 99];
    var recapLadderTiles = [14, 21, 28, 57, 62];
    function add(selector, className) { if (selector && className) out.push({ selector: selector, className: className }); }
    function pawn(className) { add(pid == null ? '#board [data-pawn]' : '#board [data-pawn="' + Number(pid) + '"]', className); }
    function tileAt(value, className) {
      if (value != null && isFinite(Number(value))) add('#board [data-tile="' + Number(value) + '"]', className);
    }
    function tileList(values, className) { values.forEach(function (value) { tileAt(value, className); }); }
    function glowTile(className) {
      tileAt(tile, className);
      if (tile == null && animation.trigger === 'post_match_recap') add('#board .tile.here', className);
    }
    switch (name) {
      case 'trigger-animation-effects-sequence':
        add('#board', 'mt-fx-match-enter'); add('#turnPanel', 'mt-fx-turn-enter'); break;
      case 'borders-fall-apart': add('#board', 'mt-fx-borders'); break;
      case 'text-to-bottom-subtitles': add('#matchFirstTutorial .mt-subtitle', 'mt-fx-subtitle-bottom'); break;
      case 'board-slide-centre': add('#board', 'mt-fx-board-slide'); break;
      case 'camera-zoom-player-pawn':
        add('#board', 'mt-fx-camera-zoom'); pawn('mt-fx-pawn-focus'); tileAt(tile, 'mt-fx-pawn-origin'); break;
      case 'camera-zoom-hold':
        add('#board', 'mt-fx-camera-hold'); pawn('mt-fx-pawn-focus'); tileAt(tile, 'mt-fx-pawn-origin'); break;
      case 'background-dim':
        add('#board', 'mt-fx-environment-dim');
        add('#turnPanel, #handPanel, #playersPanel, #logPanel, #deckPanel', 'mt-fx-dim');
        break;
      case 'zoom-out': add('#board', 'mt-fx-zoom-out'); break;
      case 'transition-ordinary-ui':
        add('#board', 'mt-fx-ordinary-ui'); add('#turnPanel', 'mt-fx-turn-enter'); break;
      case 'roll-d6-illuminate':
        add('#turnPanel [data-roll]', 'mt-fx-roll-light'); add('#turnPanel .die', 'mt-fx-die-light'); break;
      case 'dice-roll':
        add('#turnPanel .die', 'mt-fx-die-roll'); add('#turnPanel [data-roll]', 'mt-fx-roll-light'); break;
      case 'dice-pulse':
        add('#turnPanel .die', 'mt-fx-die-pulse'); add('#turnPanel [data-roll]', 'mt-fx-roll-light'); break;
      case 'pawn-glide':
        pawn('mt-fx-pawn-glide'); tileAt(from, 'mt-fx-pawn-origin'); glowTile('mt-fx-tile-glow'); break;
      case 'pawn-climb':
        pawn('mt-fx-pawn-climb'); tileAt(to, 'mt-fx-ladder-glow'); break;
      case 'pawn-slide':
        pawn('mt-fx-pawn-slide'); tileAt(from, 'mt-fx-snake-trail'); tileAt(to, 'mt-fx-snake-trail'); break;
      case 'dragback':
        pawn('mt-fx-dragback'); tileAt(from, 'mt-fx-nemo-wave'); tileAt(to, 'mt-fx-nemo-wave'); add('#board .nemo', 'mt-fx-nemo-wave'); break;
      case 'tile-glow': glowTile('mt-fx-tile-glow'); break;
      case 'ladder-glow':
        tileAt(to, 'mt-fx-ladder-glow'); tileAt(from, 'mt-fx-ladder-glow');
        if (from == null && to == null && animation.trigger === 'post_match_recap') tileList(recapLadderTiles, 'mt-fx-ladder-glow'); break;
      case 'snake-trail':
        tileAt(from, 'mt-fx-snake-trail'); tileAt(to, 'mt-fx-snake-trail');
        if (from == null && to == null && animation.trigger === 'post_match_recap') tileList(recapSnakeTiles, 'mt-fx-snake-trail'); break;
      case 'highlight-non-nemo-even-tiles': add('#board .tile', 'mt-fx-even-highlight'); break;
      case 'card-flip': add('#cardActivityFace, #cardBanner, #handPanel .hcard', 'mt-fx-card-flip'); break;
      case 'card-play': add('#cardActivityFace, #cardBanner', 'mt-fx-card-play'); break;
      case 'hand-highlight': add('#handPanel .handgrid, #handPanel .hcard', 'mt-fx-hand'); break;
      case 'privacy-icon': add('#handPanel', 'mt-fx-privacy'); break;
      case 'log-highlight': add('#logPanel', 'mt-fx-log'); add('#logPanel .logline', 'mt-fx-log-line'); break;
      case 'move-rating-highlight': add('#logPanel .logline, #overlay .match-analysis', 'mt-fx-rating'); break;
      case 'nemo-wave': add('#board .nemo', 'mt-fx-nemo-wave'); break;
      case 'finish-dim': add('[data-tile="100"]', 'mt-fx-finish-dim'); break;
      case 'finish-pulse': add('[data-tile="100"]', 'mt-fx-finish-pulse'); break;
      case 'sequence-complete': add('#board .seqdot', 'mt-fx-sequence'); break;
      case 'sequence-pulse': add('#board .seqdot', 'mt-fx-sequence'); break;
      case 'win-pulse': add('#overlay .win-story', 'mt-fx-win'); break;
      case 'result-settle': add('#overlay .win-story', 'mt-fx-result'); break;
      case 'prompt-pulse': add('#overlay .modal', 'mt-fx-prompt'); break;
      case 'privacy-veil': add('#overlay.privacy-screen', 'mt-fx-privacy-veil'); break;
      default: break;
    }
    return out;
  }
  Controller.prototype.animationFor = function (trigger, candidate, row) {
    var signal = candidate && candidate.signal ? candidate.signal : {}, after = candidate && candidate.after ? candidate.after : this.lastSnapshot;
    var pid = signal.pid != null ? Number(signal.pid) : (after && after.winner != null ? Number(after.winner) : this.seat);
    var player = after && after.players ? after.players.filter(function (p) { return Number(p.i) === Number(pid); })[0] : null;
    var animation = { trigger: trigger, pid: pid, tile: player ? player.tile : null,
      fromTile: signal.from != null ? signal.from : null, toTile: signal.to != null ? signal.to : null, selectors: [], effects: [] };
    function add(selector, className) {
      if (!selector || !className) return;
      if (!animation.selectors.some(function (item) { return item.selector === selector && item.className === className; })) {
        animation.selectors.push({ selector: selector, className: className });
      }
    }
    if (trigger === 'match_start') { add('#board', 'mt-board-highlight'); add('#turnPanel', 'mt-turn-highlight'); }
    else if (trigger === 'first_roll') { add('#turnPanel .die', 'mt-die-highlight'); add('#board', 'mt-board-highlight'); }
    else if (trigger === 'first_ladder' || trigger === 'first_snake') add('#board', 'mt-board-highlight');
    else if (trigger === 'first_even_tile_draw') { add('#cardActivity', 'mt-card-highlight'); add('#cardBanner', 'mt-card-highlight'); add('#board', 'mt-even-highlight'); }
    else if (trigger === 'first_good_card_kept') add('#handPanel', 'mt-hand-highlight');
    else if (trigger === 'first_card_play') { add('#handPanel', 'mt-hand-highlight'); add('#logPanel', 'mt-log-highlight'); add('#tutorPanel', 'mt-turn-highlight'); }
    else if (trigger === 'first_point_nemo_turn') { add('#board', 'mt-nemo-highlight'); add('[data-tile="0"]', 'mt-nemo-highlight'); }
    else if (trigger === 'first_exact_finish_miss') { add('[data-tile="100"]', 'mt-finish-highlight'); add('#turnPanel .die', 'mt-die-highlight'); }
    else if (trigger === 'first_sequence_win') { add('#board .seqdot', 'mt-sequence-highlight'); add('#overlay .win-story', 'mt-win-highlight'); }
    else if (trigger === 'first_match_win' || trigger === 'first_match_loss_or_no_winner') { add('#overlay .win-story', 'mt-win-highlight'); add('#logPanel', 'mt-log-highlight'); }
    else if (trigger === 'first_log_review_after_event') add('#logPanel', 'mt-log-highlight');
    else if (trigger === 'first_table_call_prompt' || trigger === 'first_private_reveal') add('#overlay', 'mt-privacy-highlight');
    var names = row && row.animation ? String(row.animation).split(';') : [];
    names.forEach(function (name) {
      name = name.trim();
      if (!name) return;
      animation.effects.push(name);
      effectSelectors(animation, name).forEach(function (item) { add(item.selector, item.className); });
    });
    return animation;
  };
  Controller.prototype.clearAnimation = function () {
    if (this.animationTimer != null && this.window) this.window.clearTimeout(this.animationTimer);
    this.animationTimer = null;
    this.animatedElements.forEach(function (item) { if (item.el && item.el.classList) item.el.classList.remove(item.className); });
    this.animatedElements = [];
    this.currentAnimation = null;
    this.animationHold = false;
    // The companion and the manifest controller share board decorations.
    // Clear those too, rather than leaving a pawn or tile behind after a beat.
    if (this.onClear) { try { this.onClear(); } catch (e) {} }
  };
  Controller.prototype.applyAnimation = function (animation) {
    if (!animation || !this.document) return;
    (animation.selectors || []).forEach(function (item) {
      var elements = this.document.querySelectorAll(item.selector);
      Array.prototype.forEach.call(elements, function (el) {
        // Even-tile highlighting is resolved below with numeric tile data;
        // do not let the generic selector paint odd or Nemo tiles as well.
        if (item.className === 'mt-fx-even-highlight' || item.className === 'mt-even-highlight') return;
        el.classList.add(item.className);
        this.animatedElements.push({ el: el, className: item.className });
      }, this);
    }, this);
    var evenDraw = isCardDrawAnimation(animation);
    if (evenDraw) {
      Array.prototype.forEach.call(this.document.querySelectorAll('#board .tile'), function (el) {
        var tile = Number(el.getAttribute('data-tile'));
        if (tile > 0 && tile % 2 === 0 && !el.classList.contains('nemo')) {
          el.classList.add('mt-even-highlight', 'mt-fx-even-highlight');
          this.animatedElements.push({ el: el, className: 'mt-even-highlight' });
          this.animatedElements.push({ el: el, className: 'mt-fx-even-highlight' });
        }
      }, this);
    }
  };
  Controller.prototype.animate = function (animation) {
    this.clearAnimation();
    if (!animation || !this.document) return;
    // Motion is optional; the subtitle and all game controls remain available.
    if (this.prefersReducedMotion && this.prefersReducedMotion()) return;
    this.currentAnimation = animation;
    this.animationHold = isCardDrawAnimation(animation) || (animation.selectors || []).some(function (item) {
      return ['mt-fx-camera-zoom', 'mt-fx-camera-hold', 'mt-fx-pawn-focus', 'mt-fx-environment-dim', 'mt-fx-dim'].indexOf(item.className) >= 0;
    });
    this.applyAnimation(animation);
    try { this.onAnimate(animation); } catch (e) {}
    // Opening camera/pawn/dim and card-draw tile states belong to their
    // dialogue beat. showBeat()/closeSequence() replace or clear them. Other
    // manifest effects retain their original bounded cleanup so gameplay is
    // unchanged.
    if (!this.animationHold && this.window) {
      var self = this;
      this.animationTimer = this.window.setTimeout(function () { self.clearAnimation(); }, 1500);
    }
  };
  Controller.prototype.refreshAnimation = function () {
    // renderBoard() replaces pawn and tile nodes. Reapply only the held public
    // opening/card-draw effect to those new nodes without restarting dialogue or audio.
    var animation = this.currentAnimation;
    if (!animation || !this.animationHold || !this.document) return;
    if (this.prefersReducedMotion && this.prefersReducedMotion()) { this.clearAnimation(); return; }
    this.clearAnimation();
    this.currentAnimation = animation;
    this.animationHold = true;
    this.applyAnimation(animation);
    try { this.onAnimate(animation); } catch (e) {}
  };
  Controller.prototype.setSound = function (enabled) {
    this.soundEnabled = !!enabled;
    this.player.setSoundEnabled(this.soundEnabled);
    if (!this.soundEnabled && this.currentSequence) {
      var wasTyping = this.typing;
      this.typeAudio = null;
      if (wasTyping) this.finishTyping();
      this.scheduleSequenceAdvance(this.currentSequence, SEQUENCE_HOLD_MS);
    } else if (!this.soundEnabled && this.panelMode === 'recap') {
      this.typeAudio = null;
      if (this.typing) this.finishRecapTyping();
    }
    if (this.storage) { try { this.storage.setItem(SOUND_KEY, this.soundEnabled ? '1' : '0'); } catch (e) {} }
    if (this.root) Array.prototype.forEach.call(this.root.querySelectorAll('[data-mt-sound]'), function (button) {
      button.textContent = this.soundEnabled ? 'SOUND ON' : 'SOUND OFF';
      button.setAttribute('aria-pressed', this.soundEnabled ? 'true' : 'false');
    }, this);
  };
  Controller.prototype.openRecap = function () {
    if (!this.ensureRoot()) return false;
    this.closeSequence(true);
    this.closePanel(true);
    this.panelMode = 'recap'; this.recapIndex = 0;
    this.renderRecap();
    return true;
  };
  Controller.prototype.updateRecapText = function () {
    if (this.panelMode !== 'recap' || !this.root) return;
    var panel = this.root.querySelector('.mt-panel'), container = panel && panel.querySelector('[data-mt-recap-text]');
    if (container && container.classList) {
      if (this.typing) container.classList.add('typing');
      else container.classList.remove('typing');
    }
    var next = panel && panel.querySelector('[data-mt-next]');
    if (next) next.textContent = this.typing ? 'SHOW FULL TEXT' : (this.recapIndex === RECAP.length - 1 ? 'DONE' : 'NEXT');
    if (!panel || !panel.querySelectorAll) return;
    var nodes = panel.querySelectorAll('[data-recap-paragraph]');
    Array.prototype.forEach.call(nodes, function (node, index) {
      var paragraph = this.recapParagraphs[index];
      if (!paragraph) return;
      var count = Math.max(0, Math.min(paragraph.text.length, this.recapCharIndex - paragraph.start));
      node.innerHTML = esc(paragraph.text.slice(0, count)).replace(/\n/g, '<br>');
    }, this);
  };
  Controller.prototype.finishRecapTyping = function () {
    if (this.panelMode !== 'recap') return;
    this.typeToken = (this.typeToken || 0) + 1;
    this.clearTypewriterTimer();
    this.recapCharIndex = this.recapFullText.length;
    this.typing = false;
    this.typeAudio = null;
    this.updateRecapText();
  };
  Controller.prototype.startRecapTypewriter = function (audio) {
    this.cancelTypewriter();
    var token = this.typeToken;
    this.typeAudio = audio || null;
    this.typeStartedAt = clockNow(this.window);
    this.typeFallbackDuration = speechDuration(this.recapFullText);
    resetTypeClock(this);
    this.recapCharIndex = 0;
    this.typing = true;
    this.updateRecapText();
    if (!this.recapFullText.length) { this.finishRecapTyping(); return; }
    this.scheduleTypewriterTick(token, 0);
  };
  Controller.prototype.recapTypeTick = function (token) {
    if (this.panelMode !== 'recap' || !this.typing || token !== this.typeToken) return;
    var timing = typewriterProgress(this, this.recapCharIndex, this.recapFullText.length);
    var usingFallback = timing.fallback, progress = timing.progress;
    progress = Math.max(0, Math.min(1, progress));
    var next = progress >= 1 ? this.recapFullText.length : Math.floor(progress * this.recapFullText.length);
    if (next < this.recapCharIndex) next = this.recapCharIndex;
    if (usingFallback && this.recapCharIndex === 0 && next === 0 && this.recapFullText.length) next = 1;
    this.recapCharIndex = next;
    this.updateRecapText();
    if (progress >= 1 || this.recapCharIndex >= this.recapFullText.length) { this.finishRecapTyping(); return; }
    this.scheduleTypewriterTick(token, 32);
  };
  Controller.prototype.renderRecap = function () {
    if (this.panelMode !== 'recap' || !this.root) return;
    var step = RECAP[this.recapIndex], backdrop = this.root.querySelector('.mt-panel-backdrop'), panel = this.root.querySelector('.mt-panel');
    if (!step || !backdrop || !panel) return;
    var self = this, fullText = String(step.text || ''), reduced = this.prefersReducedMotion(), recapIndex = this.recapIndex;
    this.cancelTypewriter();
    this.recapFullText = fullText;
    this.recapParagraphs = recapParagraphs(fullText);
    this.recapCharIndex = reduced ? fullText.length : 0;
    this.typing = false;
    backdrop.hidden = false;
    var paragraphs;
    if (reduced) {
      paragraphs = this.recapParagraphs.map(function (paragraph) {
        return '<p>' + esc(paragraph.text).replace(/\n/g, '<br>') + '</p>';
      }).join('');
    } else {
      paragraphs = this.recapParagraphs.map(function (paragraph, index) {
        return '<p data-recap-paragraph="' + index + '"></p>';
      }).join('');
    }
    panel.innerHTML = '<div class="kicker"><span>RULES RECAP</span><span>STEP ' + (this.recapIndex + 1) + ' / ' + RECAP.length + '</span></div>' +
      '<h2>RULES RECAP</h2><div class="mt-recap-text" data-mt-recap-text>' + paragraphs + '</div>' +
      '<div class="actions mt-panel-actions"><button type="button" class="ghost" data-mt-back' + (this.recapIndex === 0 ? ' disabled' : '') + '>BACK</button>' +
      '<button type="button" class="primary" data-mt-next>' + (this.recapIndex === RECAP.length - 1 ? 'DONE' : 'NEXT') + '</button>' +
      '<button type="button" class="ghost" data-mt-skip>SKIP</button><button type="button" class="ghost small" data-mt-sound aria-pressed="' + (this.soundEnabled ? 'true' : 'false') + '">' + (this.soundEnabled ? 'SOUND ON' : 'SOUND OFF') + '</button></div>';
    this.animate(this.recapAnimation(this.recapIndex));
    var played = false, finished = false;
    if (step.audio && this.soundEnabled) {
      played = this.player.play(step.audio, {
        onEnded: function () {
          if (finished || self.panelMode !== 'recap' || self.recapIndex !== recapIndex) return;
          finished = true;
          self.finishRecapTyping();
        },
        onError: function () {
          if (finished || self.panelMode !== 'recap' || self.recapIndex !== recapIndex) return;
          finished = true;
          self.typeAudio = null;
          if (reduced) self.finishRecapTyping();
          else self.startRecapTypewriter(null);
        }
      });
    }
    if (finished) return;
    if (reduced) {
      this.recapCharIndex = fullText.length;
      this.typing = false;
      this.updateRecapText();
    } else this.startRecapTypewriter(played && this.player.current ? this.player.current : null);
    var next = panel.querySelector('[data-mt-next]');
    if (next && next.focus) next.focus();
  };
  Controller.prototype.recapAnimation = function (index) {
    var animations = [
      { selectors: [{ selector: '#turnPanel .die', className: 'mt-die-highlight' }, { selector: '#board', className: 'mt-board-highlight' }] },
      { selectors: [{ selector: '#board', className: 'mt-board-highlight' }] },
      { selectors: [{ selector: '#cardActivity', className: 'mt-card-highlight' }, { selector: '#handPanel', className: 'mt-hand-highlight' }] },
      { selectors: [{ selector: '#board', className: 'mt-nemo-highlight' }] },
      { selectors: [{ selector: '[data-tile="100"]', className: 'mt-finish-highlight' }, { selector: '#board .seqdot', className: 'mt-sequence-highlight' }, { selector: '#overlay .win-story', className: 'mt-win-highlight' }] },
      { selectors: [{ selector: '#logPanel', className: 'mt-log-highlight' }] }
    ];
    var base = animations[index] || { selectors: [] }, row = RECAP[index];
    var animation = this.animationFor('post_match_recap', { signal: {}, after: this.lastSnapshot }, row);
    animation.pid = this.seat;
    animation.selectors = base.selectors.concat(animation.selectors.filter(function (item) {
      return !base.selectors.some(function (old) { return old.selector === item.selector && old.className === item.className; });
    }));
    return animation;
  };
  Controller.prototype.recapNext = function () {
    if (this.panelMode !== 'recap') return;
    if (this.typing) { this.finishRecapTyping(); return; }
    this.cancelTypewriter();
    this.player.stop();
    if (this.recapIndex < RECAP.length - 1) { this.recapIndex += 1; this.renderRecap(); }
    else this.closePanel();
  };
  Controller.prototype.recapBack = function () {
    if (this.panelMode !== 'recap' || this.recapIndex <= 0) return;
    this.cancelTypewriter(); this.player.stop(); this.recapIndex -= 1; this.renderRecap();
  };
  Controller.prototype.openOverview = function (payload, context) {
    if (!this.ensureRoot()) return false;
    this.context(context || {});
    this.closeSequence(true); this.closePanel(true);
    this.overview = buildOverview(payload, { seat: this.seat });
    this.overviewCounts = {};
    TIER_ORDER.forEach(function (tier) { this.overviewCounts[tier] = 0; }, this);
    this.revealed = 0; this.panelMode = 'overview';
    this.renderOverviewShell();
    this.revealNextRow(false);
    return true;
  };
  Controller.prototype.renderOverviewShell = function () {
    if (this.panelMode !== 'overview' || !this.root || !this.overview) return;
    var backdrop = this.root.querySelector('.mt-panel-backdrop'), panel = this.root.querySelector('.mt-panel');
    if (!backdrop || !panel) return;
    backdrop.hidden = false;
    var tally = TIER_ORDER.filter(function (tier) { return this.overview.tiers[tier] > 0; }, this).map(function (tier) {
      return '<span class="mt-tier mt-tier-' + tier + '" data-overview-tier="' + tier + '">' +
        '<span>' + esc(TIER_LABELS[tier]) + '</span> <b data-overview-count="' + tier + '">0</b></span>';
    }, this).join('');
    panel.innerHTML = '<div class="kicker"><span>TUTOR BOT</span><span>PUBLIC MOVE NOTES</span></div>' +
      '<h2>ASK TUTOR: MOVE OVERVIEW</h2><div class="mt-overview-tally">' + (tally || '<span>No rated moves</span>') + '</div>' +
      (this.overview.total ? '<div class="mt-tally-track" aria-hidden="true"><span data-overview-fill></span></div><p class="mt-tally-progress" data-overview-progress>0 of ' + this.overview.total + ' notes</p>' : '') +
      '<div class="mt-overview-rows" aria-live="polite"></div>' +
      (this.overview.total ? '' : '<p class="muted">No public scored learner moves are available. Unscored actions are not included.</p>') +
      '<div class="actions mt-panel-actions"><button type="button" class="primary" data-mt-next' + (this.overview.total ? '' : ' disabled') + '>REVEAL NEXT</button>' +
      '<button type="button" class="ghost" data-mt-reveal-all' + (this.overview.total ? '' : ' disabled') + '>REVEAL ALL</button>' +
      '<button type="button" class="ghost" data-mt-close>CLOSE</button><button type="button" class="ghost small" data-mt-sound aria-pressed="' + (this.soundEnabled ? 'true' : 'false') + '">' + (this.soundEnabled ? 'SOUND ON' : 'SOUND OFF') + '</button></div>' +
      '<p class="muted mt-overview-method">Each note explains the situation and what to try next. Forced moves stay hidden while another scored decision is available.</p>';
    this.updateOverviewTally(false);
    var next = panel.querySelector('[data-mt-next]');
    if (next && next.focus && this.overview.total) next.focus();
  };
  Controller.prototype.updateOverviewTally = function (animate) {
    if (this.panelMode !== 'overview' || !this.root || !this.overview) return;
    var self = this;
    TIER_ORDER.forEach(function (tier) {
      var count = self.root.querySelector('[data-overview-count="' + tier + '"]');
      if (!count) return;
      count.textContent = String(self.overviewCounts[tier] || 0);
      if (animate) {
        var chip = self.root.querySelector('[data-overview-tier="' + tier + '"]');
        if (chip && chip.classList) {
          chip.classList.remove('is-ticking');
          void chip.offsetWidth;
          chip.classList.add('is-ticking');
        }
      }
    });
    var fill = this.root.querySelector('[data-overview-fill]');
    var progress = this.root.querySelector('[data-overview-progress]');
    var ratio = this.overview.total ? this.revealed / this.overview.total : 0;
    if (fill) {
      if (fill.style && fill.style.setProperty) fill.style.setProperty('--tally-progress', String(ratio * 100) + '%');
      fill.style.width = (ratio * 100) + '%';
    }
    if (progress) progress.textContent = this.revealed + ' of ' + this.overview.total + ' notes';
    var next = this.root.querySelector('[data-mt-next]');
    var all = this.root.querySelector('[data-mt-reveal-all]');
    if (next) {
      next.disabled = this.revealed >= this.overview.total;
      next.textContent = this.revealed >= this.overview.total ? 'ALL NOTES REVEALED' : 'REVEAL NEXT';
    }
    if (all) all.disabled = this.revealed >= this.overview.total;
  };
  Controller.prototype.revealNextRow = function (schedule) {
    if (this.panelMode !== 'overview' || !this.overview || !this.root) return;
    if (this.revealTimer != null && this.window) this.window.clearTimeout(this.revealTimer);
    this.revealTimer = null;
    if (this.revealed >= this.overview.moves.length) return;
    var row = this.overview.moves[this.revealed], list = this.root.querySelector('.mt-overview-rows');
    this.revealed += 1;
    this.overviewCounts[row.tier] = (this.overviewCounts[row.tier] || 0) + 1;
    if (list) {
      var el = this.document.createElement('article');
      el.className = 'mt-overview-row mt-row-' + row.tier;
      if (el.style && el.style.setProperty) el.style.setProperty('--row-index', String(this.revealed - 1));
      var logContext = overviewLogContext(row);
      el.innerHTML = '<div class="mt-row-copy"><b>' + esc(row.label) + '</b>' +
        '<span class="mt-row-tier">' + esc(row.tierLabel) + '</span>' +
        (logContext ? '<span class="mt-row-context">' + esc(logContext) + '</span>' : '') +
        '<p class="mt-row-why">' + esc(row.why || overviewWhy(row)) + '</p></div>';
      list.appendChild(el);
      void el.offsetWidth;
      el.classList.add('is-revealed');
    }
    this.updateOverviewTally(true);
    // Exactly one queued SFX request per revealed rated row; unscored rows
    // never reach this function.
    this.player.playQueued(RATING_SFX[row.tier]);
    if (this.revealed < this.overview.moves.length && schedule !== false) {
      if (this.prefersReducedMotion()) this.revealNextRow(true);
      else {
        var self = this;
        this.revealTimer = this.window.setTimeout(function () { self.revealNextRow(true); }, 680);
      }
    }
  };
  Controller.prototype.revealAll = function () {
    if (this.panelMode !== 'overview') return;
    if (this.revealTimer != null && this.window) this.window.clearTimeout(this.revealTimer);
    this.revealTimer = null;
    while (this.revealed < this.overview.moves.length) this.revealNextRow(false);
  };
  Controller.prototype.closePanel = function (silent) {
    this.cancelTypewriter();
    if (this.revealTimer != null && this.window) this.window.clearTimeout(this.revealTimer);
    this.revealTimer = null;
    this.player.stop();
    this.panelMode = null;
    this.recapCharIndex = 0; this.recapFullText = ''; this.recapParagraphs = [];
    if (this.root) {
      var backdrop = this.root.querySelector('.mt-panel-backdrop'), panel = this.root.querySelector('.mt-panel');
      if (backdrop) backdrop.hidden = true;
      if (panel) panel.innerHTML = '';
    }
    this.clearAnimation();
    if (!silent) this.onClose();
  };
  Controller.prototype.handleClick = function (event) {
    var button = event.target && event.target.closest ? event.target.closest('button') : null;
    if (!button || !this.root || !this.root.contains(button)) return;
    if (button.hasAttribute('data-mt-sound')) { this.setSound(!this.soundEnabled); return; }
    if (button.hasAttribute('data-mt-next')) {
      if (this.panelMode === 'recap') this.recapNext();
      else if (this.panelMode === 'overview') this.revealNextRow(false);
      else this.advanceSequence();
      return;
    }
    if (button.hasAttribute('data-mt-back')) { this.recapBack(); return; }
    if (button.hasAttribute('data-mt-reveal-all')) { this.revealAll(); return; }
    if (button.hasAttribute('data-mt-close') || button.hasAttribute('data-mt-skip')) {
      if (this.panelMode) this.closePanel(); else this.closeSequence(true);
    }
  };
  Controller.prototype.handleKey = function (event) {
    if (!this.root || !this.document) return;
    var target = event.target, inside = target && target.closest ? !!target.closest('#matchFirstTutorial') : false;
    if (!inside && !this.root.contains(this.document.activeElement)) return;
    if (event.key === 'Escape') {
      if (this.panelMode) { event.preventDefault(); this.closePanel(); }
      else if (this.currentSequence) { event.preventDefault(); this.closeSequence(true); }
      return;
    }
    if (this.panelMode === 'recap' && event.key === 'ArrowLeft') { event.preventDefault(); this.recapBack(); return; }
    if ((event.key === 'ArrowRight' || event.key === 'Enter') && !/input|textarea|select/i.test(target && target.tagName || '')) {
      if (this.panelMode === 'recap') { event.preventDefault(); this.recapNext(); }
      else if (this.panelMode === 'overview') { event.preventDefault(); this.revealNextRow(false); }
      else if (this.currentSequence) { event.preventDefault(); this.advanceSequence(); }
    }
  };

  return {
    INTRODUCTION: INTRODUCTION, MATCH_BEATS: MATCH_BEATS, RECAP: RECAP,
    TIER_ORDER: TIER_ORDER, TIER_LABELS: TIER_LABELS, RATING_SFX: RATING_SFX,
    SEEN_KEY: SEEN_KEY, SOUND_KEY: SOUND_KEY,
    audioPath: audioPath, snapshot: snapshot, buildOverview: buildOverview,
    overviewLogContext: overviewLogContext,
    ClipPlayer: ClipPlayer, create: function (options) { return new Controller(options); }, Controller: Controller
  };
});
