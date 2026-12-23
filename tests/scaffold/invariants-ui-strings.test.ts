import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error TS7016: untyped .mjs script
import { findHardcodedUiStrings as findHardcodedUiStringsUntyped } from "../../scripts/check-invariants.mjs";

const findHardcodedUiStrings = findHardcodedUiStringsUntyped as (
  filePath: string,
  sourceText: string,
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
