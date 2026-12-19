# Tyep POS Test Report

## Area Results

| Area | Tests | Passed | Failed | Skipped | Generated examples / transactions | Status |
|---|---:|---:|---:|---:|---:|---|
| A. Bill math and data | 6 | 6 | 0 | 0 | 3000 | DONE |
| B. Bill layout rendering | 1 | 1 | 0 | 0 | 1000 | DONE |
| C. Print pipeline with fake printers | 20 | 20 | 0 | 0 | 3000 | NOT RUN |
| D. Button-flow state machine | 11 | 11 | 0 | 0 | 2000 | DONE |
| E. Settings migration | 22 | 22 | 0 | 0 | 1000 | DONE |
| F. Host/client sync | 65 | 65 | 0 | 0 | 500 | NOT RUN |
| G. Auto-update | 1 | 1 | 0 | 0 | 400 | NOT RUN |
| H. Security and input validation | 1 | 1 | 0 | 0 | 3000 | NOT RUN |
| I. Data safety | 1 | 1 | 0 | 0 | 5000 | NOT RUN |
| J. Soak and performance | 1 | 1 | 0 | 0 | 0 | NOT RUN |
| K. Packaged-app smoke | 1 | 1 | 0 | 0 | 0 | DONE |
| L. Real-hardware checklist | 0 | 0 | 0 | 0 | 0 | OWNER ACTION REQUIRED |
| M. Table fill-and-clear cycles | 1 | 1 | 0 | 0 | 360 | NOT RUN |
| N. Black-box robot cashier | 1 | 1 | 0 | 0 | 2000 | DONE |
| O. Test-design techniques | 1 | 1 | 0 | 0 | 2000 | NOT RUN |
| P. Negative, fuzz and destructive | 1 | 1 | 0 | 0 | 5000 | NOT RUN |
| Q. Fault injection and recovery | 1 | 1 | 0 | 0 | 1000 | NOT RUN |
| R. Compatibility and conversion | 1 | 1 | 0 | 0 | 0 | NOT RUN |
| S. Localization, accessibility and usability | 1 | 1 | 0 | 0 | 1000 | NOT RUN |
| T. Date and time | 1 | 1 | 0 | 0 | 0 | NOT RUN |
| U. Baseline, regression and benchmark | 1 | 1 | 0 | 0 | 2000 | NOT RUN |
| V. Mutation, coverage and static analysis | 3 | 2 | 0 | 1 | 0 | NOT RUN |
| W. Concurrency, load and volume | 1 | 1 | 0 | 0 | 16334 | NOT RUN |
| X. Pilot and acceptance testing | 0 | 0 | 0 | 0 | 0 | OWNER ACTION REQUIRED |
| Y. Test management and documentation | 2 | 2 | 0 | 0 | 0 | NOT RUN |

**Overall:** INCOMPLETE.

**Totals:** 145 tests, 144 passed, 0 failed, 1 skipped; 48594 recorded generated examples/transactions.

**Areas not complete:** C Print pipeline with fake printers, F Host/client sync, G Auto-update, H Security and input validation, I Data safety, J Soak and performance, M Table fill-and-clear cycles, O Test-design techniques, P Negative, fuzz and destructive, Q Fault injection and recovery, R Compatibility and conversion, S Localization, accessibility and usability, T Date and time, U Baseline, regression and benchmark, V Mutation, coverage and static analysis, W Concurrency, load and volume, Y Test management and documentation.



## Critical-File Coverage

| Critical file | Source | Lines | Branches | Functions |
|---|---|---:|---:|---:|
| Bill math | `src/utils/billMath.js` | 100.00% (15/15) | 100.00% (15/15) | 100.00% (4/4) |
| Print builder | `electron/print-core.cjs` | 100.00% (97/97) | 97.65% (83/85) | 100.00% (11/11) |
| Button flow | `src/utils/buttonFlow.js` | 100.00% (7/7) | 100.00% (19/19) | 100.00% (1/1) |
| Settings migration | `src/utils/billTemplates.js` | 100.00% (81/81) | 95.54% (193/202) | 100.00% (16/16) |
| Host/client sync | `src/utils/networkSync.js` | 98.56% (205/208) | 98.70% (152/154) | 100.00% (21/21) |

**Area V coverage gate:** PASS (each listed file must have at least 90% branch coverage).
**Area V mutation gate:** NOT RUN (no complete score; required >= 80%).
**Per-target mutation results:** partial run only (printCore); this is not a full mutation gate.
**Survivor explanation gate:** PASS.
**Area V static-analysis gate:** PASS (oxlint must run successfully).

| Mutation target | Mutated source scope | Score | Killed | Survived | Timed out | Runtime errors | Uncovered |
|---|---|---:|---:|---:|---:|---:|---:|
| Partial run: printCore | — | NOT RUN | 0 | 0 | 0 | 0 | 0 |

## Mutation Survivors

- Partial mutation results are not used as a release result. Targets recorded in the latest partial run: printCore.

## Mutation Timeouts

- No timed-out mutants.

## Owner Sign-off

- **L — OWNER ACTION REQUIRED:** complete the real HL300 hardware checklist and record the owner, date, and evidence in `OWNER-SIGNOFF.json`.
- **X — OWNER ACTION REQUIRED:** complete the pilot/UAT acceptance sheet and record the owner, date, and evidence in `OWNER-SIGNOFF.json`.
- **Release state:** NOT RELEASED until the owner completes L and X and reports the real HL300 result.

## Evidence Notes

- Vitest row counts are individual test cases read from emitted Vitest JSON files; generated property iterations are counted separately from test cases.
- Windows test run 10 quick and coverage jobs passed: 141 tests passed in each run. Aggregate coverage was 99.38% statements, 97.33% branches, 100% functions, and 99.54% lines. The installed-app smoke and 2,000-order cashier robot also passed. Mutation and long tests were skipped; the remaining NOT RUN areas and owner hardware/pilot checks are still incomplete.
- The order-list reordering regression fix adds three focused tests. The local quick suite now passes 144 tests, and the renderer build succeeds. These local results do not complete the two-PC host/client acceptance tests in Area F.
- K and N counts come from Playwright JSON. K/N are complete only when their actual installed-app specs run and pass.
- Line coverage uses unique executable source lines identified by Istanbul statement locations; all statements beginning on a line must be hit for that line to count as covered.
- Stryker's standard mutation score excludes timed-out mutants; each timeout is listed separately with the regression that detects its nontermination.
- Areas B, C, D, F, G, H, I, J, M, O, P, Q, R, S, T, U, W, and Y currently have model or limited automated evidence only; they remain NOT RUN for the full requested acceptance scope.
- Mutation and coverage percentages are computed from the checked-in source files and local generated reports, not estimates.

## Exit Status

INCOMPLETE — no release. Do not tag or publish.
