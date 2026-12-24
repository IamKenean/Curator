import assert from "node:assert/strict";
import { weakPasswordMessage as say } from "../src/lib/weakPassword.ts";

const lower = "abcdefghijklmnopqrstuvwxyz";
const upper = lower.toUpperCase();
const digits = "0123456789";
const symbols = "!@#$%^&*()_+-=[]{};'\\:\"|<>?,./`~";
const each = (...sets) => `Password should contain at least one character of each: ${sets.join(", ")}.`;

assert.equal(say("Password should be at least 8 characters."), "Your password needs 8 or more characters.");
assert.equal(say(each(lower + upper, digits)), "Your password needs a letter and a number.");
assert.equal(
  say(`Password should be at least 8 characters. ${each(lower, upper, digits, symbols)}`),
  "Your password needs 8 or more characters, a lowercase letter, a capital letter, a number and a symbol (like ! or #)."
);
assert.match(say("Password is known to be weak and easy to guess, please choose a different one."), /too easy to guess/);
for (const other of ["User already registered", "Database error saving new user", "New password should be different from the old password."]) {
  assert.equal(say(other), null);
}
console.log("weak-password: PASS");
