import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const require = createRequire(path.join(root, "package.json"));
const ts = require("typescript");
const candidates = ["", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".json", ".css", "/index.ts", "/index.tsx", "/index.js"];

function filesBelow(dir) {
  const output = [];
  if (!fs.existsSync(dir)) return output;
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, item.name);
    if (item.isDirectory()) output.push(...filesBelow(full));
    else if (/\.(?:ts|tsx|js|jsx|mjs|css)$/.test(item.name)) output.push(full);
  }
  return output;
}
function resolveLocal(base) {
  for (const suffix of candidates) {
    const candidate = `${base}${suffix}`;
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  }
  return null;
}
function packageName(specifier) {
  const parts = specifier.split("/");
  return specifier.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
}

const reports = [];
for (const name of ["Matjark", "Matjark-Control", "Matjark-Driver"]) {
  const project = name === "Matjark" ? root : path.join(root, name);
  const pkg = JSON.parse(fs.readFileSync(path.join(project, "package.json"), "utf8"));
  const declared = new Set([...Object.keys(pkg.dependencies), ...Object.keys(pkg.devDependencies)]);
  const missing = [];
  const outside = [];
  const undeclared = new Set();
  const sources = filesBelow(path.join(project, "src"));
  for (const file of sources) {
    const relative = path.relative(project, file);
    const text = fs.readFileSync(file, "utf8");
    if (text.includes("D:\\Matjark") || text.includes("D:/Matjark")) outside.push(`${relative}: absolute source workspace path`);
    if (file.endsWith(".css")) {
      for (const match of text.matchAll(/@import\s+["']([^"']+)["']/g)) {
        const specifier = match[1];
        if (specifier.startsWith(".") || specifier.startsWith("/")) {
          if (!resolveLocal(path.resolve(path.dirname(file), specifier))) missing.push(`${relative} -> ${specifier}`);
        } else if (!declared.has(packageName(specifier))) undeclared.add(packageName(specifier));
      }
      continue;
    }
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const imports = [];
    function visit(node) {
      if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) imports.push(node.moduleSpecifier.text);
      if (ts.isCallExpression(node) && node.arguments.length === 1 && ts.isStringLiteral(node.arguments[0]) && (node.expression.kind === ts.SyntaxKind.ImportKeyword || node.expression.getText(source) === "require")) imports.push(node.arguments[0].text);
      ts.forEachChild(node, visit);
    }
    visit(source);
    for (const specifier of imports) {
      if (specifier.startsWith("@/")) {
        if (!resolveLocal(path.join(project, "src", specifier.slice(2)))) missing.push(`${relative} -> ${specifier}`);
      } else if (specifier.startsWith("./") || specifier.startsWith("../")) {
        const resolved = resolveLocal(path.resolve(path.dirname(file), specifier));
        if (!resolved) missing.push(`${relative} -> ${specifier}`);
        else if (!resolved.startsWith(`${project}${path.sep}`)) outside.push(`${relative} -> ${specifier}`);
      } else if (!specifier.startsWith("node:") && !["fs", "path", "crypto", "util", "url", "stream", "buffer", "events", "zlib", "os", "assert", "http", "https", "timers", "child_process", "worker_threads", "async_hooks", "perf_hooks", "string_decoder", "module", "process", "console", "querystring", "net", "tls", "dns", "readline", "tty", "vm", "v8", "constants", "punycode", "inspector", "diagnostics_channel", "trace_events", "test", "test/reporters", "sqlite", "sea", "wasi"].includes(specifier)) {
        const pkgName = packageName(specifier);
        if (!declared.has(pkgName) && !["server-only", "client-only"].includes(pkgName)) undeclared.add(pkgName);
      }
    }
  }
  reports.push({ project: name, sourceFileCount: sources.length, missingImports: missing, importsOutsideProject: outside, undeclaredPackages: [...undeclared].sort() });
}
for (const report of reports) console.log(JSON.stringify(report));
if (reports.some((report) => report.missingImports.length || report.importsOutsideProject.length || report.undeclaredPackages.length)) process.exitCode = 1;
