import assert from "node:assert/strict";
import test from "node:test";
import { isPaidMyfansPrice, shouldUseMyfansTitleList } from "./myfansShelfPresentation.ts";

test("switches a shelf to title list when an image repeats three times", () => {
  assert.equal(shouldUseMyfansTitleList(["poster.jpg", "other.jpg", "poster.jpg", "poster.jpg"]), true);
});

test("keeps shelves with fewer than three repeats visual", () => {
  assert.equal(shouldUseMyfansTitleList(["one.jpg", "two.jpg", "one.jpg", undefined]), false);
});

test("only positive recorded prices can appear in paid plan ladders", () => {
  assert.equal(isPaidMyfansPrice(0), false);
  assert.equal(isPaidMyfansPrice(4980), true);
});
