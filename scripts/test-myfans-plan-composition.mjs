import assert from "node:assert/strict";
import { extractLumpPaymentTerms } from "./myfansPlanComposition.mjs";

assert.deepEqual(
  extractLumpPaymentTerms("一括払い期間: 6ヶ月 / 一括払い総額: ¥18,500"),
  { lump_payment_period_months: 6, lump_payment_total_amount: 18500 },
);
assert.deepEqual(
  extractLumpPaymentTerms("¥18,500の一括料金・3ヶ月分を一括でお支払い"),
  { lump_payment_period_months: 3, lump_payment_total_amount: 18500 },
);
assert.deepEqual(
  extractLumpPaymentTerms("¥3,588 / 月・総額約96,000円相当"),
  { lump_payment_period_months: null, lump_payment_total_amount: null },
);
assert.deepEqual(
  extractLumpPaymentTerms("一括払い期間: 6ヶ月"),
  { lump_payment_period_months: 6, lump_payment_total_amount: null },
);
console.log("myfans plan composition contract passed");
