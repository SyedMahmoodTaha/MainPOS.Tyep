# Tyep POS Test Report

## Area Results

| Area | Tests | Passed | Failed | Skipped | Generated examples / transactions | Status |
|---|---:|---:|---:|---:|---:|---|
| A. Bill math and data | 6 | 6 | 0 | 0 | 3000 | DONE |
| B. Bill layout rendering | 2 | 2 | 0 | 0 | 1000 | DONE |
| C. Print pipeline with fake printers | 24 | 24 | 0 | 0 | 3000 | NOT RUN |
| D. Button-flow state machine | 11 | 11 | 0 | 0 | 2000 | DONE |
| E. Settings migration | 22 | 22 | 0 | 0 | 1000 | DONE |
| F. Host/client sync | 92 | 92 | 0 | 0 | 500 | NOT RUN |
| G. Auto-update | 1 | 1 | 0 | 0 | 400 | NOT RUN |
| H. Security and input validation | 1 | 1 | 0 | 0 | 3000 | NOT RUN |
| I. Data safety | 1 | 1 | 0 | 0 | 5000 | NOT RUN |
| J. Soak and performance | 1 | 1 | 0 | 0 | 5000 | NOT RUN |
| K. Packaged-app smoke | 1 | 1 | 0 | 0 | 0 | DONE |
| L. Real-hardware checklist | 0 | 0 | 0 | 0 | 0 | OWNER ACTION REQUIRED |
| M. Table fill-and-clear cycles | 1 | 1 | 0 | 0 | 360 | NOT RUN |
| N. Black-box robot cashier | 2 | 1 | 0 | 1 | 0 | NOT RUN |
| O. Test-design techniques | 1 | 1 | 0 | 0 | 2000 | NOT RUN |
| P. Negative, fuzz and destructive | 1 | 1 | 0 | 0 | 5000 | NOT RUN |
| Q. Fault injection and recovery | 1 | 1 | 0 | 0 | 1000 | NOT RUN |
| R. Compatibility and conversion | 1 | 1 | 0 | 0 | 0 | NOT RUN |
| S. Localization, accessibility and usability | 1 | 1 | 0 | 0 | 1000 | NOT RUN |
| T. Date and time | 1 | 1 | 0 | 0 | 0 | NOT RUN |
| U. Baseline, regression and benchmark | 1 | 1 | 0 | 0 | 2000 | NOT RUN |
| V. Mutation, coverage and static analysis | 3 | 2 | 1 | 0 | 0 | NOT RUN |
| W. Concurrency, load and volume | 1 | 1 | 0 | 0 | 16334 | NOT RUN |
| X. Pilot and acceptance testing | 0 | 0 | 0 | 0 | 0 | OWNER ACTION REQUIRED |
| Y. Test management and documentation | 2 | 2 | 0 | 0 | 0 | NOT RUN |

**Overall:** INCOMPLETE.

**Totals:** 178 tests, 176 passed, 1 failed, 1 skipped; 51594 recorded generated examples/transactions.

**Areas not complete:** C Print pipeline with fake printers, F Host/client sync, G Auto-update, H Security and input validation, I Data safety, J Soak and performance, M Table fill-and-clear cycles, N Black-box robot cashier, O Test-design techniques, P Negative, fuzz and destructive, Q Fault injection and recovery, R Compatibility and conversion, S Localization, accessibility and usability, T Date and time, U Baseline, regression and benchmark, V Mutation, coverage and static analysis, W Concurrency, load and volume, Y Test management and documentation.

**Areas with failures:** V Mutation, coverage and static analysis (1).

## Critical-File Coverage

| Critical file | Source | Lines | Branches | Functions |
|---|---|---:|---:|---:|
| Bill math | `src/utils/billMath.js` | 100.00% (15/15) | 100.00% (15/15) | 100.00% (4/4) |
| Print builder | `electron/print-core.cjs` | 100.00% (130/130) | 97.09% (100/103) | 100.00% (13/13) |
| Button flow | `src/utils/buttonFlow.js` | 100.00% (7/7) | 100.00% (19/19) | 100.00% (1/1) |
| Settings migration | `src/utils/billTemplates.js` | 100.00% (81/81) | 95.54% (193/202) | 100.00% (16/16) |
| Host/client sync | `src/utils/networkSync.js` | 98.17% (321/327) | 96.51% (249/258) | 93.94% (31/33) |

**Area V coverage gate:** PASS (each listed file must have at least 90% branch coverage).
**Area V mutation gate:** FAIL (94.19%; required >= 80%).
**Per-target mutation results:** all five targets are present.
**Survivor explanation gate:** FAIL.
**Area V static-analysis gate:** PASS (oxlint must run successfully).

| Mutation target | Mutated source scope | Score | Killed | Survived | Timed out | Runtime errors | Uncovered |
|---|---|---:|---:|---:|---:|---:|---:|
| billMath | `src/utils/billMath.js` | 94.59% | 35 | 2 | 0 | 0 | 0 |
| printCore | `electron/print-core.cjs` | 95.69% | 377 | 17 | 7 | 0 | 0 |
| buttonFlow | `src/utils/buttonFlow.js` | 100.00% | 38 | 0 | 0 | 0 | 0 |
| billTemplates | `src/utils/billTemplates.js:232-315` | 91.37% | 127 | 12 | 0 | 0 | 0 |
| networkSync | `src/utils/networkSync.js:1-37`, `src/utils/networkSync.js:86-114`, `src/utils/networkSync.js:143-165`, `src/utils/networkSync.js:201-216`, `src/utils/networkSync.js:234-312` | 92.34% | 217 | 18 | 0 | 0 | 0 |

## Mutation Survivors

- billMath: `src/utils/billMath.js:10` — ArrayDeclaration replacement `["Stryker was here"]`; The sentinel array contains no valid quantity or price, so the existing bill calculation returns the same zero-valued totals as an empty cart.
- billMath: `src/utils/billMath.js:15` — ArrayDeclaration replacement `["Stryker was here"]`; The sentinel array contains no valid quantity or price, so the existing bill calculation returns the same zero-valued totals as an empty cart.
- printCore: `electron/print-core.cjs:52` — EqualityOperator replacement `y <= height`; UNEXPLAINED SURVIVOR — area V is not complete.
- printCore: `electron/print-core.cjs:53` — EqualityOperator replacement `x <= width`; UNEXPLAINED SURVIVOR — area V is not complete.
- printCore: `electron/print-core.cjs:63` — EqualityOperator replacement `adjustedLuminance <= threshold`; UNEXPLAINED SURVIVOR — area V is not complete.
- printCore: `electron/print-core.cjs:66` — ArithmeticOperator replacement `y * bytesPerRow - Math.floor(x / 8)`; UNEXPLAINED SURVIVOR — area V is not complete.
- printCore: `electron/print-core.cjs:66` — ArithmeticOperator replacement `y / bytesPerRow`; UNEXPLAINED SURVIVOR — area V is not complete.
- printCore: `electron/print-core.cjs:76` — CallExpression replacement `;`; UNEXPLAINED SURVIVOR — area V is not complete.
- printCore: `electron/print-core.cjs:143` — ConditionalExpression replacement `false`; UNEXPLAINED SURVIVOR — area V is not complete.
- printCore: `electron/print-core.cjs:143` — LogicalOperator replacement `!supportedDotsPerLine.has(width) && !Number.isSafeInteger(height)`; UNEXPLAINED SURVIVOR — area V is not complete.
- printCore: `electron/print-core.cjs:152` — EqualityOperator replacement `y <= height`; UNEXPLAINED SURVIVOR — area V is not complete.
- printCore: `electron/print-core.cjs:153` — EqualityOperator replacement `x <= width`; UNEXPLAINED SURVIVOR — area V is not complete.
- printCore: `electron/print-core.cjs:168` — EqualityOperator replacement `width < 0`; UNEXPLAINED SURVIVOR — area V is not complete.
- printCore: `electron/print-core.cjs:176` — ArithmeticOperator replacement `height + 1`; The additional scan reads an empty slice beyond the bitmap, which is treated as white and does not change the trimmed output.
- printCore: `electron/print-core.cjs:192` — ConditionalExpression replacement `false`; A negative width produces a negative height, and a zero width produces a non-finite height; both are independently rejected.
- printCore: `electron/print-core.cjs:192` — EqualityOperator replacement `width < 0`; UNEXPLAINED SURVIVOR — area V is not complete.
- printCore: `electron/print-core.cjs:194` — ConditionalExpression replacement `false`; An empty raster has no pixels to print, so scanning it still returns blank when the zero-height guard is removed.
- printCore: `electron/print-core.cjs:194` — EqualityOperator replacement `height < 0`; UNEXPLAINED SURVIVOR — area V is not complete.
- printCore: `electron/print-core.cjs:195` — EqualityOperator replacement `index <= bitmap.length`; The extra boundary read returns undefined channels, producing NaN luminance; NaN is not treated as an ink pixel.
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
- networkSync: `src/utils/networkSync.js:20` — ArrayDeclaration replacement `["Stryker was here"]`; UNEXPLAINED SURVIVOR — area V is not complete.
- networkSync: `src/utils/networkSync.js:92` — ObjectLiteral replacement `{}`; UNEXPLAINED SURVIVOR — area V is not complete.
- networkSync: `src/utils/networkSync.js:94` — ArrayDeclaration replacement `["Stryker was here"]`; UNEXPLAINED SURVIVOR — area V is not complete.
- networkSync: `src/utils/networkSync.js:96` — ConditionalExpression replacement `true`; UNEXPLAINED SURVIVOR — area V is not complete.
- networkSync: `src/utils/networkSync.js:158` — ConditionalExpression replacement `true`; UNEXPLAINED SURVIVOR — area V is not complete.
- networkSync: `src/utils/networkSync.js:158` — LogicalOperator replacement `next.enabled || next.mode === "client"`; UNEXPLAINED SURVIVOR — area V is not complete.
- networkSync: `src/utils/networkSync.js:158` — ConditionalExpression replacement `true`; UNEXPLAINED SURVIVOR — area V is not complete.
- networkSync: `src/utils/networkSync.js:215` — ConditionalExpression replacement `false`; UNEXPLAINED SURVIVOR — area V is not complete.
- networkSync: `src/utils/networkSync.js:215` — ConditionalExpression replacement `false`; UNEXPLAINED SURVIVOR — area V is not complete.
- networkSync: `src/utils/networkSync.js:243` — OptionalChaining replacement `settings.enabled`; UNEXPLAINED SURVIVOR — area V is not complete.
- networkSync: `src/utils/networkSync.js:248` — StringLiteral replacement `""`; This mutant changes only diagnostic log text; it does not change control flow, stored data, or user-visible POS behavior.
- networkSync: `src/utils/networkSync.js:260` — OptionalChaining replacement `settings.enabled`; This private helper is called only after the exported connection and queue entry points validate enabled client settings; invalid settings cannot reach this guard.
- networkSync: `src/utils/networkSync.js:268` — BooleanLiteral replacement `true`; UNEXPLAINED SURVIVOR — area V is not complete.
- networkSync: `src/utils/networkSync.js:271` — OptionalChaining replacement `settings.enabled`; This private helper is called only after the exported connection and queue entry points validate enabled client settings; invalid settings cannot reach this guard.
- networkSync: `src/utils/networkSync.js:275` — ConditionalExpression replacement `false`; UNEXPLAINED SURVIVOR — area V is not complete.
- networkSync: `src/utils/networkSync.js:275` — LogicalOperator replacement `!clientSocket && clientSocket.readyState !== WebSocket.OPEN`; UNEXPLAINED SURVIVOR — area V is not complete.
- networkSync: `src/utils/networkSync.js:275` — ConditionalExpression replacement `false`; UNEXPLAINED SURVIVOR — area V is not complete.
- networkSync: `src/utils/networkSync.js:307` — ArrayDeclaration replacement `["Stryker was here"]`; UNEXPLAINED SURVIVOR — area V is not complete.

## Mutation Timeouts

- `electron/print-core.cjs:52` — AssignmentOperator replacement `y -= 1`; UNEXPLAINED TIMEOUT — area V is not complete.
- `electron/print-core.cjs:53` — AssignmentOperator replacement `x -= 1`; UNEXPLAINED TIMEOUT — area V is not complete.
- `electron/print-core.cjs:116` — BlockStatement replacement `{}`; Malformed raster input must throw instead of leaving the decoder loop without advancing its byte offset.
- `electron/print-core.cjs:152` — AssignmentOperator replacement `y -= 1`; UNEXPLAINED TIMEOUT — area V is not complete.
- `electron/print-core.cjs:153` — AssignmentOperator replacement `x -= 1`; UNEXPLAINED TIMEOUT — area V is not complete.
- `electron/print-core.cjs:176` — AssignmentOperator replacement `row += 1`; The trim scan moves upward through blank rows; incrementing instead of decrementing cannot reach the image start.
- `electron/print-core.cjs:195` — AssignmentOperator replacement `index -= 4`; The blank-raster scan advances through pixels; decrementing instead of incrementing cannot finish on a nonblank bitmap.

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
