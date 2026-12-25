import { existsSync, readdirSync, readFileSync } from "node:fs";
import { builtinModules } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function walk(dir, results = []) {
  if (!existsSync(dir)) return results;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, results);
    else results.push(full);
  }
  return results;
}

function rel(filePath) {
  return path.relative(ROOT, filePath).replace(/\\/g, "/");
}

function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

function isAllowedPreloadSpecifier(specifier) {
  if (specifier === "zod" || specifier.startsWith("zod/")) return false;
  if (specifier.includes("shared/contracts")) {
    return /shared\/contracts\/ipc\/channels(?:\.(?:ts|js|mjs|cjs))?$/.test(specifier);
  }
  return true;
}

function isTypeOnlyNamedClause(clause) {
  const trimmed = clause.trim();
  if (/^type\b/.test(trimmed)) return true;
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    const inner = trimmed.slice(1, -1).trim();
    if (!inner) return true;
    return inner
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean)
      .every((part) => /^type\s+/.test(part));
  }
  return false;
}

const IMPORT_EXPORT_FROM = /\b(?:import|export)\s+([^;]+?)\s+from\s+["']([^"']+)["']/g;
const BARE_IMPORT = /\bimport\s+["']([^"']+)["']/g;
const DYNAMIC_IMPORT_OR_REQUIRE = /\b(?:import|require)\s*\(\s*["']([^"']+)["']\s*\)/g;

const NODE_BUILTINS = new Set(
  builtinModules.flatMap((m) => [m, m.replace(/^node:/, ""), `node:${m.replace(/^node:/, "")}`]),
);

function getScriptKind(filePath) {
  if (/\.tsx$/i.test(filePath)) return ts.ScriptKind.TSX;
  if (/\.(ts|mts|cts)$/i.test(filePath)) return ts.ScriptKind.TS;
  if (/\.jsx$/i.test(filePath)) return ts.ScriptKind.JSX;
  return ts.ScriptKind.JS;
}

function isElectronExpr(expr) {
  if (!expr) return false;
  if (ts.isStringLiteralLike(expr)) {
    return expr.text === "electron" || expr.text.startsWith("electron/");
  }
  if (ts.isTemplateExpression(expr)) {
    return expr.head.text === "electron/" || expr.head.text.startsWith("electron/");
  }
  return false;
}

function isTypeOnlyNamedBindings(bindings) {
  return (
    Boolean(bindings) &&
    (ts.isNamedImports(bindings) || ts.isNamedExports(bindings)) &&
    bindings.elements.length > 0 &&
    bindings.elements.every((el) => el.isTypeOnly)
  );
}

function unwrapCallee(expr) {
  let current = expr;
  while (true) {
    if (ts.isParenthesizedExpression(current)) {
      current = current.expression;
      continue;
    }
    if (ts.isBinaryExpression(current) && current.operatorToken.kind === ts.SyntaxKind.CommaToken) {
      current = current.right;
      continue;
    }
    return current;
  }
}

function isInsideFunctionNamed(node, fnName) {
  let cur = node.parent;
  while (cur) {
    if (ts.isFunctionDeclaration(cur) && cur.name?.text === fnName) return true;
    cur = cur.parent;
  }
  return false;
}

export function findElectronImportViolations(source, relPath) {
  const violations = [];
  const allowLazyInFunction = relPath === "src/backend/platform/adapters.ts";
  const sf = ts.createSourceFile(relPath, source, ts.ScriptTarget.Latest, true, getScriptKind(relPath));

  const visit = (node, fnDepth) => {
    if (ts.isImportDeclaration(node)) {
      const clause = node.importClause;
      const isTypeOnly =
        Boolean(clause?.isTypeOnly) || (!clause?.name && isTypeOnlyNamedBindings(clause?.namedBindings));
      if (!isTypeOnly && isElectronExpr(node.moduleSpecifier)) {
        violations.push(`${relPath} has runtime static "electron" import (prohibited in src/backend).`);
      }
      return;
    }
    if (ts.isExportDeclaration(node)) {
      const isTypeOnly = Boolean(node.isTypeOnly) || isTypeOnlyNamedBindings(node.exportClause);
      if (!isTypeOnly && isElectronExpr(node.moduleSpecifier)) {
        violations.push(`${relPath} has runtime "electron" re-export (prohibited in src/backend).`);
      }
      return;
    }
    if (ts.isImportEqualsDeclaration(node)) {
      if (
        !node.isTypeOnly &&
        ts.isExternalModuleReference(node.moduleReference) &&
        isElectronExpr(node.moduleReference.expression)
      ) {
        violations.push(`${relPath} has runtime "electron" import-equals (prohibited in src/backend).`);
      }
      return;
    }
    if (ts.isCallExpression(node)) {
      const callee = unwrapCallee(node.expression);
      const isRequire =
        (ts.isIdentifier(callee) && callee.text === "require") ||
        (ts.isPropertyAccessExpression(callee) && callee.name.text === "require");
      const isDynamicImport = callee.kind === ts.SyntaxKind.ImportKeyword;
      if ((isRequire || isDynamicImport) && isElectronExpr(node.arguments[0])) {
        if (!allowLazyInFunction) {
          violations.push(`${relPath} loads "electron" outside src/backend/platform/adapters.ts.`);
        } else if (fnDepth === 0) {
          violations.push(`${relPath} has top-level "electron" load (must be lazy inside a function body).`);
        }
      }
    }

    const nextDepth = ts.isFunctionLike(node) ? fnDepth + 1 : fnDepth;
    ts.forEachChild(node, (child) => visit(child, nextDepth));
  };

  visit(sf, 0);
  return violations;
}

export function findDisallowedBundleRequires(source, fileName = "server.cjs") {
  const disallowed = [];
  const sf = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);

  const visit = (node) => {
    if (ts.isCallExpression(node)) {
      const callee = unwrapCallee(node.expression);
      const arg0 = node.arguments[0];
      const isPlainRequire = ts.isIdentifier(callee) && callee.text === "require";
      const isPropRequire = ts.isPropertyAccessExpression(callee) && callee.name.text === "require";
      const isDynamicImport = callee.kind === ts.SyntaxKind.ImportKeyword;
      const isCreateRequire =
        (ts.isIdentifier(callee) && callee.text === "createRequire") ||
        (ts.isPropertyAccessExpression(callee) && callee.name.text === "createRequire");

      if (isPlainRequire) {
        if (arg0 && ts.isStringLiteralLike(arg0)) {
          const specifier = arg0.text;
          if (!NODE_BUILTINS.has(specifier) && specifier !== "electron" && specifier !== "./legacy-server.cjs") {
            disallowed.push(`require("${specifier}")`);
          }
        } else {
          // Allow only Express lib/view.js: var fn = require(mod).__express;
          const isExpressViewRequire =
            Boolean(arg0) &&
            ts.isIdentifier(arg0) &&
            arg0.text === "mod" &&
            ts.isPropertyAccessExpression(node.parent) &&
            node.parent.expression === node &&
            node.parent.name.text === "__express" &&
            isInsideFunctionNamed(node, "View");
          if (!isExpressViewRequire) {
            disallowed.push(`require(${arg0 ? arg0.getText(sf) : ""})`);
          }
        }
      } else if (isPropRequire) {
        disallowed.push(`${callee.getText(sf)}(${arg0 ? arg0.getText(sf) : ""})`);
      } else if (isDynamicImport) {
        disallowed.push(`import(${arg0 ? arg0.getText(sf) : ""})`);
      } else if (isCreateRequire) {
        // Allow only legacy-bridge.ts loadLegacyModuleGuarded: const reqFromPath = createRequire(__filename);
        const isLegacyBridgeCreateRequire =
          Boolean(arg0) &&
          ts.isIdentifier(arg0) &&
          arg0.text === "__filename" &&
          ts.isVariableDeclaration(node.parent) &&
          ts.isIdentifier(node.parent.name) &&
          node.parent.name.text === "reqFromPath" &&
          isInsideFunctionNamed(node, "loadLegacyModuleGuarded");
        if (!isLegacyBridgeCreateRequire) {
          disallowed.push(`${callee.getText(sf)}(${arg0 ? arg0.getText(sf) : ""})`);
        }
      }
    }
    ts.forEachChild(node, visit);
  };

  visit(sf);
  return disallowed;
}

const UI_STRING_ATTRS = new Set(["title", "placeholder", "aria-label", "alt", "aria-description"]);
const ALLOWED_UI_LITERALS = new Set(["CatCut", "MyCut"]);
const SEMVER_TAG_RE = /^v\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;
const NON_WORD_UI_RE = /^[\s\d\p{P}\p{S}]+$/u;

function isAllowedUiLiteral(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (ALLOWED_UI_LITERALS.has(trimmed)) return true;
  if (SEMVER_TAG_RE.test(trimmed)) return true;
  return NON_WORD_UI_RE.test(trimmed);
}

function unwrapStaticExpression(expr) {
  let current = expr;
  while (current) {
    if (
      ts.isParenthesizedExpression(current) ||
      ts.isAsExpression(current) ||
      ts.isSatisfiesExpression(current) ||
      ts.isTypeAssertionExpression(current)
    ) {
      current = current.expression;
      continue;
    }
    return current;
  }
  return null;
}

export function findHardcodedUiStrings(relPath, sourceText) {
  const violations = [];
  const sf = ts.createSourceFile(relPath, sourceText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

  const report = (node, kind, text) => {
    const trimmed = text.trim();
    if (isAllowedUiLiteral(trimmed)) return;
    const { line, character } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
    violations.push(`${relPath}:${line + 1}:${character + 1} hard-coded ${kind}: "${trimmed}"`);
  };

  const inspectUiExpression = (expr, kind) => {
    const inner = unwrapStaticExpression(expr);
    if (!inner) return;
    if (ts.isStringLiteralLike(inner)) {
      report(inner, kind, inner.text);
      return;
    }
    if (ts.isConditionalExpression(inner)) {
      inspectUiExpression(inner.whenTrue, kind);
      inspectUiExpression(inner.whenFalse, kind);
      return;
    }
    if (ts.isBinaryExpression(inner)) {
      const op = inner.operatorToken.kind;
      if (op === ts.SyntaxKind.AmpersandAmpersandToken) {
        inspectUiExpression(inner.right, kind);
      } else if (
        op === ts.SyntaxKind.BarBarToken ||
        op === ts.SyntaxKind.QuestionQuestionToken
      ) {
        inspectUiExpression(inner.left, kind);
        inspectUiExpression(inner.right, kind);
      }
    }
  };

  const visit = (node) => {
    if (ts.isJsxText(node)) {
      if (!node.containsOnlyTriviaWhiteSpaces) {
        report(node, "JSX text", node.text);
      }
      return;
    }

    if (
      ts.isJsxExpression(node) &&
      node.expression &&
      (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent))
    ) {
      inspectUiExpression(node.expression, "JSX expression");
    }

    if (ts.isJsxAttribute(node) && UI_STRING_ATTRS.has(node.name.getText(sf))) {
      const attrName = node.name.getText(sf);
      const init = node.initializer;
      if (init && ts.isStringLiteral(init)) {
        report(init, `attribute ${attrName}`, init.text);
      } else if (init && ts.isJsxExpression(init) && init.expression) {
        inspectUiExpression(init.expression, `attribute ${attrName}`);
      }
      return;
    }

    ts.forEachChild(node, visit);
  };

  visit(sf);
  return violations;
}

export function findShellTrueViolations(source, relPath) {
  const violations = [];
  const sf = ts.createSourceFile(relPath, source, ts.ScriptTarget.Latest, true, getScriptKind(relPath));
  const visit = (node) => {
    if (
      ts.isPropertyAssignment(node) &&
      (ts.isIdentifier(node.name) || ts.isStringLiteralLike(node.name)) &&
      node.name.text === "shell" &&
      unwrapStaticExpression(node.initializer)?.kind === ts.SyntaxKind.TrueKeyword
    ) {
      const { line, character } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
      violations.push(`${relPath}:${line + 1}:${character + 1} disallowed "shell: true" option (spawn without shell).`);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return violations;
}

const INLINE_ZOD_SCHEMA_METHODS = new Set(["object", "looseObject", "strictObject"]);

export function findInlineApiSchemaViolations(source, relPath) {
  const violations = [];
  const sf = ts.createSourceFile(relPath, source, ts.ScriptTarget.Latest, true, getScriptKind(relPath));
  const visit = (node) => {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      ts.isIdentifier(node.expression.expression) &&
      node.expression.expression.text === "z" &&
      INLINE_ZOD_SCHEMA_METHODS.has(node.expression.name.text)
    ) {
      const { line, character } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
      violations.push(
        `${relPath}:${line + 1}:${character + 1} inline z.${node.expression.name.text}(...) in src/renderer/src/api (move schema to src/shared/contracts/http/).`,
      );
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return violations;
}

function isApplyCommandCall(node) {
  if (!ts.isCallExpression(node)) return false;
  const callee = unwrapCallee(node.expression);
  return (
    ts.isPropertyAccessExpression(callee) &&
    callee.name.text === "applyCommand" &&
    ts.isIdentifier(unwrapCallee(callee.expression)) &&
    unwrapCallee(callee.expression).text === "editorStore"
  );
}

function isRafCall(node) {
  if (!ts.isCallExpression(node)) return false;
  const callee = unwrapCallee(node.expression);
  return (
    (ts.isIdentifier(callee) && callee.text === "requestAnimationFrame") ||
    (ts.isPropertyAccessExpression(callee) && callee.name.text === "requestAnimationFrame")
  );
}

export function findRafApplyCommandViolations(source, relPath) {
  const violations = [];
  const sf = ts.createSourceFile(relPath, source, ts.ScriptTarget.Latest, true, getScriptKind(relPath));
  const rafCallbackNames = new Set();

  const collectNamedCallbacks = (node) => {
    if (isRafCall(node)) {
      const arg0 = node.arguments[0] ? unwrapStaticExpression(node.arguments[0]) : null;
      if (arg0 && ts.isIdentifier(arg0)) rafCallbackNames.add(arg0.text);
    }
    ts.forEachChild(node, collectNamedCallbacks);
  };
  collectNamedCallbacks(sf);

  const visit = (node, insideRaf) => {
    if (insideRaf && isApplyCommandCall(node)) {
      const { line, character } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
      violations.push(
        `${relPath}:${line + 1}:${character + 1} editorStore.applyCommand(...) inside requestAnimationFrame callback (use editorStore.setState instead).`,
      );
    }
    if (isRafCall(node)) {
      const arg0 = node.arguments[0] ? unwrapStaticExpression(node.arguments[0]) : null;
      if (arg0 && (ts.isArrowFunction(arg0) || ts.isFunctionExpression(arg0))) {
        visit(arg0.body, true);
      } else if (arg0) {
        visit(arg0, insideRaf);
      }
      for (let i = 1; i < node.arguments.length; i++) visit(node.arguments[i], insideRaf);
      visit(node.expression, insideRaf);
      return;
    }
    let nextInside = insideRaf;
    if (ts.isFunctionDeclaration(node) && node.name && rafCallbackNames.has(node.name.text)) {
      nextInside = true;
    } else if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      rafCallbackNames.has(node.name.text) &&
      node.initializer
    ) {
      visit(node.initializer, true);
      return;
    }
    ts.forEachChild(node, (child) => visit(child, nextInside));
  };
  visit(sf, false);
  return violations;
}

const BACKEND_PATH_PROP_RE = /^(?:filePath|zipPath|savedPath|footageDraftsDir)$/;

function unwrapTypeAssertions(expr) {
  let cur = expr;
  while (
    cur &&
    (ts.isAsExpression(cur) || ts.isTypeAssertionExpression(cur) || ts.isNonNullExpression(cur) || ts.isParenthesizedExpression(cur))
  ) {
    cur = cur.expression;
  }
  return cur;
}

export function findUncanonicalizedPathStartsWithViolations(source, relPath) {
  const violations = [];
  const sf = ts.createSourceFile(relPath, source, ts.ScriptTarget.Latest, true, getScriptKind(relPath));
  const visit = (node) => {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.name.text === "startsWith" &&
      node.arguments.length >= 1
    ) {
      const receiver = unwrapTypeAssertions(node.expression.expression);
      const propName =
        receiver && ts.isPropertyAccessExpression(receiver)
          ? receiver.name.text
          : receiver && ts.isIdentifier(receiver)
            ? receiver.text
            : "";
      if (BACKEND_PATH_PROP_RE.test(propName)) {
        const argText = node.arguments[0].getText(sf);
        if (!/(?:realpathSync|resolveCanonicalPath|canonical)/i.test(argText)) {
          const { line, character } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
          violations.push(
            `${relPath}:${line + 1}:${character + 1} ${propName}.startsWith(${argText}) without realpathSync.native/canonicalization (breaks on Windows 8.3 short paths like RUNNER~1).`,
          );
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return violations;
}

export function findAdr0014PackageViolations(pkg) {
  const violations = [];
  const allDeps = { ...pkg?.dependencies, ...pkg?.devDependencies };
  if (Object.hasOwn(allDeps, "radix-ui")) {
    violations.push('package.json must not use umbrella "radix-ui" (install individual @radix-ui/react-* packages per ADR 0014).');
  }
  if (Object.hasOwn(allDeps, "@radix-ui/react-scroll-area")) {
    violations.push('package.json must not include "@radix-ui/react-scroll-area" (use native CSS scrollbars per ADR 0014).');
  }
  if (Object.hasOwn(allDeps, "react-resizable-panels")) {
    const spec = String(allDeps["react-resizable-panels"] ?? "").trim();
    const match = /^(?:[~^=<>]*\s*)?(\d+)\./.exec(spec);
    if (!match || Number(match[1]) >= 3) {
      violations.push(`package.json react-resizable-panels ("${spec}") must stay on 2.x per ADR 0014.`);
    }
  }
  return violations;
}

const RENDERER_GLOBAL_RECEIVERS = new Set(["window", "globalThis", "self"]);

function isNonReferenceIdentifierParent(node, parent) {
  if (!parent) return false;
  if (ts.isPropertyAccessExpression(parent) && parent.name === node) return true;
  if (
    (ts.isPropertyAssignment(parent) ||
      ts.isPropertySignature(parent) ||
      ts.isMethodDeclaration(parent) ||
      ts.isMethodSignature(parent) ||
      ts.isGetAccessorDeclaration(parent) ||
      ts.isSetAccessorDeclaration(parent)) &&
    parent.name === node
  ) {
    return true;
  }
  if (
    (ts.isParameter(parent) ||
      ts.isVariableDeclaration(parent) ||
      ts.isBindingElement(parent) ||
      ts.isFunctionDeclaration(parent) ||
      ts.isInterfaceDeclaration(parent) ||
      ts.isTypeAliasDeclaration(parent)) &&
    parent.name === node
  ) {
    return true;
  }
  if (ts.isQualifiedName(parent) && parent.right === node) return true;
  if (ts.isTypeReferenceNode(parent) && parent.typeName === node) return true;
  return false;
}

export function findRendererLocalStorageViolations(source, relPath) {
  const violations = [];
  const sf = ts.createSourceFile(relPath, source, ts.ScriptTarget.Latest, true, getScriptKind(relPath));
  const pushViolation = (node) => {
    const { line, character } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
    violations.push(
      `${relPath}:${line + 1}:${character + 1} disallowed localStorage access in renderer (ADR 0009/0014: persist UI preferences in server_config.json).`,
    );
  };
  const visit = (node) => {
    if (ts.isIdentifier(node) && node.text === "localStorage" && !isNonReferenceIdentifierParent(node, node.parent)) {
      pushViolation(node);
    } else if (ts.isPropertyAccessExpression(node) && node.name.text === "localStorage") {
      const recv = unwrapTypeAssertions(node.expression);
      if (recv && ts.isIdentifier(recv) && RENDERER_GLOBAL_RECEIVERS.has(recv.text)) {
        pushViolation(node);
      }
    } else if (ts.isElementAccessExpression(node)) {
      const recv = unwrapTypeAssertions(node.expression);
      const arg = node.argumentExpression ? unwrapStaticExpression(node.argumentExpression) : null;
      if (
        recv &&
        ts.isIdentifier(recv) &&
        RENDERER_GLOBAL_RECEIVERS.has(recv.text) &&
        arg &&
        ts.isStringLiteralLike(arg) &&
        arg.text === "localStorage"
      ) {
        pushViolation(node);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return violations;
}

function runChecks() {
  const errors = [];

  // 1. Root package.json invariants (ADR 0004)
  const pkg = JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8"));
  if (pkg.type === "module") {
    errors.push("package.json must not set \"type\": \"module\" (sandboxed preload must remain CJS).");
  }
  if (pkg.dependencies && Object.keys(pkg.dependencies).length > 0) {
    errors.push("package.json must not have runtime \"dependencies\" (ADR 0004: zero node_modules shipped).");
  }
  for (const scriptName of ["native:fetch", "dev", "build", "typecheck", "test", "test:e2e", "lint", "verify"]) {
    if (!pkg.scripts?.[scriptName]) {
      errors.push(`package.json is missing required script "${scriptName}".`);
    }
  }

  // 2. src/shared/contracts/** must remain pure TS + Zod (no Node built-ins or Electron)
  const NODE_OR_ELECTRON_IMPORT =
    /(?:from\s+["'](?:electron|node:[^"']+|fs|path|os|net|http|https|crypto|child_process|stream|url|util|zlib)["']|require\(\s*["'](?:electron|node:[^"']+|fs|path|os|net|http|https|crypto|child_process|stream|url|util|zlib)["']\s*\))/;
  for (const file of walk(path.join(ROOT, "src", "shared", "contracts"))) {
    if (!/\.(ts|tsx|js|mjs|cjs)$/.test(file)) continue;
    const text = readFileSync(file, "utf8");
    if (NODE_OR_ELECTRON_IMPORT.test(text)) {
      errors.push(`${rel(file)} imports Node built-in or Electron (prohibited in src/shared/contracts).`);
    }
  }

  // 3. No private local machine paths or personal proxy domains in root *.md, tests/**, or docs/**
  const PRIVATE_USER_PATH =
    /[A-Z]:(?:\\+|\/)Users(?:\\+|\/)(?!(?:FakeUser|test)(?![A-Za-z0-9._-]))[A-Za-z0-9._-]+/i;
  const rootMarkdownFiles = readdirSync(ROOT, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
    .map((entry) => path.join(ROOT, entry.name));
  const filesToScan = [
    ...rootMarkdownFiles,
    ...walk(path.join(ROOT, "tests")),
    ...walk(path.join(ROOT, "docs")),
  ];
  for (const file of filesToScan) {
    if (!/\.(ts|tsx|js|mjs|cjs|json|md)$/.test(file)) continue;
    const text = readFileSync(file, "utf8");
    if (PRIVATE_USER_PATH.test(text)) {
      errors.push(`${rel(file)} contains a machine-specific user path (C:\\Users\\...).`);
    }
    if (/local\.adguard\.org/i.test(text)) {
      errors.push(`${rel(file)} contains personal machine domain "local.adguard.org".`);
    }
  }

  // 4. native-assets.manifest.json must have non-null 64-hex sha256 on every asset & file
  const manifest = JSON.parse(readFileSync(path.join(ROOT, "native-assets.manifest.json"), "utf8"));
  const HEX64 = /^[a-f0-9]{64}$/i;
  for (const [id, asset] of Object.entries(manifest.assets || {})) {
    if (!HEX64.test(String(asset.sha256 || ""))) {
      errors.push(`native-assets.manifest.json asset "${id}" has invalid or null sha256.`);
    }
    for (const f of asset.files || []) {
      if (!HEX64.test(String(f.sha256 || ""))) {
        errors.push(`native-assets.manifest.json file "${id}/${f.name}" has invalid or null sha256.`);
      }
    }
  }

  // 5. src/preload/** must not pull Zod or the shared/contracts barrel into runtime bundle
  for (const file of walk(path.join(ROOT, "src", "preload"))) {
    if (!/\.(ts|tsx|js|mjs|cjs)$/.test(file) || /\.d\.(ts|mts|cts)$/.test(file)) continue;
    const text = stripComments(readFileSync(file, "utf8"));
    for (const match of text.matchAll(IMPORT_EXPORT_FROM)) {
      const clause = match[1];
      const specifier = match[2];
      if (!isAllowedPreloadSpecifier(specifier) && !isTypeOnlyNamedClause(clause)) {
        errors.push(`${rel(file)} has runtime import/export from "${specifier}" (use import type or shared/contracts/ipc/channels).`);
      }
    }
    for (const match of text.matchAll(BARE_IMPORT)) {
      const specifier = match[1];
      if (!isAllowedPreloadSpecifier(specifier)) {
        errors.push(`${rel(file)} has bare side-effect import "${specifier}" (prohibited in src/preload).`);
      }
    }
    for (const match of text.matchAll(DYNAMIC_IMPORT_OR_REQUIRE)) {
      const specifier = match[1];
      if (!isAllowedPreloadSpecifier(specifier)) {
        errors.push(`${rel(file)} loads "${specifier}" at runtime (prohibited in src/preload).`);
      }
    }
  }

  // 6. src/backend/** must ban top-level electron imports (lazy require/import allowed only inside function body of platform/adapters.ts)
  const LEGACY_BACKEND_FILES = new Set([
    "src/backend/server.cjs",
    "src/backend/server.deob.cjs",
  ]);
  for (const file of walk(path.join(ROOT, "src", "backend"))) {
    const relPath = rel(file);
    if (LEGACY_BACKEND_FILES.has(relPath)) continue;
    if (!/\.(ts|tsx|js|mjs|cjs)$/.test(file) || /\.d\.(ts|mts|cts)$/.test(file)) continue;
    errors.push(...findElectronImportViolations(readFileSync(file, "utf8"), relPath));
  }

  // 7. Compiled out/backend/server.cjs must not leak third-party npm require/import/createRequire calls
  const BUILT_BACKEND = path.join(ROOT, "out", "backend", "server.cjs");
  if (existsSync(BUILT_BACKEND)) {
    for (const bad of findDisallowedBundleRequires(readFileSync(BUILT_BACKEND, "utf8"))) {
      errors.push(`out/backend/server.cjs contains disallowed ${bad}.`);
    }
  }

  // 8. src/renderer/src/**/*.tsx must not contain hard-coded UI strings outside minimal allowlist
  for (const file of walk(path.join(ROOT, "src", "renderer", "src"))) {
    if (!/\.tsx$/i.test(file)) continue;
    errors.push(...findHardcodedUiStrings(rel(file), readFileSync(file, "utf8")));
  }

  // 9. Ban "shell: true" in active src/backend/** and src/main/**
  for (const dir of [path.join(ROOT, "src", "backend"), path.join(ROOT, "src", "main")]) {
    for (const file of walk(dir)) {
      const relPath = rel(file);
      if (LEGACY_BACKEND_FILES.has(relPath) || relPath === "src/main/main.cjs") continue;
      if (!/\.(ts|tsx|js|mjs|cjs)$/.test(file) || /\.d\.(ts|mts|cts)$/.test(file)) continue;
      errors.push(...findShellTrueViolations(readFileSync(file, "utf8"), relPath));
    }
  }

  // 10. Ban inline z.object/z.looseObject/z.strictObject schemas inside src/renderer/src/api/**
  for (const file of walk(path.join(ROOT, "src", "renderer", "src", "api"))) {
    if (!/\.(ts|tsx|js|mjs|cjs)$/.test(file) || /\.d\.(ts|mts|cts)$/.test(file)) continue;
    errors.push(...findInlineApiSchemaViolations(readFileSync(file, "utf8"), rel(file)));
  }

  // 11. Ban editorStore.applyCommand inside requestAnimationFrame callbacks under player/**
  for (const file of walk(path.join(ROOT, "src", "renderer", "src", "features", "editor", "player"))) {
    if (!/\.(ts|tsx)$/.test(file) || file.endsWith(".d.ts")) continue;
    errors.push(...findRafApplyCommandViolations(readFileSync(file, "utf8"), rel(file)));
  }

  // 12. Require realpathSync.native / canonicalization when comparing backend output paths with startsWith in tests/backend/**
  for (const file of walk(path.join(ROOT, "tests", "backend"))) {
    if (!file.endsWith(".ts")) continue;
    errors.push(...findUncanonicalizedPathStartsWithViolations(readFileSync(file, "utf8"), rel(file)));
  }

  // 13. Enforce ADR 0014 package constraints, no ui/index barrel, and zero runtime localStorage in renderer
  errors.push(...findAdr0014PackageViolations(pkg));
  for (const barrelName of ["index.ts", "index.tsx"]) {
    if (existsSync(path.join(ROOT, "src", "renderer", "src", "ui", barrelName))) {
      errors.push(`src/renderer/src/ui/${barrelName} barrel file is prohibited (ADR 0014: import primitives directly to protect bundle budgets).`);
    }
  }
  for (const file of walk(path.join(ROOT, "src", "renderer", "src"))) {
    if (!/\.(ts|tsx)$/.test(file) || file.endsWith(".d.ts")) continue;
    errors.push(...findRendererLocalStorageViolations(readFileSync(file, "utf8"), rel(file)));
  }

  if (errors.length > 0) {
    console.error("[check-invariants] Failed:");
    for (const err of errors) console.error(`  - ${err}`);
    process.exit(1);
  }

  console.log("[check-invariants] All repo invariants passed.");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runChecks();
}
