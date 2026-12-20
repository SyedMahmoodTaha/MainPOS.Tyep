const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

const settingsPath = (userDataPath) => path.join(userDataPath, "performance-settings.json");

const readPerformanceSettings = (userDataPath) => {
    let savedSettings;
    try {
        savedSettings = JSON.parse(fs.readFileSync(settingsPath(userDataPath), "utf8"));
    } catch (error) {
        if (error.code === "ENOENT") return { disableHardwareAcceleration: false };
        throw new Error(`Could not read performance settings: ${error.message}`);
    }

    if (!savedSettings || typeof savedSettings !== "object"
        || Array.isArray(savedSettings)
        || typeof savedSettings.disableHardwareAcceleration !== "boolean"
        || Object.keys(savedSettings).some((key) => key !== "disableHardwareAcceleration")) {
        throw new Error("Saved performance settings are invalid.");
    }
    return { disableHardwareAcceleration: savedSettings.disableHardwareAcceleration };
};

const writePerformanceSettings = (userDataPath, settings) => {
    if (!settings || typeof settings.disableHardwareAcceleration !== "boolean"
        || Object.keys(settings).some((key) => key !== "disableHardwareAcceleration")) {
        throw new TypeError("Performance settings are invalid.");
    }
    fs.mkdirSync(userDataPath, { recursive: true });
    const targetPath = settingsPath(userDataPath);
    const temporaryPath = `${targetPath}.${process.pid}.${randomUUID()}.tmp`;
    const serialized = JSON.stringify({ disableHardwareAcceleration: settings.disableHardwareAcceleration });
    try {
        fs.writeFileSync(temporaryPath, serialized, { encoding: "utf8", mode: 0o600 });
        fs.renameSync(temporaryPath, targetPath);
    } catch (error) {
        try {
            fs.rmSync(temporaryPath, { force: true });
        } catch (cleanupError) {
            throw new AggregateError([error, cleanupError], "Could not save performance settings or clean up its temporary file.");
        }
        throw new Error(`Could not save performance settings: ${error.message}`);
    }
    return readPerformanceSettings(userDataPath);
};

module.exports = { readPerformanceSettings, writePerformanceSettings };
