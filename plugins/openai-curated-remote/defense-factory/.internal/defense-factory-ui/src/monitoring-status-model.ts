import type { components } from "@oai/aardvark-client/components";

export type MonitoringConfiguration =
  | components["schemas"]["ScanConfigurationMetadataItem"]
  | components["schemas"]["AardvarkScanConfigurationListItem"]
  | components["schemas"]["AardvarkScanConfigurationResponse"];

export function monitoringPauseCounts(
  configurations: (MonitoringConfiguration | undefined)[],
) {
  const counts = { credits: 0, legacy: 0, other: 0 };
  for (const configuration of configurations) {
    const status = monitoringStatus(configuration);
    if (status?.state !== "paused") continue;
    if (status.reason === "insufficient_credits") counts.credits++;
    else if (status.reason === "legacy_grace_period_ended") counts.legacy++;
    else counts.other++;
  }
  return counts;
}

export function monitoringStatus(configuration?: MonitoringConfiguration) {
  if (!configuration) return undefined;
  if (!("scan_input" in configuration)) {
    return (
      configuration.status ?? {
        state:
          configuration.state === "disabled"
            ? ("disabled" as const)
            : ("active" as const),
      }
    );
  }
  if (!("state" in configuration.scan_input)) return undefined;
  // Turning monitoring off takes precedence over a saved billing pause.
  if (
    configuration.soft_deleted_at ||
    configuration.scan_input.state === "disabled"
  ) {
    return { state: "disabled" } as const;
  }
  return configuration.status ?? { state: "active" as const };
}
