# Next Steps

## Current status

- The owner reports that cashier bills print on the HL300.
- The two shared photos show readable bill text. The logos differ: one looks like a clean dark mark, while the other looks like a dense, square/dithered image. The logo source and print conversion still need checking against the intended PNG.
- The owner wants the previous KOT bill layout. Keep the existing KOT unchanged; do not redesign it.
- The app logo was restored to its original blue transparent image (`public/Logo.png`). The current black transparent artwork is now a separate printer-only asset (`public/Logo-print.png`), preserving the existing receipt logo.
- Custom PNG logos now use the saved Logo darkness setting and a dithered black-and-white conversion; Printer Settings explains that a transparent or white logo background works best.
- All quick unit/integration tests passed: 140 tests. The production renderer build, static checks, and Electron syntax checks also passed. Static checks report existing warnings.
- Windows test run 6 passed the installer build, quick tests, coverage, installed-app smoke test, and 2,000 fake-printer cashier transactions. Mutation and long tests were skipped; its test report remains INCOMPLETE.
- Commit `1a18432` is pushed to the Windows test branch. The new `Tyep-Setup-test` artifact for run 8 includes the logo improvement and table eye-button removal. Its installer, Windows quick tests, and coverage passed; the packaged-app robot is still running. Mutation and long tests were skipped.
- Client host-only conversion remains deferred.
- The owner has requested a release, but no release tag or release has been created because release gates remain incomplete.

## Work to do next

1. Rebuild and validate the Mac app after the logo asset split; the older local Mac app predates this split.
2. Push the app-color restoration and printer-only asset change, then make a new Windows test build. The current run 8 artifact predates this change.
3. Keep the previous KOT layout unchanged. Retest the bill logo only if/when convenient; the Windows image tests verify app-logo color and printer-logo darkness, but cannot prove the physical result.
4. Update `TEST-REPORT.md` only from actual test results. Run the required skipped release gates and finish the owner's remaining hardware/pilot checks before considering release readiness.
5. Do not create a tag or publish a release. The release gates remain incomplete; the owner makes the final release decision.

## Safety notes

- Keep the working printer configuration unchanged until a new build is checked.
- Before installing an updated build on a shop PC, close Tyep and make a separate backup copy of `%APPDATA%\\Tyep POS`. Never delete or overwrite the existing data.
- Do not install a test build on the client PC while client host-only changes are deferred.
