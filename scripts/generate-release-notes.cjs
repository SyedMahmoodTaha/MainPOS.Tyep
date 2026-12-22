const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const { version } = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const knownIssuesPath = path.join(root, "KNOWN-ISSUES.md");
if (!fs.existsSync(knownIssuesPath)) {
  throw new Error("KNOWN-ISSUES.md is missing. Generate the test report before publishing.");
}

const knownIssues = fs.readFileSync(knownIssuesPath, "utf8").replace(/\r\n/g, "\n");
const knownUserIssues = knownIssues.match(/## Known user-visible problems\n([\s\S]*?)(?=\n## |\s*$)/)?.[1]?.trim()
  || "No additional known printing problems were recorded.";

const notes = `## What's new in ${version}

- Printer diagnosis, test sheets, test bills, and saved print-picture tools have been removed; normal printer settings remain available.
- Business profile editing and import/export are now under My Account instead of Printer Settings.
- Press Enter in order details to keep the entered values and close the details panel. Press Space on Home to open New Order.

## Known issues

${knownUserIssues}

GST calculations are not included yet; saved GST preferences do not change totals. Real printer output and owner pilot/UAT sign-off have not been verified by automation.

## How to update

Back up C:\\Users\\<name>\\AppData\\Roaming\\Tyep POS on every PC. Update the host first, then update the client. Both PCs must be on ${version}. Existing shops open to the login screen as usual and can dismiss the “Complete your business profile” reminder.

## How to go back

Install the Setup from the previous release, then restore the backup.
`;

fs.writeFileSync(path.join(root, "release-notes.md"), notes, "utf8");
process.stdout.write(notes);
