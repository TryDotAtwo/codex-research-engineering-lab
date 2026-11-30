import type { WorkbenchScan } from "./scans-model";

/** Only commit scans need selectors beyond the scan ID in the path. */
export function scanDetailSearch(scan: WorkbenchScan, search: string) {
  const result = new URLSearchParams();
  if (scan.commitScan) {
    result.set("scan_configuration_id", scan.commitScan.scan_configuration_id);
    // Archived configurations still need this selector to resolve the scan.
    if (new URLSearchParams(search).get("include_deleted") === "true")
      result.set("include_deleted", "true");
  }
  return result.toString();
}
