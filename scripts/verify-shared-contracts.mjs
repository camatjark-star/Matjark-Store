import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const contracts = ["order-workflow.ts", "product-price-options.ts"];
const apps = [
  { name: "Matjark", root },
  { name: "Matjark-Control", root: path.join(root, "Matjark-Control") },
  { name: "Matjark-Driver", root: path.join(root, "Matjark-Driver") },
];

for (const contract of contracts) {
  const canonical = fs.readFileSync(path.join(root, "shared/contracts", contract));
  for (const app of apps) {
    const appCopy = fs.readFileSync(path.join(app.root, "src/lib", contract));
    assert.deepEqual(appCopy, canonical, `${app.name} has a stale ${contract} contract`);
  }
}

console.log("Shared order and product-price contracts match all three standalone apps.");
