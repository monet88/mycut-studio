import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error TS7016: untyped .mjs script
import { generateReleaseManifest as generateReleaseManifestUntyped } from "../../scripts/generate-release-manifest.mjs";
import { UpdateManifestSchema } from "../../src/shared/contracts";
import { createTempDirManager } from "../helpers/temp-dir";

const generateReleaseManifest = generateReleaseManifestUntyped as (opts?: {
  releaseDir?: string;
  version?: string;
  baseUrl?: string;
  channel?: string;
  minAppVersion?: string;
  releaseDate?: string;
}) => Promise<{
  sumsPath: string;
  versionJsonPath: string;
  manifest: Record<string, unknown>;
}>;

const { makeTempDir, cleanupTempDirs } = createTempDirManager("catcut-release-manifest-");

describe("generateReleaseManifest", () => {
  it("writes SHA256SUMS.txt and schema-valid version.json matching exact artifact bytes", async () => {
    const releaseDir = makeTempDir();
    try {
      const setupBytes = Buffer.from("MZ-fake-nsis-installer-payload");
      const zipBytes = Buffer.from("PK-fake-zip-archive-payload");
      const setupName = "CatCut-Setup-1.0.3.exe";
      const zipName = "CatCut-1.0.3-win.zip";

      writeFileSync(path.join(releaseDir, setupName), setupBytes);
      writeFileSync(path.join(releaseDir, zipName), zipBytes);

      const expectedSetupHash = createHash("sha256").update(setupBytes).digest("hex");
      const expectedZipHash = createHash("sha256").update(zipBytes).digest("hex");

      const { sumsPath, versionJsonPath, manifest } = await generateReleaseManifest({
        releaseDir,
        version: "1.0.3",
        baseUrl: "https://cdn.example.test/catcut/",
      });
      expect(path.basename(versionJsonPath)).toBe("version.json");

      const sumsText = readFileSync(sumsPath, "utf8").trim().split(/\r?\n/);
      expect(sumsText).toEqual([
        `${expectedZipHash}  ${zipName}`,
        `${expectedSetupHash}  ${setupName}`,
      ]);

      const parsed = UpdateManifestSchema.parse(JSON.parse(readFileSync(versionJsonPath, "utf8")));
      expect(parsed).toMatchObject({
        version: "1.0.3",
        minAppVersion: "1.0.3",
        type: "full",
        channel: "stable",
        bundleUrl: `https://cdn.example.test/catcut/${zipName}`,
        bundleSize: zipBytes.length,
        sha256: expectedZipHash,
        fullInstallerUrl: `https://cdn.example.test/catcut/${setupName}`,
        installerSize: setupBytes.length,
        installerSha256: expectedSetupHash,
      });
      expect(manifest.sha256).toBe(expectedZipHash);
      expect(manifest.installerSha256).toBe(expectedSetupHash);

      const betaResult = await generateReleaseManifest({
        releaseDir,
        version: "1.0.3",
        channel: "beta",
        baseUrl: "https://cdn.example.test/catcut",
      });
      expect(path.basename(betaResult.versionJsonPath)).toBe("version-beta.json");
    } finally {
      cleanupTempDirs();
    }
  });

  it("fails cleanly when release artifacts are missing", async () => {
    const releaseDir = makeTempDir();
    try {
      await expect(generateReleaseManifest({ releaseDir, version: "1.0.3" })).rejects.toThrow(/Missing release artifact/i);
    } finally {
      cleanupTempDirs();
    }
  });
});
