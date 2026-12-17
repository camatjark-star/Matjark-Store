import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeBannerTarget } from "../src/lib/banner-target";

const appUrl = "https://matjark.store";

test("keeps relative in-site banner destinations", () => {
  assert.equal(normalizeBannerTarget("/used-market?sort=new#list", appUrl), "/used-market?sort=new#list");
});

test("converts absolute URLs on the app origin to relative destinations", () => {
  assert.equal(normalizeBannerTarget("https://matjark.store/used-market?sort=new", appUrl), "/used-market?sort=new");
});

test("rejects malformed, external, and protocol-relative banner destinations", () => {
  assert.equal(normalizeBannerTarget("htthttps://matjark.store/used-market", appUrl), undefined);
  assert.equal(normalizeBannerTarget("https://example.com/used-market", appUrl), undefined);
  assert.equal(normalizeBannerTarget("//example.com/used-market", appUrl), undefined);
  assert.equal(normalizeBannerTarget("/\\example.com", appUrl), undefined);
});

test("allows an empty banner destination", () => {
  assert.equal(normalizeBannerTarget("", appUrl), null);
});
