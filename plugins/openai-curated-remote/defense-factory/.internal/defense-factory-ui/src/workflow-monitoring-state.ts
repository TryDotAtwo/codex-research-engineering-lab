import type { WorkflowSchedule } from "./workflow-schedules";

export type MonitoringState =
  | "active"
  | "paused"
  | "disabled"
  | "unmonitored"
  | "error"
  | "loading"
  | "unavailable";

// A pending response reports the requested setting, not the last acknowledged one.
export function confirmedScheduleEnabled(schedule: WorkflowSchedule) {
  if (schedule.error) return undefined;
  return schedule.sync_status === "synced"
    ? schedule.enabled
    : schedule.displayedEnabled;
}

export function getScheduleState(schedule: WorkflowSchedule) {
  if (schedule.error) return "error";
  const enabled = confirmedScheduleEnabled(schedule);
  if (enabled !== undefined) return enabled ? "active" : "paused";
}

export function getMonitoringState(
  commitState: "active" | "paused" | "disabled" | "unmonitored",
  schedules: WorkflowSchedule[],
  availability: "ready" | "loading" | "unavailable",
): MonitoringState {
  if (
    commitState === "active" ||
    schedules.some((schedule) => getScheduleState(schedule) === "active")
  )
    return "active";
  if (availability !== "ready") return availability;
  if (schedules.some((schedule) => schedule.error)) return "error";
  if (schedules.some((schedule) => getScheduleState(schedule) === undefined))
    return "loading";
  if (commitState === "paused" || schedules.length > 0) return "paused";
  return commitState === "disabled" ? "disabled" : "unmonitored";
}
