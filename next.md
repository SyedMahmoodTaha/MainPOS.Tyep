# Next Steps

## Current status

- The owner reports that cashier bills print on the HL300.
- The two shared photos show readable bill text. The logos differ: one looks like a clean dark mark, while the other looks like a dense, square/dithered image. The logo source and print conversion still need checking against the intended PNG.
- The owner wants the previous KOT bill layout. Keep the existing KOT unchanged; do not redesign it.
- Custom PNG logos now use the saved Logo darkness setting and a dithered black-and-white conversion; Printer Settings explains that a transparent or white logo background works best. The focused print checks passed: 22 tests.
- All quick unit/integration tests passed: 140 tests. The production renderer build, static checks, and Electron syntax checks also passed. Static checks report existing warnings.
- Windows test run 6 passed the installer build, quick tests, coverage, installed-app smoke test, and 2,000 fake-printer cashier transactions. Mutation and long tests were skipped; its test report remains INCOMPLETE.
- The new logo change and table eye-button removal are local only; neither is in test build 6 or a newer installer.
- Client host-only conversion remains deferred.
- The owner has requested a release, but no release tag or release has been created because release gates remain incomplete.

## Work to do next

1. Build a fresh Windows test installer with the custom-logo conversion and table eye-button removal. Keep the previous KOT layout unchanged.
2. The fresh installer is needed because run 6 predates these local changes. Automated tests verify the code path, but only paper output can confirm the logo's appearance after this adjustment.
3. Update `TEST-REPORT.md` only from actual test results. Run the required skipped release gates and finish the owner's remaining hardware/pilot checks before considering release readiness.
4. Do not create a tag or publish a release. The release gates remain incomplete; the owner makes the final release decision after reviewing the real-printer output.

## Safety notes

- Keep the working printer configuration unchanged until a new build is checked.
- Before installing an updated build on a shop PC, close Tyep and make a separate backup copy of `%APPDATA%\\Tyep POS`. Never delete or overwrite the existing data.
- Do not install a test build on the client PC while client host-only changes are deferred.
