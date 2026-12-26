import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const root = process.cwd();
const src = path.join(root, "src");
const extensions = [".tsx", ".ts", ".jsx", ".js", ".mjs", ".cjs", ".json", ".css"];

function walk(directory) {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const absolute = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(absolute) : [absolute];
  });
}

function appTree(relativeDirectory) {
  return walk(path.join(src, "app", relativeDirectory)).filter(file => /\.(tsx?|jsx?)$/.test(file));
}

function packageName(specifier) {
  if (specifier.startsWith("node:")) return null;
  if (specifier.startsWith("next/")) return "next";
  return specifier.startsWith("@") ? specifier.split("/").slice(0, 2).join("/") : specifier.split("/")[0];
}

function resolveLocal(specifier, fromFile) {
  const base = specifier.startsWith("@/")
    ? path.join(src, specifier.slice(2))
    : specifier.startsWith(".") ? path.resolve(path.dirname(fromFile), specifier) : null;
  if (!base) return null;
  const candidates = [base, ...extensions.map(extension => base + extension), ...extensions.map(extension => path.join(base, "index" + extension))];
  return candidates.find(candidate => fs.existsSync(candidate) && fs.statSync(candidate).isFile()) ?? null;
}

function dependencyGraph(entries) {
  const files = new Set();
  const packages = new Set();
  const unresolved = new Set();
  const queue = [...entries];
  while (queue.length) {
    const file = queue.pop();
    if (!file || files.has(file) || !fs.existsSync(file)) continue;
    files.add(file);
    const source = fs.readFileSync(file, "utf8");
    if (path.extname(file) === ".css") {
      for (const match of source.matchAll(/@import\s+["']([^"']+)["']/g)) {
        const dependency = resolveLocal(match[1], file);
        if (dependency) queue.push(dependency);
        else packages.add(packageName(match[1]));
      }
      for (const match of source.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) {
        if (match[1].startsWith(".") || match[1].startsWith("/")) {
          const dependency = resolveLocal(match[1], file) ?? resolveLocal(match[1].replace(/^\//, ""), file);
          if (dependency) queue.push(dependency);
        }
      }
      continue;
    }
    const script = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true,
      file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    function add(specifierNode) {
      if (!specifierNode || !ts.isStringLiteral(specifierNode)) return;
      const specifier = specifierNode.text;
      if (specifier.startsWith("@/") || specifier.startsWith("./") || specifier.startsWith("../")) {
        const dependency = resolveLocal(specifier, file);
        if (dependency) queue.push(dependency);
        else unresolved.add(path.relative(root, file) + " -> " + specifier);
      } else {
        const dependency = packageName(specifier);
        if (dependency) packages.add(dependency);
      }
    }
    function visit(node) {
      if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) add(node.moduleSpecifier);
      if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword
        || (ts.isIdentifier(node.expression) && node.expression.text === "require"))) add(node.arguments[0]);
      ts.forEachChild(node, visit);
    }
    visit(script);
  }
  return {
    files: [...files].map(file => path.relative(root, file).replaceAll("\\", "/")).sort(),
    packages: [...packages].filter(Boolean).sort(),
    unresolved: [...unresolved].sort(),
  };
}

const appFile = relative => path.join(src, "app", relative);
const sharedAuth = ["login/page.tsx", "forgot-password/page.tsx", "reset-password/page.tsx", "auth/callback/route.ts"].map(appFile);
const rootShared = ["actions.ts", "error.tsx", "loading.tsx", "not-found.tsx", "globals.css", "manifest.ts"].map(appFile).filter(file => fs.existsSync(file));
const controlEntries = [
  ...appTree("admin"), ...appTree("merchant"), ...sharedAuth,
  appFile("account/page.tsx"), appFile("account/profile/page.tsx"), appFile("account/update-password/page.tsx"),
  appFile("account/merchant-application/page.tsx"), appFile("become-merchant/page.tsx"), ...rootShared,
];
for (const segment of ["admin", "merchant", "media", "maps", "invoices", "payments", "push", "notifications", "products", "product-images", "orders", "support", "used-market"]) {
  controlEntries.push(...walk(appFile("api/" + segment)).filter(file => /\.(tsx?|jsx?)$/.test(file)));
}
const driverEntries = [...appTree("driver"), ...sharedAuth, appFile("register/page.tsx"), appFile("account/update-password/page.tsx"), ...rootShared];
for (const segment of ["drivers", "maps", "media", "orders", "push"]) {
  driverEntries.push(...walk(appFile("api/" + segment)).filter(file => /\.(tsx?|jsx?)$/.test(file)));
}

const control = dependencyGraph(controlEntries);
const driver = dependencyGraph(driverEntries);
console.log(JSON.stringify({
  control: { entrypoints: controlEntries.length, localModules: control.files.length, packages: control.packages, unresolved: control.unresolved, files: control.files },
  driver: { entrypoints: driverEntries.length, localModules: driver.files.length, packages: driver.packages, unresolved: driver.unresolved, files: driver.files },
}, null, 2));
