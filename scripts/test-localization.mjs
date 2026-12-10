import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const source = readFileSync(join(root, "src", "i18n", "locales", "ar.ts"), "utf8");
assert.equal(/[\u00c3\u00d8\u00d9]/.test(source), false, "Arabic catalog must not contain common mojibake markers");
const layout = readFileSync(join(root, "src", "app", "layout.tsx"), "utf8");
assert.match(layout, /DEFAULT_LOCALE/);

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
    assert.equal(/[\u00c3\u00d8\u00d9]/.test(sourceFile), false, `Mojibake markers found in ${path}`);
    assert.equal(/\?{3,}|\uFFFD/.test(sourceFile), false, `Unrenderable placeholder text found in ${path}`);
  }
}

console.log("Localization source integrity checks passed.");
