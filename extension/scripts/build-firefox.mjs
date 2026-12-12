import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const extensionRoot = process.cwd();
const distDir = resolve(extensionRoot, "dist");
const firefoxDistDir = resolve(extensionRoot, "dist-firefox");

export function transformManifestForFirefox(chromeManifest) {
  const manifest = structuredClone(chromeManifest);
  manifest.background = {
    scripts: ["background.js"],
    type: "module"
  };
  manifest.browser_specific_settings = {
    gecko: {
      id: "tathabbut@fekybaz.github.io",
      strict_min_version: "140.0",
      data_collection_permissions: {
        required: ["none"],
        optional: ["technicalAndInteraction"]
      }
    },
    gecko_android: {
      strict_min_version: "142.0"
    }
  };
  return manifest;
}

export function verifyFirefoxManifest(manifest) {
  const errors = [];
  if (manifest.background?.service_worker !== undefined) {
    errors.push("background.service_worker must not be present in Firefox manifest");
  }
  if (!Array.isArray(manifest.background?.scripts) || !manifest.background.scripts.includes("background.js")) {
    errors.push("background.scripts must include background.js");
  }
  const gecko = manifest.browser_specific_settings?.gecko;
  if (!gecko?.id || !gecko?.data_collection_permissions) {
    errors.push("browser_specific_settings.gecko.id and data_collection_permissions are required");
  }
  if (!manifest.browser_specific_settings?.gecko_android?.strict_min_version) {
    errors.push("browser_specific_settings.gecko_android.strict_min_version is required");
  }
  for (const size of ["16", "32", "48", "128"]) {
    if (!manifest.icons?.[size]) errors.push(`missing icon ${size}`);
  }
  return errors;
}

// Run the build only when this file is executed directly (npm run build:firefox).
// The previous template comparison produced "file:////abs/path" on POSIX, which
// never equals import.meta.url, so the build silently did nothing there.
const isDirectRun = process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  if (!existsSync(distDir)) {
    throw new Error("dist/ does not exist; run npm run build first.");
  }
  rmSync(firefoxDistDir, { recursive: true, force: true });
  mkdirSync(firefoxDistDir, { recursive: true });
  cpSync(distDir, firefoxDistDir, { recursive: true });

  const chromeManifest = JSON.parse(readFileSync(resolve(distDir, "manifest.json"), "utf8"));
  const firefoxManifest = transformManifestForFirefox(chromeManifest);
  const errors = verifyFirefoxManifest(firefoxManifest);
  if (errors.length > 0) {
    throw new Error("Firefox manifest verification failed: " + errors.join("; "));
  }
  writeFileSync(resolve(firefoxDistDir, "manifest.json"), JSON.stringify(firefoxManifest, null, 2) + "\n", "utf8");
  console.log("build-firefox: dist-firefox/ built and verified successfully.");
}
