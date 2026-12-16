import assert from "node:assert/strict";
import test from "node:test";
import { diversifyProducts } from "../src/lib/product-diversity";

test("shelves interleave products from different stores and categories", () => {
  const products = [
    { id: "a1", vendor_id: "a", category_id: "x" },
    { id: "a2", vendor_id: "a", category_id: "x" },
    { id: "a3", vendor_id: "a", category_id: "x" },
    { id: "b1", vendor_id: "b", category_id: "y" },
    { id: "b2", vendor_id: "b", category_id: "y" },
    { id: "c1", vendor_id: "c", category_id: "z" },
  ];

  const result = diversifyProducts(products, 6);

  assert.deepEqual(result.map((product) => product.id), ["a1", "b1", "c1", "a2", "b2", "a3"]);
});

test("diversity selection starts with the highest-priority item and respects the limit", () => {
  const products = [
    { id: "first", vendor_id: "a", category_id: "x" },
    { id: "second", vendor_id: "a", category_id: "y" },
    { id: "third", vendor_id: "b", category_id: "x" },
  ];

  assert.deepEqual(diversifyProducts(products, 2).map((product) => product.id), ["first", "third"]);
  assert.deepEqual(diversifyProducts(products, 0), []);
});
