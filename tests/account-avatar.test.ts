import test from "node:test";
import assert from "node:assert/strict";
import { googleAvatarUrl, resolveAccountAvatar } from "../src/lib/account-avatar";

test("only HTTPS Google profile photo hosts are accepted from OAuth", () => {
  const photo = "https://lh3.googleusercontent.com/a/photo";
  assert.equal(googleAvatarUrl(photo), photo);
  for (const url of ["http://lh3.googleusercontent.com/a/photo", "https://googleusercontent.com.example.com/photo", "https://evilgoogleusercontent.com/photo", "https://user@lh3.googleusercontent.com/photo", "https://lh3.googleusercontent.com:123/photo", "javascript:alert(1)", null, undefined]) {
    assert.equal(googleAvatarUrl(url), null);
  }
});

test("the database profile image takes priority over a stale session picture", () => {
  const photo = "https://lh3.googleusercontent.com/a/photo";
  assert.equal(resolveAccountAvatar("/profile/avatar.png", photo), "/profile/avatar.png");
  assert.equal(resolveAccountAvatar(null, photo), photo);
  assert.equal(resolveAccountAvatar(" ", photo), photo);
  assert.equal(resolveAccountAvatar(null, null), null);
  assert.equal(resolveAccountAvatar(null, "https://example.com/photo"), null);
});
