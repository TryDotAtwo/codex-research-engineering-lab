import assert from "node:assert/strict";
import test from "node:test";
import {
  legacyOptInNotice,
  legacyPlanNotice,
} from "../src/security-billing-model.ts";

// Nullable consent and timestamps follow legacy_user_billing_opt_in_api._status.
const deadline = "2026-10-21T18:53:00Z";
const now = Date.parse(deadline);
const usage = {
  allowance: { eligible: false, total_usd: "0", remaining_usd: "0" },
  billing_starts_at: "2026-10-01T18:53:00Z",
};
const choice = {
  status: null,
  can_update: true,
  updated_at: null,
  legacy_grace_ends_at: deadline,
};

test("at expiration only unanswered consent retains an informational notice", () => {
  for (const can_update of [true, false]) {
    const notice = legacyOptInNotice(usage, { ...choice, can_update }, now);
    assert.equal(notice.expired, true);
    assert.equal(notice.canEnablePaidScanning, false);
    for (const status of ["opted_in", "opted_out", "not_required"]) {
      assert.equal(
        legacyOptInNotice(usage, { ...choice, can_update, status }, now),
        null,
      );
    }
  }
});

test("before expiration users can still choose paid continuation", () => {
  for (const status of [null, "opted_in", "opted_out"]) {
    const notice = legacyOptInNotice(usage, { ...choice, status }, now - 1);
    assert.equal(notice.expired, false);
    assert.equal(notice.canEnablePaidScanning, status !== "opted_in");
  }
  assert.equal(
    legacyOptInNotice(usage, { ...choice, can_update: false }, now - 1)
      .canEnablePaidScanning,
    false,
  );
});

test("missing or invalid deadlines do not show a legacy notice", () => {
  for (const legacy_grace_ends_at of [null, "invalid"]) {
    assert.equal(
      legacyOptInNotice(usage, { ...choice, legacy_grace_ends_at }, now),
      null,
    );
  }
});

test("new-user credits stay separate and legacy plan restrictions retain their warning", () => {
  assert.equal(
    legacyOptInNotice(
      { ...usage, allowance: { ...usage.allowance, eligible: true } },
      choice,
      now,
    ),
    null,
  );
  assert.equal(
    legacyPlanNotice(
      { billingAccess: "legacy_grace", legacyPlanGraceEndsAt: deadline },
      now,
    ).expired,
    true,
  );
});
