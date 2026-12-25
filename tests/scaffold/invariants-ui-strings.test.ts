import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  findAdr0014PackageViolations as findAdr0014PackageViolationsUntyped,
  findHardcodedUiStrings as findHardcodedUiStringsUntyped,
  findInlineApiSchemaViolations as findInlineApiSchemaViolationsUntyped,
  findRafApplyCommandViolations as findRafApplyCommandViolationsUntyped,
  findRendererLocalStorageViolations as findRendererLocalStorageViolationsUntyped,
  findShellTrueViolations as findShellTrueViolationsUntyped,
  findUncanonicalizedPathStartsWithViolations as findUncanonicalizedPathStartsWithViolationsUntyped,
  // @ts-expect-error TS7016: untyped .mjs script
} from "../../scripts/check-invariants.mjs";

const findAdr0014PackageViolations = findAdr0014PackageViolationsUntyped as (
  pkg: Record<string, unknown>,
) => string[];
const findHardcodedUiStrings = findHardcodedUiStringsUntyped as (
  filePath: string,
  sourceText: string,
) => string[];
const findShellTrueViolations = findShellTrueViolationsUntyped as (
  sourceText: string,
  relPath: string,
) => string[];
const findInlineApiSchemaViolations = findInlineApiSchemaViolationsUntyped as (
  sourceText: string,
  relPath: string,
) => string[];
const findRafApplyCommandViolations = findRafApplyCommandViolationsUntyped as (
  sourceText: string,
  relPath: string,
) => string[];
const findRendererLocalStorageViolations = findRendererLocalStorageViolationsUntyped as (
  sourceText: string,
  relPath: string,
) => string[];
const findUncanonicalizedPathStartsWithViolations = findUncanonicalizedPathStartsWithViolationsUntyped as (
  sourceText: string,
  relPath: string,
) => string[];

const ROOT = path.resolve(__dirname, "../..");

function collectTsxFiles(dir: string, results: string[] = []): string[] {
  if (!existsSync(dir)) return results;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectTsxFiles(full, results);
    else if (entry.name.endsWith(".tsx")) results.push(full);
  }
  return results;
}

describe("AST hard-coded UI string guard", () => {
  it("flags hard-coded JSX text and static title/placeholder/aria-label/alt/aria-description attributes", () => {
    const sample = `
      export function Demo() {
        return (
          <div className="box" data-testid="demo-box" id="main" role="region" aria-description="Extra hint">
            <button aria-label="Close modal" title={"Save changes"}>Save</button>
            <img alt="User avatar" />
            <input placeholder={\`Search projects...\`} />
            <span>Dự án mới</span>
            <p title={("Rename" as const)}>{"..."}</p>
          </div>
        );
      }
    `;
    const violations = findHardcodedUiStrings("src/renderer/src/Demo.tsx", sample);
    expect(violations).toHaveLength(8);
    expect(violations.some((v) => v.includes("Close modal"))).toBe(true);
    expect(violations.some((v) => v.includes("Save changes"))).toBe(true);
    expect(violations.some((v) => v.includes("Save"))).toBe(true);
    expect(violations.some((v) => v.includes("Search projects..."))).toBe(true);
    expect(violations.some((v) => v.includes("Dự án mới"))).toBe(true);
    expect(violations.some((v) => v.includes("Rename"))).toBe(true);
    expect(violations.some((v) => v.includes('attribute alt: "User avatar"'))).toBe(true);
    expect(violations.some((v) => v.includes('attribute aria-description: "Extra hint"'))).toBe(true);
  });

  it("flags hard-coded strings inside JSX child expressions and conditional/binary branches", () => {
    const sample = `
      export function Demo({ ok, label }: { ok: boolean; label: string }) {
        return (
          <>
            <button>{"Save"}</button>
            <span>{\`Save\`}</span>
            <p>{("Save" as const)}</p>
            <span>{ok ? "Save" : "Cancel"}</span>
            <div title={ok ? "Save" : "Cancel"} />
            <span>{ok && "Confirm"}</span>
            <span>{label ?? "Untitled"}</span>
            <span>{"..."}</span>
            <span>{"CatCut"}</span>
          </>
        );
      }
    `;
    const violations = findHardcodedUiStrings("src/renderer/src/Demo.tsx", sample);
    expect(violations).toHaveLength(9);
    expect(violations.some((v) => v.includes('attribute title: "Save"'))).toBe(true);
    expect(violations.some((v) => v.includes('attribute title: "Cancel"'))).toBe(true);
    expect(violations.some((v) => v.includes('"Confirm"'))).toBe(true);
    expect(violations.some((v) => v.includes('"Untitled"'))).toBe(true);
    expect(violations.some((v) => v.includes("..."))).toBe(false);
    expect(violations.some((v) => v.includes("CatCut"))).toBe(false);
  });

  it("allows brand, semver tag, pure punctuation/symbols/digits/whitespace, i18n calls, and non-UI attributes", () => {
    const sample = `
      export function Demo({ t, label }: { t: (k: string) => string; label: string }) {
        return (
          <div className="header-bar" data-testid="brand" aria-label={t("header.close")}>
            <span>CatCut</span>
            <span>{"CatCut"}</span>
            <span>v1.0.3</span>
            <span>...</span>
            <span>{"..."}</span>
            <span>×</span>
            <span>16:9</span>
            <span>100%</span>
            <input placeholder={t("projects.searchPlaceholder")} title={label} />
            <span aria-label="   ">{" "}</span>
          </div>
        );
      }
    `;
    expect(findHardcodedUiStrings("src/renderer/src/Demo.tsx", sample)).toEqual([]);
  });

  it("passes cleanly on all current src/renderer/src/**/*.tsx files", () => {
    const tsxFiles = collectTsxFiles(path.join(ROOT, "src", "renderer", "src"));
    expect(tsxFiles.length).toBeGreaterThan(0);
    for (const file of tsxFiles) {
      const rel = path.relative(ROOT, file).replace(/\\/g, "/");
      const content = readFileSync(file, "utf8");
      expect(findHardcodedUiStrings(rel, content), rel).toEqual([]);
    }
  });
});

describe("Retro AST invariants", () => {
  it("flags shell: true in active backend/main code", () => {
    const bad = `spawn("ffmpeg", args, { shell: true, windowsHide: true });`;
    const good = `spawn("ffmpeg", args, { shell: false, windowsHide: true });`;
    expect(findShellTrueViolations(bad, "src/backend/demo.ts")).toHaveLength(1);
    expect(findShellTrueViolations(good, "src/backend/demo.ts")).toEqual([]);
  });

  it("flags inline Zod object schemas in src/renderer/src/api", () => {
    const bad = `const Resp = z.looseObject({ ok: z.boolean() }); const S = z.object({}); const T = z.strictObject({});`;
    const good = `import { StickerUploadResponseSchema } from "../../../shared/contracts/http/schemas";`;
    expect(findInlineApiSchemaViolations(bad, "src/renderer/src/api/client.ts")).toHaveLength(3);
    expect(findInlineApiSchemaViolations(good, "src/renderer/src/api/client.ts")).toEqual([]);
  });

  it("flags editorStore.applyCommand inside inline and named requestAnimationFrame callbacks", () => {
    const badInline = `requestAnimationFrame(() => { editorStore.applyCommand((c) => c); });`;
    const badNamed = `const tick = () => { editorStore.applyCommand((c) => c); }; requestAnimationFrame(tick);`;
    const good = `const tick = () => { editorStore.setState((c) => c); }; requestAnimationFrame(tick);`;
    expect(findRafApplyCommandViolations(badInline, "src/renderer/src/features/editor/player/EditorPlayer.tsx")).toHaveLength(1);
    expect(findRafApplyCommandViolations(badNamed, "src/renderer/src/features/editor/player/EditorPlayer.tsx")).toHaveLength(1);
    expect(findRafApplyCommandViolations(good, "src/renderer/src/features/editor/player/EditorPlayer.tsx")).toEqual([]);
  });

  it("flags uncanonicalized startsWith on backend path properties in tests/backend", () => {
    const bad = `expect(noMediaJson.zipPath.startsWith(customOutDir)).toBe(true);`;
    const good = `expect(noMediaJson.zipPath.startsWith(fs.realpathSync.native(customOutDir))).toBe(true);`;
    expect(findUncanonicalizedPathStartsWithViolations(bad, "tests/backend/demo.test.ts")).toHaveLength(1);
    expect(findUncanonicalizedPathStartsWithViolations(good, "tests/backend/demo.test.ts")).toEqual([]);
  });

  it("flags disallowed ADR 0014 packages (radix-ui umbrella, scroll-area, react-resizable-panels >= 3)", () => {
    const badPkg = {
      devDependencies: {
        "radix-ui": "^1.0.0",
        "@radix-ui/react-scroll-area": "^1.2.0",
        "react-resizable-panels": "^4.28.1",
      },
    };
    const latestPkg = { devDependencies: { "react-resizable-panels": "latest" } };
    const goodPkg = {
      devDependencies: {
        "@radix-ui/react-dialog": "^1.1.0",
        "react-resizable-panels": "^2.1.7",
      },
    };
    expect(findAdr0014PackageViolations(badPkg)).toHaveLength(3);
    expect(findAdr0014PackageViolations(latestPkg)).toHaveLength(1);
    expect(findAdr0014PackageViolations(goodPkg)).toEqual([]);
  });

  it("flags runtime localStorage access in renderer while ignoring comments and object keys", () => {
    expect(findRendererLocalStorageViolations(`localStorage.getItem("k");`, "src/renderer/src/demo.ts")).toHaveLength(1);
    expect(
      findRendererLocalStorageViolations(`window.localStorage.setItem("k", "v");`, "src/renderer/src/demo.ts"),
    ).toHaveLength(1);
    expect(
      findRendererLocalStorageViolations(`globalThis["localStorage"];`, "src/renderer/src/demo.ts"),
    ).toHaveLength(1);
    const good = `// main clears localStorage\nconst cfg = { localStorage: false }; export const x = cfg.localStorage;`;
    expect(findRendererLocalStorageViolations(good, "src/renderer/src/demo.ts")).toEqual([]);
  });
});
