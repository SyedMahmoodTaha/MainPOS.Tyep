const fs = require("node:fs");
const path = require("node:path");

const verifyReleaseVersion = (tag, version) => {
  const expectedTag = `v${version}`;
  if (tag !== expectedTag) {
    throw new Error(`Release tag "${tag || "(missing)"}" does not match app version ${version}. Expected tag ${expectedTag}.`);
  }
};

if (require.main === module) {
  const packageJson = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8"));
  try {
    verifyReleaseVersion(process.env.RELEASE_TAG, packageJson.version);
    console.log(`Release tag matches app version ${packageJson.version}.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { verifyReleaseVersion };
