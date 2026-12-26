# Move ratings, comparisons, and observable-play rankings

## Scope

`move_analysis.js` adds a transparent, engine-boundary analysis layer to VUSAL. It compares legal actions with a small heuristic reference policy and turns the resulting observations into relative ratings, move comparisons, and behavioral-review hypotheses. It is **not** an optimal-play solver, a win-probability calculator, or a psychological diagnosis.

The analysis is available in local games and in online room payloads. The existing local move-recognition module remains a separate heuristic baseline; the two modules are not interchangeable.

## What is rated

| Category | Treatment |
| --- | --- |
| `manual_roll` | A chosen die value can be compared with the other legal die values. |
| `card_play` | A playable card action can be compared with the other legal actions at the same engine boundary. |
| `hold_turn` | Ending a turn can be compared with playing a legal card. Holding a playable card is a review situation, not an automatic mistake. |
| `prompt_choice` | Public options can be compared. Private card prompts produce only a generic, unscored private-decision event. |
| `random_roll` | The roll action is recorded, but the random result is not scored as a player mistake. |
| `acknowledgment` | Reveal, banner, and elimination continuations are resolutions, not strategic moves. |
| administrative/other | Table actions and unrecognized actions are retained only when they can be sanitized safely. |

For rated alternatives, the module clones the transient engine state and applies each candidate independently. A deterministic local random stream isolates card draws and shuffles during simulation, so evaluating alternatives cannot consume or change the real match’s random stream. The reference policy prefers immediate wins and the existing tactical priorities (Point Nemo recovery, exact finish, sequence progress, ladders, and useful card plays), then uses the position score to break ties. It is not the maximum-scoring or optimal move; a different choice can therefore be above or below that reference. Scores are relative 0–100 heuristics based on engine-state features and immediate outcomes; they are not probabilities of winning. Public payloads expose only the sanitized summaries described below.

## Named move tiers

Each scored event and preview move also receives a named `tier`, `tierLabel`, and `tierReason`. The tiers are derived from the same rating delta as the numeric comparison:

| Tier | Heuristic rule |
| --- | --- |
| `brilliant` / **Brilliant move** | Chosen move is at least **+15** points above the reference. |
| `good` / **Good move** | Chosen move matches the reference or improves on it by less than 15 points. |
| `forced` / **Forced move** | Only one legal strategic alternative was available; this overrides the quality band. |
| `inaccuracy` / **Inaccuracy** | Chosen move is **1–4** points below the reference. |
| `mistake` / **Mistake** | Chosen move is **5–14** points below the reference. |
| `blunder` / **Blunder** | Chosen move is **15 or more** points below the reference. |
| `unscored` / **Unscored** | No reliable scored comparison is available, including random rolls, private choices, and resolutions. |

These are transparent review labels, not objective chess annotations or proof of intent. In particular, a small heuristic difference is labeled an inaccuracy rather than being presented as a certain mistake. Events retain `alternativeCount` so a forced tier survives sanitization and persistence. Summaries include overall `tiers` and per-player `tierCounts`; live previews include `referenceTier` and a tier on every move. Sanitization fails closed when a rating or reference is missing (null is never treated as zero), and the tier is calculated from the same normalized integer delta shown to the tutor.

## Rankings and behavioral text

Rankings use average ratings across scored decisions, with reference-match and scored-decision counts as tie-breakers. Players without scored decisions are shown as unranked rather than being ranked from random rolls or resolutions alone. Tier counts are shown alongside the rankings so a tutor can review repeated mistakes, blunders, or brilliant moves without inferring private knowledge.

The strategy text describes patterns such as exact-finish planning, Point Nemo recovery, card timing, cautious holding, or active card play. These are explicitly **hypotheses about observable play**, not claims about private intent, personality, or hidden knowledge. A low comparison score is a reason to review a decision, not proof that the player made a certain mistake.

## Where it appears

- The local tutor panel shows a legal-move reference preview with named tier badges.
- Local and online match-conclusion screens show ratings, named tiers, tier counts, rankings, and recent move comparisons.
- Completed local tutor reviews include the analysis summary in the browser archive.
- An opted-in online tutor review includes the requesting seat’s sanitized analysis payload and tier summary.

The online room-creation checkbox **“Tutor watches all players by default”** sets `tutorAllPlayers`. It is a room-wide default for tutor observation, not a requirement to expose hidden information. Each joined seat can still opt in or out through the existing tutor control. Match analysis payloads are separate from tutor opt-in, so a seat can receive public analysis without enabling coaching. Opting out removes that seat’s tutor session and saved review; it does not delete the match’s public result.

## Privacy and persistence

- Captures are whitelisted and seat-aware. Only the requesting seat’s hand is included; other hands, the deck, discard, undo history, raw logs, and private prompt options are not included.
- The full engine clone used for simulation is held only in a module-private `WeakMap` side channel. It is not enumerable or JSON-serializable on the captured object and is never persisted in an analysis session.
- Captured log entries contain log numbers and null card IDs. Private prompt events have no chosen option, available options, card ID, prompt operation, tags, or raw citations.
- Legacy `ANSWER` events without an explicit privacy flag fail closed as private/unscored.
- Persisted analysis sessions and API payloads contain sanitized events only. Online move lists are filtered to the requesting seat; rankings and behavioral text contain no hand, deck, or private-prompt payload.
- Local analysis uses `vusal.matchAnalysis.session.v1`. The full local game save remains subject to the existing local pass-and-play storage behavior; analysis does not add deck, hand, or undo snapshots to its own session.

## Online API

Room creation accepts `tutorAllPlayers: true` or `false`. The existing `POST /api/rooms/:code/tutor` endpoint accepts `enabled: true` or `false` for the authenticated seat. `publicRoom` returns a separate `analysis` object with `enabled`, a seat-filtered `summary`, and a legal-move `preview`; it never returns the analysis engine snapshot.

## Validation

The external regression harness `/home/user/vusal-move-analysis-tests.js` covers random versus manual rolls, every named-tier threshold, forced and unscored semantics, exact-finish and card decisions, private/public prompts, tier counts, rankings, undo checkpoints, capture redaction, and browser-style UMD loading. `/home/user/vusal-api-analysis-tests.js` covers room-wide tutor defaults, per-seat opt-in/out, rejoin cleanup, and public payload privacy.

The seeded study `/home/user/vusal-move-analysis-study.js` runs the real engine and analysis module across four rule configurations. Latest result (`/home/user/VUSAL-move-analysis-study.json`):

- **1,000 games; 1,000 completed; 0 capped; 0 stalled; 0 unclassified actions.**
- **75,696 steps/actions; 82,232 ms; 49,624 scored and 26,072 unscored events.**
- Categories: `random_roll=6,984`, `acknowledgment=18,714`, `hold_turn=25,358`, `manual_roll=19,374`, `prompt_choice=2,611`, `card_play=2,655`.
- Tiers: `brilliant=40`, `good=10,217`, `forced=24,659`, `inaccuracy=7,294`, `mistake=5,914`, `blunder=1,500`, `unscored=26,072`.
- **1,000 summaries and 2,713 player ranking entries.**

These are bounded heuristic simulations, not proof of optimal play or a graphical-browser audit.

```sh
node /home/user/vusal-move-analysis-tests.js
node /home/user/vusal-move-analysis-ui-test.js
node /home/user/vusal-api-analysis-tests.js
node /home/user/vusal-move-analysis-study.js 1000
python3 build_standalone.py
python3 build_cloud.py
```

The API harness expects a validation server on port `3197` (`PORT=3197 node server.js`); set `VUSAL_TEST_PORT` to use another port. Stop the validation server and restore any saved-room fixture after integration testing.
