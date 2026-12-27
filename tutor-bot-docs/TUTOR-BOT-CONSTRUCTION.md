# Tutor Bot construction status

## Current increment — 2026-12-27

The first construction increment is a deterministic lesson and assessment lab integrated into the existing TUTOR sidebar. It extends, rather than replaces, the original six lessons, six play drills, review capture, move recognition/analysis, guided practice, and privacy-whitelisted online coaching.

- `tutor_lessons.js` is a dependency-free UMD module with six expanded lessons, six legacy play drills, eleven new answer drills, public payloads, answer checking, board/Nemo calculations, evidence labels, sources, and restricted-card policy.
- `tutor_coach.js` loads the optional lesson module and retains its legacy fallbacks. Interactive guidance does not inspect opponent hands, private deck order, undo history, or private prompt choices.
- `app.js` provides the drill list, answer/feedback/reset controls, and roll gating for incomplete interactive assessments.
- `index.html`, `build_standalone.py`, and `build_cloud.py` load the module before the coach in normal, standalone, and cloud outputs.
- `test/tutor_lessons.test.js` is runnable with `npm test` and no package dependencies.

The new drills cover board-face arithmetic, exact-finish and snake faces, Point Nemo recovery, the 3 → 7 → 13 sequence, public information, process review, respectful table conduct, play/hold counterfactuals, and defensive card costs. They do not infer psychological traits or present table-call strategy as established human behavioural research.

## Verification performed

- `npm test`: **8/8 passing**. This includes the base-rule engine differential over **5,136 scenarios**, with zero mismatches.
- Node syntax checks passed for `app.js`, `tutor_coach.js`, and `tutor_lessons.js`; both builder scripts compile; `cloud/server.js` parses.
- A temporary JSDOM harness loaded the actual browser scripts. It exercised all **11 assessment drills** through start, answer submission, feedback, and reset with no script errors. A separate focused check passed wrong-answer feedback, correct-answer feedback, roll unlock, and relock after reset.
- `python3 build_standalone.py` and `python3 build_cloud.py` succeeded. `VUSAL-standalone.html` and `VUSAL-cloud.zip` were regenerated. The standalone HTML’s inline scripts parse.
- The normal server responded to `/health` with `OK`; its served `tutor_lessons.js` was byte-identical to the source.

This is Node/jsdom integration coverage, **not a real-browser visual, responsive, accessibility, audio, or end-to-end play test**. No claim is made for P0–P4 acceptance or for P5–P7 construction.

## Evidence and scope limits

The base-rule differential establishes mapper parity only for its tested scenarios and both `sequenceWin` settings. It is not semantic approval of every card interaction, simulation policy, or historical rating. Synthetic simulations and heuristic ratings are not optimal play, ground truth, or learner accuracy.

The master full record remains absent. Historical provenance and event-exact replay remain unclaimed. The compact strategy file is synthetic and has documented caveats, including the sim 997 log-count anomaly. No real player behaviour is inferred from it.

Exact phase/area scope for later parts, parts-only versus master ingestion, and owner/product decisions remain unresolved. Restricted U/A/D cards remain fail-closed where the real-world outcome, official interpretation, or engine/rules-text interaction is pending.
