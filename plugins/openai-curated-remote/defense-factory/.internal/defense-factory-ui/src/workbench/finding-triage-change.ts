export function findingTriageChange<Value extends string>({
  value,
  reason,
  draftValue,
  draftReason,
  showReason,
  reasonRequired,
}: {
  value: Value;
  reason: string | null;
  draftValue: Value;
  draftReason: string;
  showReason: boolean;
  reasonRequired: boolean;
}) {
  const nextReason = showReason ? draftReason.trim() || null : null;
  if (showReason && reasonRequired && !nextReason) return null;
  if (
    draftValue === value &&
    (!showReason || nextReason === (reason?.trim() || null))
  )
    return null;
  return { value: draftValue, reason: nextReason };
}
