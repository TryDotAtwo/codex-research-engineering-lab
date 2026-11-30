// Keep dollar amounts as decimal strings across the API boundary.
export function isSpendingLimitValid(value: string): boolean {
  return value === "" || /^\d{1,10}(\.\d{1,2})?$/.test(value);
}
