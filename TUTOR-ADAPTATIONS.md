# VUSAL tutor adaptations — draft for review

**Status:** Local, non-pass-and-play tutor practice includes structured review capture, compact browser-only archiving, cited game-over review, comparable-game habit spotting, guided drills, and move-specific coaching. Explicitly opted-in online observation and per-seat redacted reviews are also implemented, with mid-game consent baselines and opt-out cleanup. Robustness fixes retain signals for aggregation across the UI display cap and clear stale review data after valid undos without matching checkpoints. Themed personas and unrelated later adaptations remain excluded.

## Scope

This draft covers the non-persona tutor work, with **post-game review, habit spotting, guided drills, and opt-in online coaching**. Themed personas are explicitly excluded. Local tutor analysis is restricted to **non-pass-and-play tutor practice**; pass-and-play games are excluded. Online coaching is separate and requires an explicit per-seat opt-in.

The adaptation should use VUSAL's actual rules and decisions. VUSAL is a snakes-and-ladders game with cards, not chess: it has no openings, pawn structures, endgames, rating system, timers, tournament system, or human-coach marketplace. Those concepts need VUSAL equivalents rather than literal ports.

## What the current code can provide

- The raw engine state contains the match `log`, structured `milestones`, per-player tile `history`, rolls, sequence progress, hands, statuses, turns, and the final result (`engine.js`).
- Useful milestone types include `roll`, `snake`, `ladder`, `seq`, `exact_miss`, `nemo_in`, `nemo_out`, `elim`, `win`, and `no_win`, plus several card-related events.
- The public `view()` removes `milestones`, undo `history`, deck/discard data, flags, and other internal state (`engine.js:2234-2335`). The UI therefore cannot rely on the public view for a complete review.
- `players[].history` is capped at 60 tile positions, the match log at 600 entries, and milestones are trimmed for very long games. They are useful for summaries and citations, but not a reliable complete action history.
- The engine's `state.history` is an **undo snapshot stack**, not a cross-game archive. Local saving removes it (`app.js:387-397`).
- The current tutor panel and six lessons are in `app.js` and `tutor_coach.js`; the game-over modal is in `app.js`. The shared coach also supplies six manual-dice drills and legal move suggestions.
- Online rooms use `engine.view(state, seat)` for the browser state. `server.js` keeps tutor sessions separate from that public payload and returns only a whitelisted per-seat review summary. The live panel can narrate conservative public roll/movement/board events while skipping card, hand, secret, and private-choice log entries.

## First milestone: local non-pass-and-play tutor review

### 1. Capture reliable review data

Use a small, structured review-event stream for local games, separate from undo history and excluded from public online views. Record events at the engine action boundary so the state before and after an action is known:

- `ROLL`: player, turn, raw die, modified die, starting tile, and related log number.
- `PLAY_CARD`: player, card ID, turn, and related log number.
- `END_TURN`: player, turn, and the eligible playable cards still in hand, if that decision metric is approved.
- `ANSWER`: player, prompt, chosen option, available options, and related log number.
- Game-over summary: result, winner, reason, round/turn count, final tiles, and sequence progress.

Existing milestones and log entries can supply board-event summaries and citations. Structured events are needed for dependable card-decision and prompt metrics; parsing log prose would be fragile.

At game over, archive a **compact summary**, not the full raw game, in a separate local storage key for the review archive. Archive once when the game ends, before starting another game overwrites the current local state. Do not archive the deck, undo stack, or hidden hands. Hand-derived card-choice prompt labels are redacted to a generic choice; safe table, player, tile, and type choices retain their options and citations.

### 2. Show a game-over review

Add a **TUTOR REVIEW** action to the game-over modal in tutor mode. The first version should be available only for **local, non-pass-and-play tutor practice**; pass-and-play games are excluded, and online review needs a separate privacy and authorization design.

The review should contain:

- Result and exact winning/losing path: tile 100, 3 → 7 → 13, card win, elimination, no winner, or closed room.
- Rounds/turns, final tiles, sequence progress, and counts of rolls, snakes, ladders, Point Nemo entries/exits, and exact-finish misses.
- A short list of review signals, each linked to the relevant log entry using the existing citation UI.
- A suggested next lesson or practice focus.

### 3. Adapt habit spotting to VUSAL

Use neutral **review signals**, not automatic accusations of blunders. Dice, draws, card effects, and table-called decisions are not always under the player's control.

| VUSAL signal | Review adaptation | Example wording |
| --- | --- | --- |
| Repeated `exact_miss` events | Exact-finish awareness | “You missed the exact tile-100 roll in 2 of the last 5 comparable games. Review the exact-finish rule and GC33.” |
| Repeated snake/ladder events | Board-risk review | “You hit the snake at 17 twice. Review snake defenses such as GC8 and GC21.” This is not labelled a dice mistake. |
| Repeated Point Nemo entries | Recovery review | “Point Nemo recovery took several turns. Review the two-tile drag and the exact roll needed to escape onto tile 1.” |
| Sequence milestones | Sequence planning | “You reached 2/3 on the 3 → 7 → 13 sequence twice; review the final 13.” |
| End turn with an eligible card | Optional card-decision review | “You ended 2 turns with a playable card in hand. Review whether playing or holding was the better choice.” |
| Prompt answer and available options | Decision review | Show the chosen and available options with log citations; do not claim the alternative would certainly have won. |
| Positive saves and successful plays | Strengths to reinforce | Include events such as GC13 saves, successful snake defenses, or a well-timed card play. |

For the first version, show single-game observations separately from cross-game habits. Only call something a repeated habit after **two occurrences in the last five comparable completed tutor games**. “Comparable” should mean the same relevant rule configuration, especially exact-finish and sequence settings.

VUSAL has no timer, so chess-style time-management analysis is not included. Decision-latency tracking would be a separate feature, not something to invent from the existing data.

### 4. Connect review to the existing tutor

Reuse the existing tutor panel, dialogue inventory, lesson navigation, and log citations. Review flags can select a relevant existing lesson or a future practice drill. Do not add a second coaching interface for the first prototype.

Example review language (illustrative only):

> **GAME REVIEW**<br>
> You won via 3 → 7 → 13 in round 8.<br>
> **Review:** exact-finish misses appeared in 2 of your last 5 comparable tutor games.<br>
> **Strength:** GC13 saved you from elimination once.<br>
> **Next lesson:** exact finish and Point Nemo recovery.<br>
> Open the cited log entries to inspect the decisions.

## Later adaptations, after the first milestone is approved

| Chess-com coach idea | Suitable VUSAL adaptation | Current status / dependency |
| --- | --- | --- |
| Rating-based curriculum | A local practice profile or manually selected focus area, not a fake chess rating | Needs review-history aggregation and a simple focus model |
| Openings / middlegame / endgames | Early-board movement, tile and card management, sequence wins, and Point Nemo recovery | Can use existing rules and review signals |
| Threat arrows | Optional preview of base-roll landing outcomes in tutor mode, clearly labelled as before card modifiers | Needs a rules-aware preview helper; online use needs privacy review |
| Training games | Short scenario drills using manual dice and tutor guidance | Implemented as six local coach drills; online matches do not start local drills |
| Tournament prep | A pre-game checklist based on past review flags | VUSAL has no tournament system |
| Adjustable Play Coach strength | Optional tutor-bot policy levels later | Coach policy/strength remains unchanged; bot turn scheduling is a separate user-controlled preference |
| Themed personas | Not included | Explicitly excluded by the user |

## Privacy and online scope

Local, non-pass-and-play tutor practice does not affect pass-and-play games. Online observation is a separate phase restricted to **explicit per-seat user opt-in**; that opt-in is the consent boundary. A mid-game opt-in does not retroactively include earlier milestones in the review. Opting out deletes the server session and removes the browser’s saved review for that seat. Online rooms still contain private hands and server-side state; the browser receives the seat-filtered engine view, and the tutor API returns only a whitelisted per-seat review summary. Private hands, decks, unresolved private prompts, and other players’ private choices are not exposed. Individual online review is kept separate from cross-player archive or habit aggregation.

## Prototype acceptance checks

1. A completed local tutor game produces a review summary that agrees with the raw state and log.
2. Two repeated exact-finish misses in comparable games produce one aggregated habit signal with the correct count.
3. Random dice/card events are described as review situations, never as certain player mistakes.
4. Every review citation opens the corresponding existing log entry.
5. Starting or resuming a game does not duplicate the completed-game archive entry.
6. Private hands, deck contents, undo snapshots, and online room data are not exposed by the local review archive.
7. Pass-and-play games do not produce tutor analysis or review archive entries.
8. Existing Bots 1–3, pass-and-play, VC29, GC9, leave/resume, and tutor review behavior remain unchanged; the explicit automatic-turn preference is separate.
9. Review signals beyond the UI display cap remain available for habit aggregation.
10. A valid undo without a matching review checkpoint does not leave stale review events.

## Review requested

Point Nemo uses a two-tile turn-start dragback. The local tutor-review milestone, guided drills, move-specific coaching, and explicit opt-in online observation are implemented. Themed personas and unrelated later adaptations remain separate and are not included. Browser automation remains a useful final UI check; source, Node, HTTP, generated-artifact, and seeded simulation checks cover the implemented paths.

## Local move-recognition prototype

The current working branch adds a local-only heuristic recognition layer in `move_recognition.js`, integrated into the existing tutor panel and local review rather than a second coaching interface. It categorizes actions, measures roll/card/board observations, and provides legal-move strategy hints without changing engine rules or exposing private prompt choices. Online coaching remains governed by the separate explicit opt-in boundary above. See `MOVE-RECOGNITION.md` for the measurement definitions, privacy rules, simulation results, and limitations. The shared **AUTOMATIC BOT TURNS** setup preference controls local Tutor/drill and ordinary practice bot scheduling; turning it off retains one-action manual prompts, while completed drills and answer assessments stay learner-controlled.

## Engine-boundary ratings and room-wide tutor default

`move_analysis.js` adds transparent legal-alternative comparisons, relative heuristic ratings, named move tiers (**brilliant, good, forced, inaccuracy, mistake, blunder, unscored**), tier counts, observable-play rankings, and behavioral-review hypotheses to local and online match conclusions and tutor reviews. It is not an optimal-play engine or a psychological diagnosis; random rolls, private choices, and resolutions are unscored. The online creation checkbox **Tutor watches all players by default** sets a room-wide tutor-observation default while preserving each seat’s explicit opt-in/out and private-data boundary. See `MOVE-ANALYSIS.md` for the method, API, storage rules, and the 1,000-game validation run.
