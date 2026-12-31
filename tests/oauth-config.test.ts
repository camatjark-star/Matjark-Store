import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const appConfigs = [
  { path: new URL("../supabase/config.toml", import.meta.url), siteUrl: "http://localhost:3000" },
  { path: new URL("../Matjark-Control/supabase/config.toml", import.meta.url), siteUrl: "http://localhost:3001" },
  { path: new URL("../Matjark-Driver/supabase/config.toml", import.meta.url), siteUrl: "http://localhost:3002" },
];

test("each local Supabase config uses its app port and allows all three app callbacks", async () => {
  const configs = await Promise.all(appConfigs.map(async ({ path, siteUrl }) => ({
    siteUrl,
    text: await readFile(path, "utf8"),
  })));
  const expectedCallbacks = [
    "http://localhost:3000/auth/callback",
    "http://localhost:3001/auth/callback",
    "http://localhost:3002/auth/callback",
  ];

  for (const config of configs) {
    assert.ok(config.text.includes(`site_url = "${config.siteUrl}"`));
    for (const callback of expectedCallbacks) assert.ok(config.text.includes(`"${callback}"`));
  }
});

test("each local Supabase config also recognizes the production callback hosts", async () => {
  const expectedCallbacks = [
    "https://matjark.store/auth/callback",
    "https://control.matjark.store/auth/callback",
    "https://driver.matjark.store/auth/callback",
  ];
  const configs = await Promise.all(appConfigs.map(({ path }) => readFile(path, "utf8")));

  for (const config of configs) {
    for (const callback of expectedCallbacks) assert.ok(config.includes(`"${callback}"`));
  }
});
