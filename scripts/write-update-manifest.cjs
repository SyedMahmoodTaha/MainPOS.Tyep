const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");

const buildUpdateManifest = (version, fileName, fileContents, releaseDate = new Date().toISOString()) => {
  const sha512 = crypto.createHash("sha512").update(fileContents).digest("base64");
  return [
    `version: ${version}`,
    "files:",
    `  - url: ${fileName}`,
    `    sha512: ${sha512}`,
    `    size: ${fileContents.length}`,
    `path: ${fileName}`,
    `sha512: ${sha512}`,
    `releaseDate: '${releaseDate}'`,
    "",
  ].join("\n");
};

const writeUpdateManifest = ({ version, installerPath, manifestPath, releaseDate }) => {
  const fileContents = fs.readFileSync(installerPath);
  const fileName = `Tyep-Setup-${version}.exe`;
  const manifest = buildUpdateManifest(version, fileName, fileContents, releaseDate);
  fs.writeFileSync(manifestPath, manifest, "utf8");
  return manifest;
};

if (require.main === module) {
  const { version } = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  const installerPath = path.join(root, "release", `Tyep Setup ${version}.exe`);
  const manifestPath = path.join(root, "release", "latest.yml");
  if (!fs.existsSync(installerPath)) {
    throw new Error(`Windows installer was not found: ${installerPath}`);
  }
  writeUpdateManifest({ version, installerPath, manifestPath });
  process.stdout.write(`Created ${manifestPath} for Tyep ${version}.\n`);
}

module.exports = { buildUpdateManifest, writeUpdateManifest };
