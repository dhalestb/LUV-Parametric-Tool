
import assert from "node:assert/strict";
import { test } from "node:test";
import { selectCentralizedReviewPair } from "./comparisonSelection";

test("chooses two source proposals for unranked review and respects explicit model picks", () => {
  const forms = [{ id: "L3", proposal: false }, { id: "G5", proposal: true }, { id: "G2", proposal: true }];
  assert.deepEqual(selectCentralizedReviewPair(forms, [null, null]).map(form => form?.id), ["G2", "G5"]);
  assert.deepEqual(selectCentralizedReviewPair(forms, ["L3", null]).map(form => form?.id), ["L3", "G2"]);
  assert.deepEqual(selectCentralizedReviewPair(forms.slice(0, 1), [null, null]).map(form => form?.id), ["L3", "L3"]);
});
