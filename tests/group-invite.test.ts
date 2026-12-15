import { test } from "node:test";
import assert from "node:assert/strict";
import { groupInvitePath, parseGroupInvite } from "../src/lib/group-invite";

const origin = "https://educhi.xyz";
const code = "ABCD2345XY";

test("invite links round-trip and legacy codes remain usable", () => {
  assert.equal(parseGroupInvite(origin + groupInvitePath(code), origin), code);
  assert.equal(parseGroupInvite("  abcd2345xy  ", origin), code);
});
test("reject foreign origins, duplicate codes and unrelated routes", () => {
  for (const url of [
    "https://example.com/nhom-hoc?invite=" + code,
    origin + "/login?invite=" + code,
    origin + "/nhom-hoc?invite=" + code + "&invite=" + code,
    "https://user@educhi.xyz/nhom-hoc?invite=" + code,
    "javascript:alert(1)", "bad-code",
  ]) assert.equal(parseGroupInvite(url, origin), null);
});
