import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import ts from "typescript";

const root = fileURLToPath(new URL("../", import.meta.url));
const sourcePath = join(root, "src", "lib", "localization.ts");
const source = readFileSync(sourcePath, "utf8");
assert.equal(/[\u00c3\u00d8\u00d9]/.test(source), false, "Localization source must not contain common mojibake markers");
const javascript = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const testModule = { exports: {} };
vm.runInNewContext(javascript, { module: testModule, exports: testModule.exports });
const { displayText, statusLabel, paymentMethodLabel, roleLabel } = testModule.exports;

const escapedArabic = "\\u0627\\u0644\\u0645\\u0646\\u062a\\u062c\\u0627\\u062a";
assert.equal(displayText(escapedArabic), "المنتجات");
assert.equal(displayText(displayText(escapedArabic)), "المنتجات");
assert.equal(displayText("\\u0041\\u0042"), "\\u0041\\u0042");
assert.equal(statusLabel("pending"), "قيد الانتظار");
assert.equal(statusLabel("delivered"), "تم التسليم");
assert.equal(statusLabel("draft"), "مسودة");
assert.equal(paymentMethodLabel("apple_pay"), "Apple Pay");
assert.equal(statusLabel("archived"), "مؤرشف");
assert.equal(paymentMethodLabel("instapay"), "InstaPay");
assert.equal(paymentMethodLabel("myfatoorah"), "بوابة ماي فاتورة");
assert.equal(roleLabel("vendor"), "تاجر");

const layout = readFileSync(join(root, "src", "app", "layout.tsx"), "utf8");
assert.match(layout, /<html lang="ar" dir="rtl"/);

function sourceFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return entry.isFile() && /\.(?:ts|tsx|sql)$/.test(path) ? [path] : [];
  });
}

for (const directory of [join(root, "src"), join(root, "supabase")]) {
  for (const path of sourceFiles(directory)) {
    const sourceFile = readFileSync(path, "utf8");
    if (path.endsWith(".tsx")) assert.equal(sourceFile.includes("\\u06"), false, `Escaped Arabic UI text in ${path}`);
    assert.equal(/[\u00c3\u00d8\u00d9]/.test(sourceFile), false, `Mojibake markers found in ${path}`);
    assert.equal(/\?{3,}|\uFFFD/.test(sourceFile), false, `Unrenderable placeholder text found in ${path}`);
  }
}

console.log("Localization regression checks passed.");
