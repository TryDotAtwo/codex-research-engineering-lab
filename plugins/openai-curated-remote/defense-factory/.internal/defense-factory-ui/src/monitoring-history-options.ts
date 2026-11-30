import type { DefenseFactoryBootstrap } from "./contract";

export function getMonitoringHistoryDays(
  scanLimits: DefenseFactoryBootstrap["scanLimits"],
  initialValue: number | null,
): number[] {
  // Keep the initial cutoff selectable, including saved values outside presets.
  return [
    ...new Set([
      ...(scanLimits?.lookbackDaysOptions ?? [7, 14, 30, 60]),
      scanLimits?.lookbackDays ?? -1,
      initialValue ?? -1,
    ]),
  ]
    .filter((count) => Number.isInteger(count) && count >= 0)
    .sort((left, right) => left - right);
}

export function reconcileMonitoringLookback(
  value: number | null,
  days: readonly number[],
  allowEarliest: boolean,
  fallback: number,
): number | null {
  const selectable = value === null ? allowEarliest : days.includes(value);
  return selectable ? value : fallback;
}
