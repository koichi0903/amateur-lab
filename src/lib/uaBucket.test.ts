import assert from "node:assert/strict";
import test from "node:test";

import { classifyUserAgent } from "./uaBucket.ts";

test("classifies UA buckets in the configured precedence order", () => {
  const cases: Array<[string | null, string]> = [
    ["Mozilla/5.0 (compatible; Googlebot/2.1)", "googlebot"],
    ["AdsBot-Google (+http://www.google.com/adsbot.html)", "googlebot"],
    ["Mozilla/5.0 (compatible; bingbot/2.0)", "bingbot"],
    ["Mozilla/5.0 (compatible; YandexBot/3.0)", "search_other"],
    ["curl/8.4.0", "scraper_known"],
    ["Mozilla/5.0 Chrome/120.0 Safari/537.36", "browser"],
    ["", "other"],
    [null, "other"],
  ];

  for (const [userAgent, expected] of cases) {
    assert.equal(classifyUserAgent(userAgent), expected);
  }
});
