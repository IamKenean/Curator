// Run with: npm run test:lines
import assert from "node:assert/strict";
import { pickNewLineKey } from "../src/lib/splashPick.ts";

const keys = Array.from({ length: 199 }, (_, index) => `line-${index}`);
const finale = keys[198];

function opensToFinish(customized, start = []) {
  const seen = [...start];
  let opens = 0;
  while (seen.length < keys.length) {
    opens += 1;
    const key = pickNewLineKey(keys, seen, customized);
    if (key) {
      assert(!seen.includes(key), "never repeats a collected line");
      assert(key !== finale || seen.length === 198, "the finale comes last");
      seen.push(key);
    }
    assert(opens < 10_000, "always finishes");
  }
  return opens;
}

assert.equal(opensToFinish(false), 199);
assert.equal(opensToFinish(false, [finale]), 198, "someone who already has the finale still finishes");
const average = Array.from({ length: 300 }, () => opensToFinish(true)).reduce((sum, opens) => sum + opens, 0) / 300;
assert(average > 560 && average < 635, `customized: about 3 opens per new line, got ${average / 199}`);
assert.equal(pickNewLineKey(keys, keys, false), null, "all collected: back to the normal greeting");
assert.equal(pickNewLineKey(keys, [...keys.slice(0, 198), "Curator::house greeting"], false), finale, "off-list keys don't count");
console.log("LINES TEST: PASS");
