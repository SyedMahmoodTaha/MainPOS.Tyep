# Known issues and incomplete work

Generated: 2026-12-21T18:55:05.690Z

**Failing test count:** 0
**Overall status:** FAILED

## Area summary

| Area | Ran | Passed | Failed | Skipped | Status / reason |
|---|---:|---:|---:|---:|---|
| A. Bill math and data | 7 | 7 | 0 | 0 | PASS |
| B. Bill layout rendering | 3 | 3 | 0 | 0 | PASS |
| C. Print pipeline with fake printers | 25 | 25 | 0 | 0 | PASS |
| D. Button-flow state machine | 7 | 7 | 0 | 0 | PASS |
| E. Settings migration | 24 | 24 | 0 | 0 | PASS |
| F. Host/client sync | 90 | 90 | 0 | 0 | PASS |
| G. Auto-update | 1 | 1 | 0 | 0 | PASS |
| H. Security and input validation | 1 | 1 | 0 | 0 | PASS |
| I. Data safety | 1 | 1 | 0 | 0 | PASS |
| J. Soak and performance | 1 | 1 | 0 | 0 | PASS |
| K. Installed-app startup smoke | 0 | 0 | 0 | 1 | NOT RUN — tests/e2e/packaged-smoke.spec.js (no result file; NOT RUN) |
| L. Real-hardware checklist | 0 | 0 | 0 | 0 | OWNER ACTION REQUIRED |
| M. Table fill-and-clear cycles | 1 | 1 | 0 | 0 | PASS |
| N. Black-box robot cashier | 1 | 1 | 0 | 1 | PARTIAL — tests/e2e/installed-cashier.spec.js (no result file; NOT RUN) |
| O. Test-design techniques | 1 | 1 | 0 | 0 | PASS |
| P. Negative, fuzz and destructive | 1 | 1 | 0 | 0 | PASS |
| Q. Fault injection and recovery | 1 | 1 | 0 | 0 | PASS |
| R. Compatibility and conversion | 1 | 1 | 0 | 0 | PASS |
| S. Localization, accessibility and usability | 1 | 1 | 0 | 0 | PASS |
| T. Date and time | 1 | 1 | 0 | 0 | PASS |
| U. Baseline, regression and benchmark | 1 | 1 | 0 | 0 | PASS |
| V. Mutation, coverage and static analysis | 3 | 3 | 0 | 0 | PASS |
| W. Concurrency, load and volume | 1 | 1 | 0 | 0 | PASS |
| X. Pilot and acceptance testing | 0 | 0 | 0 | 0 | OWNER ACTION REQUIRED |
| Y. Test management and documentation | 2 | 2 | 0 | 0 | PASS |

## Failed tests and user-visible impact

| Test name | Area | Error | File | What this means for a cashier |
|---|---|---|---|---|
| None recorded | — | No failing test result was recorded. | — | No test-reported cashier problem. |

## Known user-visible problems

- At 100% Windows display scaling, printed bills can be oversized; print size can also vary between computers with different scaling.
- The current KOT print layout does not match the preview. Both printing issues remain for a follow-up fix and are not included in 2.4.2.

## Not done yet

- Structured `{ ok: false, error, code }` results and consistent logging are not implemented in every IPC handler or host/client endpoint; established data APIs remain unchanged.
- Retry/cancel safety has not been audited and added to every money-critical save, bill/KOT numbering, totals, settling, printing, sync, backup and restore path.
- Bill-image ink self-check has not been verified across supported printer hardware.
- Physical printer checks and owner pilot/UAT sign-off require the owner and are not simulated by automation.
- Direct raw printing, row limits, logo rendering, thin-client behavior and number authority have not been comprehensively revalidated for this release; retain existing settings and manually verify before relying on them.
