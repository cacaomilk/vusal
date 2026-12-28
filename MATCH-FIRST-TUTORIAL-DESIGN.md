# VUSAL — Match-first tutorial design

## Status and scope

This is the **implementation reference and dialogue manifest** for the match-first Tutor Bot experience. The main app, tutorial controller, standalone build, and supplied-audio packaging implement this direction; the engine and historical simulation artifacts are not changed. No new audio is synthesized.

This direction supersedes the earlier standalone, fixed-scenario tutorial prototype and its uploaded dialogue CSV. The previously uploaded `TUTORIAL-REDESIGN-DIALOGUE-MANIFEST.csv` remains an old snapshot; it is not the manifest for this design.

The 50-row `MATCH-FIRST-TUTORIAL-DIALOGUE-MANIFEST.csv` is the canonical dialogue source for this implementation. The historical 86-row `TUTOR-BOT-AUDIO-MANIFEST.csv` is retained separately and contains older onboarding wording; it must not overwrite the retained match-first lines.

## Retained user-authored introduction

The user asked to keep their own introduction—the parts with the Tadaoto-recorded lines—and to exclude the source CSV from its row 12 onward. The matching source is the uploaded `TUTOR-BOT-AUDIO-MANIFEST.csv` snapshot containing “Let's walk on over to the board.” Counting the header as CSV row 1:

- retain physical CSV rows 2–11: **10 dialogue rows**, ending with `tb_onboarding_response_tutorial_yes`;
- exclude physical CSV row 12 (`tb_onboarding_response_tutorial_no`) and every later row from this design's dialogue manifest.

The ten retained rows are copied into `MATCH-FIRST-TUTORIAL-DIALOGUE-MANIFEST.csv` with their retained line IDs, spoken text, and literal `tb_*.mp3` filenames. Their `speech_status` is `recorded-retained`; this records their provenance, not a new audio production. The experience-response rows remain alternative branches. The tutorial question is followed only by the retained recorded `yes` response in this design; the excluded `no` branch is not part of this tutorial design. The current onboarding controller uses these retained lines and the `tb_onboarding_tutorial_question` branch ID.

The introduction uses the existing setup Tutor Bot panel and is not an automatic in-match explanation. It ends at the retained `yes` response and leads into the normal match below. The historical 86-row Tutor Bot manifest, naming guide, and SFX CSV remain separate historical artifacts and are not modified by this revision.

## The experience

The tutorial is a **relatively normal VUSAL match**, not a sequence of isolated lessons or a separate scenario board.

1. After the retained introduction, start a normal local practice match with the usual board, dice, pawns, cards, hand, log, and match controls.
2. Play normally. The first time a relevant rule becomes relevant, Tutor Bot plays a short, situation-specific visual-novel explanation sequence.
3. The explanation uses the match’s existing elements: the die and turn panel, board tiles and pawns, card activity/banner, hand, log, and game-over display. There is no separate lesson screen and no forced drill. The opening camera zoom, pawn emphasis/glow, and environment dimming remain visible for the current dialogue beat, including after a board render replaces pawn/tile nodes; the next beat or sequence close removes them.
4. Automatic in-match explanation sequences are **one-time only within a Tutor session**. A sequence is selected from the current situation and is not emitted again in that match. Starting a new local Tutor session deliberately replays the guided experience by clearing the old non-private seen keys; resuming the same match retains them. Multiple main lines and `-#` subtext beats belong to that one sequence.
5. After the match, offer a short, player-initiated **Rules Recap**: a click-through series of animated rule cards/highlights using the existing match elements. This recap is a separate visual review, not a repeated automatic Tutor Bot interruption.

The match should not be paused for a lecture. Explanations wait until the current action, card resolution, prompt, or banner is safe to explain. Main lines use the visual-novel subtitle presentation, while animation directions use the match’s existing elements. The opening entry then returns to the ordinary UI; it does not create a separate lesson screen.

Audio paces the typewriter, and each completed line remains visible for 1.4 seconds before automatic advance. NEXT and SKIP remain available so the player can move at their own pace.

## Visual-novel dialogue format

The numbered dialogue entries are the authoring source for the in-match sequences. Each entry maps to one situation trigger; its main lines are separate beats in the order written.

- Main lines use `kind=spoken`, `speech_status=planned-fixed`, a unique `line_id`, and a literal `<line_id>.mp3` filename.
- A line beginning `-#` is bracketed on-screen subtext, not a new situation. It uses `kind=subtext`, `speech_status=planned-subtext`, retains the `-#` prefix in `text`, and has a blank `audio_filename` because it has no standalone audio.
- Parenthetical camera, board, UI, and effect directions are metadata in `match_element` and `animation`; they are not spoken dialogue.
- `sequence` uses `match:<entry>.<beat>` so multiple lines remain ordered. All beats in an entry share its `trigger` and `one_time_key`; emitting a key suppresses the whole sequence for the rest of that Tutor session. An explicitly new local session resets the history.
- Entry 10 was scrapped by the user. Its `-# (scrap 10)` authoring note is not dialogue and is not imported. There is no active row or one-time key for that entry.
- The current user-authored in-match script has no placeholders. Any future dynamic value must remain public and normalized; private hands, decks, options, choices, undo snapshots, and other players’ information remain excluded from speech, subtext, filenames, and placeholder values.

## First-time explanation triggers

| Situation trigger | Existing match element and animation | Dialogue ID prefix | One-time key |
| --- | --- | --- | --- |
| Match starts | Board/pawn/turn panel; border break, bottom subtitles, pawn zoom, ordinary-UI return, Roll d6 highlight | `mt_match_start` | `match_start_once` |
| First roll | Die tumbles; pawn glides; destination tile glows | `mt_roll_first` | `first_roll_once` |
| First ladder | Ladder tile glows; pawn climbs to the ladder top | `mt_ladder_first` | `first_ladder_once` |
| First snake | Snake path lights; pawn slides backward | `mt_snake_first` | `first_snake_once` |
| First even-tile draw | Highlight every positive even tile outside Point Nemo (excluding 0 and negative tiles); card activity/banner flips | `mt_card_draw_first` | `first_card_draw_once` |
| First Good card kept | Hand lifts/highlights; privacy icon appears | `mt_card_hold_first` | `first_good_card_hold_once` |
| First card played | Card leaves the hand; card activity, log, and existing public move-rating display highlight | `mt_card_play_first` | `first_card_play_once` |
| First turn in Point Nemo | Bottom row waves; pawn drags back two tiles | `mt_nemo_first` | `first_nemo_turn_once` |
| First exact-finish miss | Tile 100 dims; die pulses; pawn stays put | `mt_exact_miss_first` | `first_exact_miss_once` |
| First sequence win | Sequence dots complete; win pulse/confetti | `mt_sequence_win` | `first_sequence_win_once` |
| First match win | Existing win display pulses; log link highlights | `mt_win_first` | `first_match_win_once` |
| First match loss/no winner | Existing result display settles; log link highlights | `mt_loss_first` | `first_match_loss_once` |
| First log review after an event | Existing log rows highlight | `mt_log_first` | `first_log_review_once` |
| First table-call prompt | Prompt pulses; no private options are read | `mt_table_call_first` | `first_table_call_once` |
| First private reveal | Existing privacy veil appears; no card text is spoken | `mt_privacy_first` | `first_private_reveal_once` |

Entry 10 (the first 3 → 7 → 13 step) is scrapped and has no active in-match row. The sequence-win trigger and post-match recap remain.

### Tutor Bot line policy

- Choose the sequence from the **current event and match state**, not from a fixed lesson order.
- Store only non-private one-time keys, such as `first_ladder_once`, in the learner’s local tutorial preference. Do not store hands, decks, private prompt options, private choices, undo snapshots, or other players’ information. A new local Tutor session resets these keys; resuming that match does not.
- Suppress a key after its sequence has been emitted for the remainder of the current session. There is no automatic repetition of any main line or `-#` subtext in that sequence, but an explicitly new Tutor session can replay it.
- If several events happen together, emit at most one sequence and let the existing match continue. A later, distinct first-time event can receive its own sequence.
- Keep beats in `sequence` order; `-#` subtext appears under the preceding main line and is not a separate explanation.
- The post-match recap is player-initiated and may review rules visually again; it is not an automatic repeated Tutor Bot line.

## Post-match Rules Recap

The game-over screen offers **RULES RECAP**. It opens a short click-through sequence with Back, Next, and Skip controls. Each step highlights an existing match element and plays a brief animation; it does not open a static rules menu.

The recap dialogue uses the user’s six gist entries verbatim. Each recap row remains one click-through step; line breaks in `text` separate visual-novel beats within that step. The existing Back, Next, and Skip controls remain unchanged. As directed, the card-draw step also lights every positive even tile outside Point Nemo.

| Step | Rule focus | Existing element and animation | Dialogue ID |
| --- | --- | --- | --- |
| 1 | Roll and move | Die tumble and pawn glide on the existing board/turn panel | `mt_recap_roll` |
| 2 | Snakes and ladders | Existing snake path and ladder tile glow; no chaining | `mt_recap_board` |
| 3 | Cards and privacy | Every positive even tile outside Point Nemo lights up; card activity flips and hand highlights | `mt_recap_cards` |
| 4 | Point Nemo | Existing bottom row waves and pawn drags back | `mt_recap_nemo` |
| 5 | Winning paths | Tile 100, sequence dots, and existing result display pulse | `mt_recap_wins` |
| 6 | Reviewing the match | Existing log rows highlight; no blame assigned to random outcomes | `mt_recap_review` |

## End-screen Move Overview

The game-over screen also offers **ASK TUTOR: MOVE OVERVIEW**, separate from **RULES RECAP**. It is player-initiated and does not replay the automatic in-match explanations.

- Build the overview only from public, scored learner moves already available in the match analysis or log. Never include private hands, decks, private options or choices, undo snapshots, or other players’ information.
- Tally the scored moves by tier and present the individual moves best rating to worst using the existing rating data. Show the public move label, rating/reference or delta, and tier; use match order as a stable tie-breaker.
- Reveal the ranked rows with smooth, clear transitions and highlights. Play the corresponding rating SFX once as each row is revealed, with a sound toggle and reduced-motion support.
- Use the current six rating SFX: `tutor_sfx_rating_brilliant.mp3`, `tutor_sfx_rating_good.mp3`, `tutor_sfx_rating_forced.mp3`, `tutor_sfx_rating_inaccuracy.mp3`, `tutor_sfx_rating_mistake.mp3`, and `tutor_sfx_rating_blunder.mp3`.
- Forced retains its special meaning (`alternativeCount === 1`) and overrides the numeric SFX band; it describes lack of choice, not move quality.
- There is **no Unscored SFX** in the current design. Unscored actions are excluded from the rated tally and never produce a rating sound.
- Provide clear Close/Skip and sound controls, keyboard accessibility, and reduced-motion support. The overview uses the public move labels and ratings already supplied by move analysis; no additional dialogue rows are required.

The historical `TUTOR-BOT-SFX-NAMES.csv` and `TUTOR-BOT-AUDIO-NAMING.md` remain unchanged as historical artifacts; this section records the current design decision.

## Dialogue manifest conventions

`MATCH-FIRST-TUTORIAL-DIALOGUE-MANIFEST.csv` is the separate implementation manifest. It extends the earlier CSV columns with `trigger`, `one_time_key`, `match_element`, `animation`, and `recap_step`, and the tutorial controller uses those fields to wire lines to actual match events without guessing.

- `kind=spoken` identifies main spoken visual-novel lines and the retained introduction lines. Retained introduction rows use `trigger=onboarding_intro`; automatic in-match rows use their situation trigger and a one-time key.
- `kind=subtext` identifies `-#` bracketed on-screen asides. These rows have `speech_status=planned-subtext`, a blank `audio_filename`, and `filename_rule=not-applicable; display-only`.
- `kind=recap` identifies player-initiated post-match recap text. Each row is one click-through step; line breaks in `text` separate visual-novel beats within that step, and each step retains its literal audio filename.
- `speech_status=recorded-retained` identifies the ten user-authored introduction rows preserved from the uploaded source CSV. `planned-fixed` identifies new main in-match copy; `planned-subtext` identifies bracketed subtext; `planned-recap` identifies recap copy.
- `sequence` uses `match:<entry>.<beat>` for in-match beats. The first beat uses the table’s ID prefix as its `line_id`; later beats add `_02`, `_03`, and so on. Introduction and recap sequences retain their existing values.
- `one_time_key` is shared by every beat in an automatic in-match sequence and is blank for introduction and recap rows. Suppressing the key suppresses the complete sequence for the current session; a new local Tutor session resets the non-private history.
- Introduction rows use `match_element=#tutorDialogue` and `animation=existing-introduction`; they do not create a separate fixed-scenario tutorial.
- `match_element` names the existing UI element to animate; `animation` names the intended visual-novel presentation and effect. Parenthetical authoring directions are metadata, not spoken text.
- Retained introduction rows keep their literal `tb_` filenames exactly as listed in the source CSV. New fixed in-match main-line filenames use the `mt_` prefix and the unique beat ID. Subtext rows have no standalone filename. If future rows use templates, `__<placeholder>_token` markers are required.
- The current in-match script has no placeholders. Any future placeholder values must be public, normalized values. Private card options, hands, decks, prompt choices, undo snapshots, and other players’ information are never included in speech, subtext, filenames, or placeholder values.

## Validation and playtest criteria

Implementation validation criteria:

- The ten retained introduction rows match `tutor_dialogue.js` onboarding line IDs, response text, and literal audio filenames exactly; the excluded tutorial-no response and every later historical source row are absent from this manifest. The older 86-row CSV is not used to replace the retained wording.
- Each numbered user entry maps to its intended situation. Entry 10 and its `-# (scrap 10)` production note are absent from the active in-match dialogue.
- Main-line and `-#` text matches the supplied dialogue exactly. Main lines have unique IDs and literal filenames; subtext retains its prefix and has no standalone audio filename.
- Beats in each sequence share a trigger and one-time key, remain in `sequence` order, and are suppressed together in subsequent emissions in the same session. A new local Tutor session resets the history; resume retains it.
- The retained introduction remains setup-only and is not replayed automatically during a match.
- A normal match can continue without a separate tutorial screen or forced drill.
- Animations use existing board, dice, card, hand, log, and result elements; parenthetical directions remain metadata rather than speech. Opening visual feedback must remain perceptible for the whole beat, not merely appear as a transient class or computed style; actual Windows Edge verification in the existing browser profile is a separate manual acceptance check.
- Both card-draw lines—the first in-match explanation and recap step 3—light every positive even tile outside Point Nemo. Odd tiles, tile `0`, and negative Point Nemo tiles remain unhighlighted.
- Private options, hands, decks, choices, undo snapshots, and other players’ information never appear in spoken text, subtext, filenames, or placeholder values.
- The six recap rows match the supplied gist exactly, retain their step numbers and animations, and remain player-initiated, short, click-through, keyboard accessible, and reduced-motion friendly.
- Move Overview is a separate player-initiated end-screen option and does not replace or replay Rules Recap or automatic in-match explanations.
- Only public scored learner moves appear in the rated tally; rows are ranked best to worst, and tier labels and SFX match the existing rating data, including the Forced override.
- Unscored actions are excluded from the rated tally and have no SFX. Ranked rows remain smooth, clear, keyboard accessible, and reduced-motion friendly.
- Novice playtests can complete a match and explain the rules afterward; experts can skip explanations and use the recap only if they want it.

## Audio and validation notes

The supplied WAV clips are packaged under `assets/audio/`; the standalone builder embeds the available clips and maps the manifest’s literal `.mp3` names to those WAV files. Seven referenced clips are not supplied: `mt_ladder_first_intro.mp3` and all six `mt_recap_*.mp3` files. Those lines intentionally remain text-only. The six rating SFX clips are supplied and are used once per revealed scored overview row; there is no Unscored SFX.

Automated checks cover manifest structure, onboarding branches, public-event snapshots, queue/privacy guards, Move Overview ordering, and audio-path fallback. A full browser playtest remains a separate manual check; this document does not claim that browser testing has already occurred.
