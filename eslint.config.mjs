import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";
import { globalIgnores } from "eslint/config";
const config = [
  ...nextCoreWebVitals,
  ...nextTypeScript,
  {
    files: ["**/*.cjs"],
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
  globalIgnores([
    ".next/**",
    ".next-local-audit/**",
    ".next-perf-diagnosis-*/**",
    ".next-final-audit-*/**",
    ".next-matjark-*/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    ".agents/**",
    ".claude/**",
    ".codex/**",
    "node_modules/**",
    "mobile-app/**",
  ]),
];
export default config;
