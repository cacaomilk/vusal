# Local move recognition (heuristic prototype)

## Scope

This is a **local, non-pass-and-play tutor/drill prototype**. It recognizes actions at the existing engine/review boundary, measures them in VUSAL games, and offers heuristic legal-move guidance inside the existing tutor panel. It is not a chess engine or an optimal-play solver. The separate `move_analysis.js` module provides engine-boundary ratings/rankings for local and online match views; see **MOVE-ANALYSIS.md**. The existing opt-in online tutor and its public-view privacy boundary remain separate.

The practice setup’s **AUTOMATIC BOT TURNS** preference is shared by Tutor Bot, drill bots, and ordinary practice bots. It is on by default; when off, each bot action waits for **PROMPT TUTOR BOT** or **PROMPT BOT**. Completed drills and answer assessments remain learner-controlled. This UI behavior does not change engine legal moves, game outcomes, or online rooms.

## Action categories

| Category | What is counted | Important distinction |
| --- | --- | --- |
| `random_roll` | A roll action without a chosen die value | The player chose to roll; the resulting die is random. |
| `manual_roll` | A roll with the manual-die setting or an explicit value | The raw value is a choice, not a random result. |
| `card_play` | A card actually played by a seat | Card type and observed outcome tags are separate from the play decision. |
| `hold_turn` | A valid end-turn action | Ending with a playable card is a decision to review, not an automatic mistake. |
| `prompt_choice` | A validated answer to a prompt | Public options may be reviewed; private options and choices are redacted. |
| `acknowledgment` | A validated reveal/banner/elimination continuation | Resolution is not a strategic move. |
| `other` | Other or unrecognized actions | Kept separate rather than forced into a strategy category. |

`move_recognition.js` exports `capture`, `classifyAction`, `legalMoves`, `strategyForMove`, and `summarize` for Node and browser use. `tutor_review.js` stores only sanitized review metadata, including recognition category/tags when available. `app.js` adds the live preview and post-game recognition summary to the existing tutor UI.

## Privacy and storage

- Recognition snapshots are transient and whitelisted. They do not contain deck, discard, undo history, private prompt options, or private prompt operations.
- Saved review events contain numeric action facts, public card IDs where appropriate, and recognition tags. They do not contain raw hands, decks, undo snapshots, or raw match logs.
- A private prompt is represented by a generic private-decision event. Its card ID, chosen option, available options, raw log citations, log number, and recognition tags are removed/redacted. Public prompt choices retain their safe options and operation.
- The post-game archive contains compact counts and heuristic strategy text, not the raw game state. Online rooms are not used by this module.

## Measurements and limits

- **Exact-finish and sequence “chosen” counts are raw-roll/target matches.** They do not prove that the move succeeded or won; card, status, snake, ladder, and table effects can change the result.
- **Snake/ladder landing counts are base-roll proxies**, before card and status modifiers.
- **`no_tracked_milestone` does not mean “no card effect.”** It only means the study did not find a tracked milestone associated with that action.
- Snakes, ladders, exact-finish misses, Nemo entries, card outcomes, and adverse table results are review situations, **not automatic player mistakes**.
- Strategy text is heuristic. It does not validate the existing `recommendMove` suggestions as optimal and does not claim that any alternative is guaranteed to win.
- The engine log and milestones can be trimmed in very long games; review data is useful but not a complete move history.

## Integrated simulation

The external harness `/home/user/vusal-move-recognition-study.js` runs the real engine, recognition classifier, review recorder, and post-game summarizer. It uses four rule configurations and bounded random/exact policies with separate seeded engine and policy random streams.

Latest integrated run (`/home/user/VUSAL-move-recognition-study.json`):

- **1,000 games; 1,000 completed; 0 capped; 0 stalled; 0 unclassified actions.**
- **74,440 steps; 31,200 ms; 1,000 integrated post-game summaries.**
- All-seat actions: `ROLL=25,976`, `PLAY_CARD=2,550`, `END_TURN=24,976`, `ANSWER=2,499`, `ACK=11,407`, `ACK_BANNER=7,032`, `ACK_ELIM=0`, `other=0`.
- Learner-seat categories: `random_roll=3,706`, `manual_roll=6,694`, `card_play=1,058`, `hold_turn=9,850`, `prompt_choice=993`, `acknowledgment=11,270`, `other=0`.
- Seat-0 roll proxies: `exact_finish=165` (`23` raw matches), `sequence=2,044` (`951` raw matches), `nemo_rolls=1,514` (`1,453` exact-recovery opportunities; `296` raw matches), `snake_landing=694`, `ladder_landing=398`.
- Seat-0 card plays: `1,058` total (`Good=1,030`, `Bad=16`, `Vertigo=12`); observed tags include `board_effect=126`, `defense_or_block=4`, `elimination_effect=1`, and `no_tracked_milestone=882`.
- Seat-0 decisions: `end_turn=9,850`, `end_with_playable=684`; answers `993` (`public=869`, `private=124`); acknowledgments `11,270`.
- Seat-0 board outcomes: `snakes=422`, `ladders=479`, `nemo_entries=131`, `nemo_exits=266`, `exact_misses=103`, `eliminations=251`, `wins=514`.
- All-game win paths: `last player standing=384`, `3 → 7 → 13=312`, `tile 100=92`, `no winner (VC20)=101`, `GC10 card win=107`, `VC34 + VC35 card win=4`.

These are bounded simulation observations, **not proof of optimal play**. An earlier independent 10,000-game policy study is preserved at `/home/user/VUSAL-move-study-10000.json`; it used a different harness and is not a validation run for this module.

## Checks

```sh
node /home/user/vusal-move-recognition-tests.js
node /home/user/vusal-move-recognition-ui-test.js
node /home/user/vusal-move-recognition-study.js 1000 integrated
node /home/user/vusal-move-analysis-tests.js
node /home/user/vusal-move-analysis-study.js 1000
python3 build_standalone.py
python3 build_cloud.py
```

Browser automation is not available in this environment. The checks cover Node assertions, browser-style UMD loading, app-function VM behavior, seeded simulations, syntax/diff checks, and generated-artifact inspection; they are not a substitute for a graphical browser audit.
