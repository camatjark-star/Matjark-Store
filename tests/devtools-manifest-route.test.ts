import assert from "node:assert/strict";
import { test } from "node:test";
import { GET } from "../src/app/.well-known/appspecific/com.chrome.devtools.json/route";

test("Chrome DevTools app-specific discovery returns a static empty manifest", async () => {
  const response = GET();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "application/json");
  assert.match(response.headers.get("cache-control") ?? "", /max-age=86400/);
  assert.deepEqual(await response.json(), {});
});
