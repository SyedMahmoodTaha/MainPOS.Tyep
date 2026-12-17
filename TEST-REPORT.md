# Tyep POS Test Report

## Area Results

| Area | Tests | Passed | Failed | Skipped | Generated examples / transactions | Status |
|---|---:|---:|---:|---:|---:|---|
| A. Bill math and data | 6 | 6 | 0 | 0 | 3000 | DONE |
| B. Bill layout rendering | 1 | 1 | 0 | 0 | 1000 | DONE |
| C. Print pipeline with fake printers | 1 | 1 | 0 | 0 | 3000 | NOT RUN |
| D. Button-flow state machine | 11 | 11 | 0 | 0 | 2000 | DONE |
| E. Settings migration | 22 | 22 | 0 | 0 | 1000 | DONE |
| F. Host/client sync | 62 | 62 | 0 | 0 | 500 | NOT RUN |
| G. Auto-update | 1 | 1 | 0 | 0 | 400 | NOT RUN |
| H. Security and input validation | 1 | 1 | 0 | 0 | 3000 | NOT RUN |
| I. Data safety | 1 | 1 | 0 | 0 | 5000 | NOT RUN |
| J. Soak and performance | 1 | 1 | 0 | 0 | 5000 | NOT RUN |
| K. Packaged-app smoke | 0 | 0 | 0 | 0 | 0 | NOT RUN |
| L. Real-hardware checklist | 0 | 0 | 0 | 0 | 0 | OWNER ACTION REQUIRED |
| M. Table fill-and-clear cycles | 1 | 1 | 0 | 0 | 360 | NOT RUN |
| N. Black-box robot cashier | 0 | 0 | 0 | 0 | 0 | NOT RUN |
| O. Test-design techniques | 1 | 1 | 0 | 0 | 2000 | NOT RUN |
| P. Negative, fuzz and destructive | 1 | 1 | 0 | 0 | 5000 | NOT RUN |
| Q. Fault injection and recovery | 1 | 1 | 0 | 0 | 1000 | NOT RUN |
| R. Compatibility and conversion | 1 | 1 | 0 | 0 | 0 | NOT RUN |
| S. Localization, accessibility and usability | 1 | 1 | 0 | 0 | 1000 | NOT RUN |
| T. Date and time | 1 | 1 | 0 | 0 | 0 | NOT RUN |
| U. Baseline, regression and benchmark | 1 | 1 | 0 | 0 | 2000 | NOT RUN |
| V. Mutation, coverage and static analysis | 3 | 3 | 0 | 0 | 0 | DONE |
| W. Concurrency, load and volume | 1 | 1 | 0 | 0 | 16334 | NOT RUN |
| X. Pilot and acceptance testing | 0 | 0 | 0 | 0 | 0 | OWNER ACTION REQUIRED |
| Y. Test management and documentation | 1 | 1 | 0 | 0 | 0 | NOT RUN |

**Overall:** INCOMPLETE.

**Totals:** 120 tests, 120 passed, 0 failed, 0 skipped; 51594 recorded generated examples/transactions.

**Areas not complete:** C Print pipeline with fake printers, F Host/client sync, G Auto-update, H Security and input validation, I Data safety, J Soak and performance, K Packaged-app smoke, M Table fill-and-clear cycles, N Black-box robot cashier, O Test-design techniques, P Negative, fuzz and destructive, Q Fault injection and recovery, R Compatibility and conversion, S Localization, accessibility and usability, T Date and time, U Baseline, regression and benchmark, W Concurrency, load and volume, Y Test management and documentation.



## Critical-File Coverage

| Critical file | Source | Lines | Branches | Functions |
|---|---|---:|---:|---:|
| Bill math | `src/utils/billMath.js` | 100.00% (15/15) | 100.00% (15/15) | 100.00% (4/4) |
| Print builder | `electron/print-core.cjs` | 100.00% (15/15) | 100.00% (15/15) | 100.00% (3/3) |
| Button flow | `src/utils/buttonFlow.js` | 100.00% (7/7) | 100.00% (19/19) | 100.00% (1/1) |
| Settings migration | `src/utils/billTemplates.js` | 100.00% (81/81) | 95.54% (193/202) | 100.00% (16/16) |
| Host/client sync | `src/utils/networkSync.js` | 98.56% (205/208) | 98.70% (152/154) | 100.00% (21/21) |

**Area V coverage gate:** PASS (each listed file must have at least 90% branch coverage).
**Area V mutation gate:** PASS (95.84%; required >= 80%).
**Per-target mutation results:** all five targets are present.
**Survivor explanation gate:** PASS.
**Area V static-analysis gate:** PASS (oxlint must run successfully).

| Mutation target | Mutated source scope | Score | Killed | Survived | Timed out | Runtime errors | Uncovered |
|---|---|---:|---:|---:|---:|---:|---:|
| billMath | `src/utils/billMath.js` | 94.59% | 35 | 2 | 0 | 0 | 0 |
| printCore | `electron/print-core.cjs` | 100.00% | 58 | 0 | 1 | 0 | 0 |
| buttonFlow | `src/utils/buttonFlow.js` | 100.00% | 38 | 0 | 0 | 0 | 0 |
| billTemplates | `src/utils/billTemplates.js:232-315` | 91.37% | 127 | 12 | 0 | 0 | 0 |
| networkSync | `src/utils/networkSync.js:1-37`, `src/utils/networkSync.js:86-114`, `src/utils/networkSync.js:143-165`, `src/utils/networkSync.js:201-216`, `src/utils/networkSync.js:234-312` | 97.00% | 226 | 7 | 0 | 0 | 0 |

## Mutation Survivors

- billMath: `src/utils/billMath.js:10` — ArrayDeclaration replacement `["Stryker was here"]`; The sentinel array contains no valid quantity or price, so the existing bill calculation returns the same zero-valued totals as an empty cart.
- billMath: `src/utils/billMath.js:15` — ArrayDeclaration replacement `["Stryker was here"]`; The sentinel array contains no valid quantity or price, so the existing bill calculation returns the same zero-valued totals as an empty cart.
- billTemplates: `src/utils/billTemplates.js:253` — ArrayDeclaration replacement `[]`; Both migration values equal the canonical template default; if the array is removed, createBillTemplate applies that same canonical default.
- billTemplates: `src/utils/billTemplates.js:254` — ArrayDeclaration replacement `[]`; Both migration values equal the canonical template default; if the array is removed, createBillTemplate applies that same canonical default.
- billTemplates: `src/utils/billTemplates.js:255` — ArrayDeclaration replacement `[]`; Both migration values equal the canonical template default; if the array is removed, createBillTemplate applies that same canonical default.
- billTemplates: `src/utils/billTemplates.js:257` — ArrayDeclaration replacement `[]`; Both migration values equal the canonical template default; if the array is removed, createBillTemplate applies that same canonical default.
- billTemplates: `src/utils/billTemplates.js:258` — ArrayDeclaration replacement `[]`; Both migration values equal the canonical template default; if the array is removed, createBillTemplate applies that same canonical default.
- billTemplates: `src/utils/billTemplates.js:259` — ArrayDeclaration replacement `[]`; Both migration values equal the canonical template default; if the array is removed, createBillTemplate applies that same canonical default.
- billTemplates: `src/utils/billTemplates.js:260` — ArrayDeclaration replacement `[]`; Both migration values equal the canonical template default; if the array is removed, createBillTemplate applies that same canonical default.
- billTemplates: `src/utils/billTemplates.js:265` — ArrayDeclaration replacement `[]`; Both migration values equal the canonical template default; if the array is removed, createBillTemplate applies that same canonical default.
- billTemplates: `src/utils/billTemplates.js:268` — ConditionalExpression replacement `false`; When an input setting is absent, the spread defaults already contain its current value; this mutant removes only the redundant undefined-setting assignment.
- billTemplates: `src/utils/billTemplates.js:274` — ConditionalExpression replacement `false`; An empty array skips the loop and the final cashier/KOT fallback returns the same normalized defaults as this early return.
- billTemplates: `src/utils/billTemplates.js:279` — OptionalChaining replacement `template.id`; The template loop first skips null and non-object entries, so this access is reached only with a non-null object.
- billTemplates: `src/utils/billTemplates.js:280` — OptionalChaining replacement `template.paperWidthVersion`; The template loop first skips null and non-object entries, so this access is reached only with a non-null object.
- networkSync: `src/utils/networkSync.js:29` — StringLiteral replacement `""`; This mutant changes only diagnostic log text; it does not change control flow, stored data, or user-visible POS behavior.
- networkSync: `src/utils/networkSync.js:96` — ConditionalExpression replacement `true`; previousDeletedIds is consumed only by the separate orders-sync branch; collecting it for other update types has no observable effect.
- networkSync: `src/utils/networkSync.js:162` — ConditionalExpression replacement `true`; After disconnect, activeClientSettings is null and openSyncClient rejects absent/disabled settings, so this condition mutation cannot reconnect a disconnected client.
- networkSync: `src/utils/networkSync.js:215` — StringLiteral replacement `""`; This mutant changes only diagnostic log text; it does not change control flow, stored data, or user-visible POS behavior.
- networkSync: `src/utils/networkSync.js:240` — StringLiteral replacement `""`; This mutant changes only diagnostic log text; it does not change control flow, stored data, or user-visible POS behavior.
- networkSync: `src/utils/networkSync.js:282` — StringLiteral replacement `""`; This mutant changes only diagnostic log text; it does not change control flow, stored data, or user-visible POS behavior.
- networkSync: `src/utils/networkSync.js:307` — StringLiteral replacement `""`; This mutant changes only diagnostic log text; it does not change control flow, stored data, or user-visible POS behavior.

## Mutation Timeouts

- `electron/print-core.cjs:14` — AssignmentOperator replacement `index -= 4`; The raster regression test scans past a white pixel to a later dark pixel; the index decrement mutant never terminates, so Stryker's watchdog detects this behavior.

## Owner Sign-off

- **L — OWNER ACTION REQUIRED:** complete the real HL300 hardware checklist and record the owner, date, and evidence in `OWNER-SIGNOFF.json`.
- **X — OWNER ACTION REQUIRED:** complete the pilot/UAT acceptance sheet and record the owner, date, and evidence in `OWNER-SIGNOFF.json`.
- **Release state:** NOT RELEASED until the owner completes L and X and reports the real HL300 result.

## Evidence Notes

- Vitest row counts are individual test cases read from emitted Vitest JSON files; generated property iterations are counted separately from test cases.
- K and N counts come from Playwright JSON. K/N are complete only when their actual installed-app specs run and pass.
- Line coverage uses unique executable source lines identified by Istanbul statement locations; all statements beginning on a line must be hit for that line to count as covered.
- Stryker's standard mutation score excludes timed-out mutants; each timeout is listed separately with the regression that detects its nontermination.
- Areas B, C, D, F, G, H, I, J, M, O, P, Q, R, S, T, U, W, and Y currently have model or limited automated evidence only; they remain NOT RUN for the full requested acceptance scope.
- Mutation and coverage percentages are computed from the checked-in source files and local generated reports, not estimates.

## Exit Status

INCOMPLETE — no release. Do not tag or publish.
