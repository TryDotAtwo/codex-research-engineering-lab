import type {
  DefenseFactoryResponse,
  DefenseFactoryBootstrap,
} from "./contract";

export function billingAccessNeedsRefresh(
  billingStartsAt: string | null | undefined,
  accessFetchedAt: number,
  now = Date.now(),
) {
  const rolloutAt = Date.parse(billingStartsAt ?? "");
  return accessFetchedAt < rolloutAt && now >= rolloutAt;
}

export function scanCreditsExhausted(
  usage?: DefenseFactoryResponse<"usage_get">,
) {
  const status = usage?.usage_status;
  return (
    Number(usage?.allowance.remaining_usd) === 0 &&
    status?.available === false &&
    (status.outcome === "credits_exhausted" ||
      status.outcome === "rate_limit_and_credits_exhausted")
  );
}

export function freeCreditNotice(usage?: DefenseFactoryResponse<"usage_get">) {
  if (!usage?.allowance.eligible) return null;
  const total = Number(usage.allowance.total_usd);
  const remaining = Number(usage.allowance.remaining_usd);
  if (
    !usage.allowance.total_usd.trim() ||
    !usage.allowance.remaining_usd.trim() ||
    !Number.isFinite(total) ||
    !Number.isFinite(remaining) ||
    total < 0 ||
    remaining <= 0 ||
    remaining > total
  ) {
    return null;
  }
  return {
    total,
    remaining,
  };
}

export function legacyBillingGraceExpired(
  choice: DefenseFactoryResponse<"billing_opt_in_get"> | undefined,
  now = Date.now(),
) {
  const endsAt = Date.parse(choice?.legacy_grace_ends_at ?? "");
  return Number.isFinite(endsAt) && now >= endsAt;
}

export function legacyOptInNotice(
  usage: DefenseFactoryResponse<"usage_get"> | undefined,
  choice: DefenseFactoryResponse<"billing_opt_in_get"> | undefined,
  now = Date.now(),
) {
  if (
    !usage ||
    !choice ||
    choice.status === "not_required" ||
    usage.allowance.eligible
  )
    return null;
  const endsAt = Date.parse(choice.legacy_grace_ends_at ?? "");
  if (!Number.isFinite(endsAt)) return null;
  const hidesAt = endsAt + 7 * 86_400_000;
  if (now >= hidesAt) return null;
  const optedIn = choice.status === "opted_in";
  const expired = now >= endsAt;
  if (expired && choice.status != null) return null;
  const remaining = Math.max(0, endsAt - now);
  const billingStartsAt = Date.parse(usage.billing_starts_at ?? "");
  const hours = remaining <= 48 * 60 * 60 * 1000;
  return {
    endsAt,
    hidesAt,
    billingStartsAt: Number.isFinite(billingStartsAt) ? billingStartsAt : null,
    optedIn,
    canEnablePaidScanning: choice.can_update === true && !optedIn && !expired,
    expired,
    urgent: !expired && remaining < 48 * 3_600_000,
    count: Math.ceil(remaining / (hours ? 3_600_000 : 86_400_000)),
    hours,
  };
}

export function legacyPlanNotice(
  cloud: Pick<
    DefenseFactoryBootstrap,
    "billingAccess" | "legacyPlanGraceEndsAt"
  >,
  now = Date.now(),
) {
  if (cloud.billingAccess !== "legacy_grace") return null;
  const endsAt = Date.parse(cloud.legacyPlanGraceEndsAt ?? "");
  if (!Number.isFinite(endsAt)) return null;
  const remaining = Math.max(0, endsAt - now);
  const hours = remaining <= 48 * 3_600_000;
  return {
    endsAt,
    expired: remaining === 0,
    urgent: remaining < 48 * 3_600_000,
    hours,
    count: Math.ceil(remaining / (hours ? 3_600_000 : 86_400_000)),
  };
}
