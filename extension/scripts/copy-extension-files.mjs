import { copyFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const extensionRoot = resolve(scriptDirectory, "..");
const repositoryRoot = resolve(extensionRoot, "..");
const dist = resolve(extensionRoot, "dist");
await mkdir(dist, { recursive: true });

const files = [
  [resolve(extensionRoot, "manifest.json"), resolve(dist, "manifest.json")],
  [resolve(extensionRoot, "src/content.css"), resolve(dist, "content.css")],
  [resolve(extensionRoot, "src/popup.html"), resolve(dist, "popup.html")],
  [resolve(repositoryRoot, "README.md"), resolve(dist, "README.md")],
  [resolve(repositoryRoot, "LICENSE"), resolve(dist, "LICENSE")],
  [resolve(repositoryRoot, "docs/MANUAL_TEST.md"), resolve(dist, "docs/MANUAL_TEST.md")],
  [resolve(repositoryRoot, "docs/PRIVACY.md"), resolve(dist, "docs/PRIVACY.md")],
  [resolve(repositoryRoot, "docs/RESPONSIBLE_FILTERING.md"), resolve(dist, "docs/RESPONSIBLE_FILTERING.md")],
  [resolve(repositoryRoot, "docs/THREAT_MODEL.md"), resolve(dist, "docs/THREAT_MODEL.md")],
  [resolve(extensionRoot, "icons/icon-16.png"), resolve(dist, "icons/icon-16.png")],
  [resolve(extensionRoot, "icons/icon-32.png"), resolve(dist, "icons/icon-32.png")],
  [resolve(extensionRoot, "icons/icon-48.png"), resolve(dist, "icons/icon-48.png")],
  [resolve(extensionRoot, "icons/icon-128.png"), resolve(dist, "icons/icon-128.png")],
  [resolve(extensionRoot, "_locales/en/messages.json"), resolve(dist, "_locales/en/messages.json")],
  [resolve(extensionRoot, "_locales/ar/messages.json"), resolve(dist, "_locales/ar/messages.json")]
];
for (const [source, target] of files) {
  await mkdir(dirname(target), { recursive: true });
  await copyFile(source, target);
}
