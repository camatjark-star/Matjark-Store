import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve("src");
const offenders = [];
const allowed = new Set([
  "src/components/storefront/banner-carousel.tsx",
  "src/components/storefront/notification-bell.tsx",
  "src/components/orders/orders-refresh-control.tsx",
]);

async function walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) await walk(absolute);
    else if (/\.(tsx?|jsx?)$/.test(entry.name)) {
      const source = await readFile(absolute, "utf8");
      const lines = source.split(/\r?\n/);
      lines.forEach((line, index) => {
        if (/setTimeout|setInterval|requestAnimationFrame|debounce|throttle|networkRetryDelay/i.test(line)) {
          const relative = path.relative(process.cwd(), absolute).replaceAll(path.sep, "/");
          offenders.push({ file: relative, line: index + 1, text: line.trim() });
        }
      });
    }
  }
}

await walk(root);

for (const offender of offenders) {
  if (!allowed.has(offender.file)) {
    console.error(`Unexpected timer/deferral: ${offender.file}:${offender.line} ${offender.text}`);
  }
}

console.log(JSON.stringify({
  scannedRoot: "src",
  remainingMatches: offenders,
  unexpectedMatches: offenders.filter((offender) => !allowed.has(offender.file)),
}, null, 2));

if (offenders.some((offender) => !allowed.has(offender.file))) process.exitCode = 1;
