# Next Steps

## Current status

### Phase 2 responsiveness progress

- Home's clock now updates in its own small component and shows hours and minutes.
- New Order now uses a memoized menu card plus a separate current-order/cart and KOT-history component, with deferred search/category filtering. More extraction from the still-large page remains.
- Orders are cached in memory. The host writes order changes asynchronously to SQLite; a client skips its local orders database and sends changes directly to the host, waiting for the host acknowledgement before reporting success.
- Client order payloads are no longer written to the browser's pending-sync queue. A dropped or unavailable host causes a save error; an identical retry reuses its update ID. Held-order changes also require host acknowledgement.
- Delivery is unmounted when leaving its route. The startup screen now hides when the first route is interactive, and the Home clock no longer updates the whole page each second.
- A restart-required hardware-acceleration preference was added. This is separate from the planned Auto/Lite/Full performance modes, which have not been implemented.
- Local verification: `npm run lint`, `npm run build`, and `npm run test:quick` all passed; the quick suite reported 160 tests passed. Lint still prints existing warnings.
- The development-browser probe recorded one first-interactive sample of 1,094 ms; 10 category changes had a 29.0 ms median; 10 cart taps had a 28.7 ms median. Search response measurements varied widely (including delayed animation frames), so they are not reliable enough to certify the 100 ms goal. These are Mac development-browser readings, not Windows/low-end-PC results or a comparable production cold-start test.
- No real shop data or printer was used. No Windows build, real-PC test, Lite/Full screenshot, release, or tag was made.
- The owner has dropped the broader host-only client conversion from active scope. The partial order-sync changes already made remain, but Tyep is not being presented or certified as a fully host-only thin client.

### Phase 3 interaction polish — implementation complete; manual checks outstanding

- Shared in-app confirmation dialogs and status/error/Undo toasts are replacing browser dialogs. Removing the last cart unit and discarding held orders now offer a five-second Undo.
- Buttons and item cards respond on press, keyboard focus rings are limited to keyboard focus, and labelled icon targets have a 44px minimum hit area.
- The held-order drawer and New Order note/variation panels now animate with transform/opacity and open from their triggering control. Modal trigger positions are measured relative to each panel.
- New Order now uses one four-choice selector for Table, Parcel, Takeaway, and Delivery, with a separate table-number field. Cart quantity controls are grouped as one stepper; payment status is less visually harsh.
- Detail headings remain left-aligned and are vertically centered with the trailing chevron; the collapsed panel now has enough height for its padded header row. Table keeps a matching left-aligned details heading.
- Regression tests cover the selected-item count in both themes, the accessible order-type selector, and vertically aligned detail headings. Remaining click-through checks and the Phase 3 manual checklist are still outstanding.
- The owner approved moving on to Phase 4; this approval does not mean the earlier manual checks were performed.
- The menu item's keyboard-focus ring is inset into the card instead of drawing a heavy outer edge. The Due/Paid control retains its earlier solid appearance.
- No Phase 3 before/after timing was captured; the historical Phase 2 Mac-browser numbers are not a Phase 3 measurement. The local browser displayed first-run admin setup, which was left untouched rather than creating an account.
- The owner has dropped Phase 5 in favor of release-readiness work; Lite/Full performance modes and their screenshots are no longer part of the active request.

### Phase 4 craft and polish — complete locally

- Replaced the app, route, customer, staff, and account loading text with static, accessible skeleton placeholders.
- Added distinct status, completion, warning, and error toast treatments. Successful bill/KOT actions now use short completion toasts; printer connection/time-out failures give a plain-language warning while keeping the inline retry path.
- Standardized New Order's main panels with one quiet border/radius treatment, made its total more prominent, and gave the workflow's main action a clear accent based on order type and printer availability. Checkout actions now meet the 44px minimum height.
- Theme color changes now transition at the root for 100ms; no page-wide transition was added. Removed the unreferenced placeholder `bottomNav.jsx`.
- Added focused loading-skeleton, theme-transition, and feedback-kind tests.
- Local verification: lint passed with existing warnings, production build passed, and 168 unit/integration tests across 37 files passed. The test wrapper was not used because it removes existing test artifacts.
- No Phase 4 before/after performance timings or interactive visual checks were captured. The earlier Phase 2 Mac-browser measurements (1,094ms first-interactive sample, 29.0ms category-switch median, 28.7ms cart-tap median) are historical and are not Phase 4 before/after measurements.
- No real data, real printer, Windows PC, release, or tag was used. `TEST-REPORT.md` remains INCOMPLETE; no area status was promoted.
- Changed files: `src/App.jsx`, `src/components/shared/LoadingSkeleton.jsx`, `src/components/shared/bottomNav.jsx` (deleted), `src/index.css`, `src/pages/Customers.jsx`, `src/pages/MyAccount.jsx`, `src/pages/NewOrder.jsx`, `src/pages/Staff.jsx`, `src/utils/orderStorage.js`, `tests/unit/interactions.test.js`, `tests/unit/loading-skeleton.test.js`, `tests/unit/theme-transition.test.js`, `next.md`, and `TEST-REPORT.md`.
- The existing worktree already had a `package.json` version change from 2.3.4 to 2.3.5 before Phase 4 edits. This phase did not change or revert it; review that pre-existing change before packaging.

#### Phase 4 manual checklist (use a test copy and fake printers)

1. Switch between dark and light themes; confirm the change is calm and finishes quickly.
2. Visit the app loading screen and Customers, Staff, and My Account loading states; confirm the placeholders are steady, readable, and announced as loading.
3. In a disposable test dataset, check Table, Parcel, Takeaway, and Delivery. Confirm the Total stands out and the highlighted checkout action matches the order type; confirm each action is at least 44px tall.
4. With fake printers, complete a test bill and KOT; confirm completion toasts. Simulate an unavailable printer; confirm the warning includes a next step and the existing retry control remains available.
5. Trigger a recoverable data error in the test setup; confirm the message is presented as an error with a next step.
6. Confirm the removed placeholder bottom navigation is not needed by any screen.
7. Do not use real orders, real printers, or the shop database for these checks.

- The owner reports that cashier bills print on the HL300.
- The two shared photos show readable bill text. The owner asked to keep the app logo in its original blue color while receipts use a black logo.
- The owner wants the previous KOT bill layout. Keep the existing KOT unchanged; do not redesign it.
- The app logo was restored to its original blue transparent image (`public/Logo.png`). The current black transparent artwork is now a separate printer-only asset (`public/Logo-print.png`), preserving the existing receipt logo.
- Custom PNG logos now use the saved Logo darkness setting and a dithered black-and-white conversion; Printer Settings explains that a transparent or white logo background works best.
- The Mac app was rebuilt as version 2.3.4 and verified to include both logo images. The first attempt failed during a native SQLite rebuild; the installed ARM64 SQLite prebuild was verified with Electron and the package then completed with native rebuilding disabled.
- An earlier local quick unit/integration run passed: 141 tests, 0 failures. The renderer build and static checks passed; static analysis reports existing warnings. Focused logo/print checks passed: 22 tests.
- Windows test run 8 completed successfully for installer build, quick tests, coverage, packaged-app smoke and the installed cashier robot (2,000 fake-printer orders). Mutation and long tests were skipped, so the overall test report remains INCOMPLETE.
- The run 8 installer includes the printer logo improvement and table eye-button removal, but predates the restored blue app logo and separate `Logo-print.png` asset.
- The logo changes and image regression tests are pushed cleanly on `copilot/area-v-windows-logo-color` at commit `ad3382b`; the unrelated `pro` file was excluded.
- Windows test run 10 completed successfully: installer build, quick tests (141 passed), coverage (99.38% statements, 97.33% branches, 100% functions, 99.54% lines), packaged-app smoke, and the 2,000-order installed-app fake-printer robot all passed.
- The `Tyep-Setup-test` artifact for run 10 is available from the run page and expires after 14 days. Mutation and long tests were skipped for this branch push.
- Order-list reordering fix is implemented and ready for clean-branch validation. The host now preserves each order's original host timestamp and sequence, merges client changes with host orders, and sends the merged list back instead of the client's incomplete list. Local quick tests pass (144); the renderer builds successfully. The new Windows installer has not yet been tested on the shop PCs.
- Bill and KOT number counters are still local to each PC; this change stabilizes order-list positions but does not yet solve duplicate bill/KOT numbers.
- The original local branch still has commit `06b419b`, which includes the separate `pro` file. Do not push that commit or expose that file.
- The broader client host-only conversion was dropped from active scope at the owner's request. Existing partial order-sync behavior remains as implemented; it is not a full thin-client feature.
- The owner has requested a release, but no release tag or release has been created because release gates remain incomplete.

## Work to do next

1. Phase 4 is complete locally. Wait for the owner's approval before starting Phase 5.
2. Phase 4 manual checks above are still outstanding; use a test copy and fake printers only.
3. Finish the local release checks, then run Windows verification on the exact candidate commit. The current local branch has not been tested by GitHub Actions.
4. Before any real-PC test, back up `%APPDATA%\\Tyep POS` on both PCs and keep the backups untouched. Do not treat the partial client order-sync changes as a production certification.
5. Complete and record the real HL300 hardware and pilot/UAT checks. Fake-printer tests cannot prove physical printer output.
6. Keep the previous KOT layout unchanged. The owner must decide whether the printer-logo result is acceptable after testing on the HL300.
7. `TEST-REPORT.md` stays INCOMPLETE until all automated gates and owner sign-offs pass.
8. Do not create a tag or publish a release. The owner makes the final launch decision after the required gates and real-printer review.

## Safety notes

- Keep the working printer configuration unchanged until a new build is checked.
- Before installing an updated build on a shop PC, close Tyep and make a separate backup copy of `%APPDATA%\\Tyep POS`. Never delete or overwrite the existing data.
- Tyep is not production-certified by these UI changes. Before any real-PC trial, back up the data folder on both PCs and keep the backups untouched.
- Never push the unrelated `pro` file; it is not part of this POS update.
