import assert from "node:assert/strict";
import test from "node:test";
import { getOrderStatusChoices, ORDER_STATUS_OPTIONS } from "../src/lib/order-workflow";

test("active orders can be changed to any other stage", () => {
  const choices = getOrderStatusChoices("pending");
  assert.deepEqual(choices, ["accepted", "preparing", "ready", "out_for_delivery", "delivered", "cancelled"]);
  assert.equal(ORDER_STATUS_OPTIONS.includes("refunded"), true);
  assert.equal(choices.map(String).includes("refunded"), false);
  assert.deepEqual(getOrderStatusChoices("accepted"), ["pending", "preparing", "ready", "out_for_delivery", "delivered", "cancelled"]);
});

test("terminal order states cannot be reopened", () => {
  assert.deepEqual(getOrderStatusChoices("delivered"), []);
  assert.deepEqual(getOrderStatusChoices("cancelled"), []);
  assert.deepEqual(getOrderStatusChoices("refunded"), []);
});
