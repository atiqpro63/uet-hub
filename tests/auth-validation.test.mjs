import test from "node:test";
import assert from "node:assert/strict";
import * as root from "../src/lib/auth-validation.ts";
import * as portal from "../department-portal/src/lib/auth-validation.ts";

for (const [name, validation] of [["root", root], ["department portal", portal]]) {
  test(`${name}: preserves standard CR registration and derived email`, () => {
    assert.equal(validation.isValidRegistrationRequest("2026-DS-308", "2026ds308@student.uet.edu.pk"), true);
    assert.equal(validation.shouldCreateUserForRegistration("2026-DS-308"), true);
    assert.equal(validation.isValidRegistrationRequest("2026-DS-308", "someone@student.uet.edu.pk"), false);
  });

  test(`${name}: accepts the Owner exception without treating it as a roster number`, () => {
    assert.equal(validation.isStandardRegistrationNumber("DS308308"), false);
    assert.equal(validation.isValidRegistrationRequest("DS308308", "atiqpro63@gmail.com"), true);
    assert.equal(validation.isValidRegistrationRequest("DS308308", "someone@example.com"), false);
    assert.equal(validation.shouldCreateUserForRegistration("DS308308"), false);
    assert.equal(validation.isValidRegistrationRequest("DS308308", "not-an-email"), false);
    assert.equal(validation.isValidRegistrationRequest("DS308309", "atiqpro63@gmail.com"), false);
  });
}

test("department portal sign-in accepts a valid non-UET account email for existing accounts", () => {
  assert.equal(root.isAllowedSignInEmail("atiqpro63@gmail.com"), true);
  assert.equal(root.isAllowedSignInEmail("invited-admin@example.com"), true);
  assert.equal(root.isAllowedSignInEmail("2026ds308@student.uet.edu.pk"), true);
  assert.equal(portal.isAllowedSignInEmail("atiqpro63@gmail.com"), true);
  assert.equal(portal.isAllowedSignInEmail("invited-admin@example.com"), true);
  assert.equal(portal.isAllowedSignInEmail("2026ds308@student.uet.edu.pk"), true);
  assert.equal(portal.isAllowedSignInEmail("not-an-email"), false);
});
