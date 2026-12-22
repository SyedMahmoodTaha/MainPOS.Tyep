const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const { version } = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const knownIssuesPath = path.join(root, "KNOWN-ISSUES.md");
if (!fs.existsSync(knownIssuesPath)) {
  throw new Error("KNOWN-ISSUES.md is missing. Generate the test report before publishing.");
}

const knownIssues = fs.readFileSync(knownIssuesPath, "utf8").replace(/\r\n/g, "\n");
const failureCount = knownIssues.match(/\*\*Failing test count:\*\*\s*(\d+)/)?.[1] || "unknown";
const failureSection = knownIssues.match(/## Failed tests and user-visible impact\n([\s\S]*?)(?=\n## |\s*$)/)?.[1]?.trim();
const knownUserIssues = knownIssues.match(/## Known user-visible problems\n([\s\S]*?)(?=\n## |\s*$)/)?.[1]?.trim()
  || "No additional known printing problems were recorded.";
const visibleIssues = failureSection && !failureSection.includes("| None recorded |")
  ? failureSection.split(/\r?\n/).filter((line) => line.startsWith("|")).join("\n")
  : `No failed test was recorded. Skipped and incomplete areas are documented in KNOWN-ISSUES.md.`;

const notes = `## What's new in ${version}

- The five order buttons are the same size, and the cart scrolls as one panel with its total and buttons.
- The selected table and delivery phone/address are visible in the order cart.
- Menu cards and page headings are more compact, with a consistent Back button.
- New installs get a setup wizard and Business profile. Existing shops still open at sign-in and only see a dismissible profile reminder.

## Known issues

${knownUserIssues}

Failing test count: ${failureCount}

${visibleIssues}

GST calculations are not included yet; saved GST preferences do not change totals. Hardware testing and pilot sign-off still need to be completed.

## How to update

Back up C:\\Users\\<name>\\AppData\\Roaming\\Tyep POS on every PC. Update the host first, print a test bill and a KOT, then update the client. Both PCs must be on ${version}. Existing shops open to the login screen as usual and can dismiss the “Complete your business profile” reminder.

## How to go back

Install the Setup of 2.4.3 from the Releases page, then restore the backup.
`;

fs.writeFileSync(path.join(root, "release-notes.md"), notes, "utf8");
process.stdout.write(notes);
