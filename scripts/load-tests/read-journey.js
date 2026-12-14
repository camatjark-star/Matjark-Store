import http from "k6/http";
import { check, sleep } from "k6";

const baseURL = __ENV.BASE_URL || "http://127.0.0.1:3111";
const databaseURL = __ENV.SUPABASE_URL || "";
const app = new URL(baseURL);
const database = databaseURL ? new URL(databaseURL) : null;

if (!new Set(["127.0.0.1", "localhost", "::1"]).has(app.hostname) || app.port !== "3111") {
  throw new Error("Load tests are restricted to the local MATJARK app on port 3111.");
}
if (!database || !new Set(["127.0.0.1", "localhost", "::1"]).has(database.hostname) || database.port !== "54321") {
  throw new Error("Set SUPABASE_URL to the isolated local Supabase API on port 54321 before load testing.");
}

export const options = {
  stages: [
    { duration: "1m", target: 50 },
    { duration: "1m", target: 100 },
    { duration: "1m", target: 250 },
    { duration: "1m", target: 500 },
    { duration: "1m", target: 1000 },
    { duration: "1m", target: 0 },
  ],
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<500"],
  },
};

const paths = ["/", "/categories", "/products", "/stores"];

export default function readOnlyJourney() {
  const responses = http.batch(paths.map((path) => ({ method: "GET", url: `${baseURL}${path}`, tags: { path } })));
  for (let index = 0; index < responses.length; index += 1) {
    check(responses[index], {
      [`${paths[index]} returns a non-server-error response`]: (response) => response.status > 0 && response.status < 500,
    });
  }
  sleep(1);
}
