import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const contracts = ["order-workflow.ts", "product-price-options.ts"];
const appRoots = [root, path.join(root, "Matjark-Control"), path.join(root, "Matjark-Driver")];

for (const contract of contracts) {
  const source = await fs.readFile(path.join(root, "shared/contracts", contract));
  for (const appRoot of appRoots) {
    await fs.writeFile(path.join(appRoot, "src/lib", contract), source);
  }
}

console.log("Copied shared contracts into each app's local source tree.");
