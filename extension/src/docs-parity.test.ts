import { describe, expect, it } from "vitest";
import manifest from "../manifest.json";
// @ts-expect-error node:fs is available at Vitest runtime without @types/node in tsconfig
import fs from "node:fs";
// @ts-expect-error node:path is available at Vitest runtime without @types/node in tsconfig
import path from "node:path";
// @ts-expect-error node:url is available at Vitest runtime without @types/node in tsconfig
import { fileURLToPath } from "node:url";

const SRC_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SRC_DIR, "../..");
const DOCS = {
  privacy: path.join(REPO_ROOT, "docs/PRIVACY.md"),
  threatModel: path.join(REPO_ROOT, "docs/THREAT_MODEL.md"),
  manualTest: path.join(REPO_ROOT, "docs/MANUAL_TEST.md")
};

describe("manifest-vs-docs parity", () => {
  const privacy = fs.readFileSync(DOCS.privacy, "utf8") as string;
  const threatModel = fs.readFileSync(DOCS.threatModel, "utf8") as string;
  const manualTest = fs.readFileSync(DOCS.manualTest, "utf8") as string;

  it("documents every declared manifest permission in PRIVACY.md and THREAT_MODEL.md", () => {
    const permissions = (manifest as { permissions?: string[] }).permissions ?? [];
    expect(permissions.length).toBeGreaterThan(0);
    for (const permission of permissions) {
      expect(privacy, `docs/PRIVACY.md must document permission "${permission}"`).toContain(permission);
      expect(threatModel, `docs/THREAT_MODEL.md must document permission "${permission}"`).toContain(permission);
    }
  });

  it("does not contradict background.service_worker in shipped docs", () => {
    const hasServiceWorker = Boolean(
      (manifest as { background?: { service_worker?: string } }).background?.service_worker
    );
    if (!hasServiceWorker) return;
    const stalePhrases = [
      /no\s+background\s+service\s+worker/i,
      /no\s+service\s+worker/i,
      /should\s+not\s+have\s+a\s+service\s+worker/i
    ];
    for (const [name, content] of [
      ["docs/PRIVACY.md", privacy],
      ["docs/THREAT_MODEL.md", threatModel],
      ["docs/MANUAL_TEST.md", manualTest]
    ] as const) {
      for (const phrase of stalePhrases) {
        expect(content, `${name} contains contradictory phrase ${phrase}`).not.toMatch(phrase);
      }
    }
  });
});
