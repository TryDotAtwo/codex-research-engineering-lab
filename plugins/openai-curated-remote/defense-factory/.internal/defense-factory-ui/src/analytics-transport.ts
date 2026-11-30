import type { DefenseFactoryProductEvent } from "./contract";

/** Fresh metrics require a host that understands the new contracts. Never fall back to legacy names. */
export function securityEventForVersion(
  event: DefenseFactoryProductEvent,
  version: number,
): DefenseFactoryProductEvent | null {
  // Billing opt-in shipped independently with its existing bridge contract.
  if (event.name === "CodexSecurityBillingOptInViewed") return event;
  return version >= 3 ? event : null;
}
