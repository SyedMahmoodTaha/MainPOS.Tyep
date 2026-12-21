const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const { version } = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const knownIssuesPath = path.join(root, "KNOWN-ISSUES.md");
if (!fs.existsSync(knownIssuesPath)) {
  throw new Error("KNOWN-ISSUES.md is missing. Generate the test report before publishing.");
}

const knownIssues = fs.readFileSync(knownIssuesPath, "utf8");
const failureCount = knownIssues.match(/\*\*Failing test count:\*\*\s*(\d+)/)?.[1] || "unknown";
const failureSection = knownIssues.match(/## Failed tests and user-visible impact\n([\s\S]*?)(?=\n## |\s*$)/)?.[1]?.trim();
const visibleIssues = failureSection && !failureSection.includes("| None recorded |")
  ? failureSection.split(/\r?\n/).filter((line) => line.startsWith("|")).join("\n")
  : `No failed test was recorded. Skipped and incomplete areas are documented in KNOWN-ISSUES.md.`;

const notes = `## What's new in ${version}

- The order screen gives more room to products and uses consistent compact action buttons.
- KOT preview and thermal printing now share the same 79/80 mm HTML layout, including fonts, spacing and item notes.
- Customer bill and KOT preferences are separated; saved choices remain in place, and “Photo Style” is now “Full Bill”.

## Known issues

Failing test count: ${failureCount}

${visibleIssues}

See KNOWN-ISSUES.md in the test-results artifact for incomplete areas and checks not yet done.

## How to update

Back up %APPDATA%\\Tyep POS on both PCs. Update the host first, then test a bill and a KOT print. After those checks pass, update the client. Both PCs must be on ${version}.

## How to go back

Install the Setup of v2.3.4 from the Releases page, then restore the backup.
`;

fs.writeFileSync(path.join(root, "release-notes.md"), notes, "utf8");
process.stdout.write(notes);
