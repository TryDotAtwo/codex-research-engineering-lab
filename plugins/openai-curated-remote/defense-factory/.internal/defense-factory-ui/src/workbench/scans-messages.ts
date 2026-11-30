import { defineMessages } from "react-intl";

export const scanMessages = defineMessages({
  scanId: {
    id: "codexSecurity.workbench.scans.scanId",
    defaultMessage: "Scan {id}",
    description:
      "Scan identifier in headings and breadcrumbs. The ID is the final eight characters of the scan ID, not a commit hash.",
  },
  processingResults: {
    id: "codexSecurity.workbench.scans.progressCard.processingActivity",
    defaultMessage: "Processing scan results…",
    description:
      "Current activity after workflow execution completes but its results are still pending publication. Does not assert deduplication is running or complete.",
  },
  resultsReady: {
    id: "codexSecurity.workbench.scans.processing.ready",
    defaultMessage: "Results ready",
    description:
      "Scan status after the backend verifies all expected findings are published and visible.",
  },
  validatingFindings: {
    id: "codexSecurity.workbench.scans.processing.validating",
    defaultMessage: "Validating findings",
    description:
      "Scan status while findings are being validated after execution.",
  },
  savingFindings: {
    id: "codexSecurity.workbench.scans.processing.saving",
    defaultMessage: "Saving findings",
    description:
      "Scan status while accepted findings are being saved for processing.",
  },
  groupingFindings: {
    id: "codexSecurity.workbench.scans.processing.grouping",
    defaultMessage: "Grouping findings",
    description:
      "Scan status while detections are being deduplicated into canonical findings.",
  },
  preparingResults: {
    id: "codexSecurity.workbench.scans.processing.publishing",
    defaultMessage: "Preparing results",
    description:
      "Scan status while published findings are becoming visible in the results table.",
  },
  processingBlocked: {
    id: "codexSecurity.workbench.scans.processing.blocked",
    defaultMessage: "Processing blocked",
    description:
      "Scan status when result processing is blocked after execution has completed.",
  },
  noNewCommitIssues: {
    id: "codexSecurity.workbench.scans.detail.findings.noNewCommitIssues",
    defaultMessage: "This scan found no new security issues in this commit.",
    description: "The completed commit analysis explicitly found no issue.",
  },
  fixedCommitIssue: {
    id: "codexSecurity.workbench.scans.detail.findings.fixedCommitIssue",
    defaultMessage: "This commit fixed an issue identified by the scan.",
    description: "The completed analysis classified the change as a fix.",
  },
  preexistingCommitIssue: {
    id: "codexSecurity.workbench.scans.detail.findings.preexistingCommitIssue",
    defaultMessage:
      "The issue identified by this scan was already present before this commit.",
    description: "The completed analysis identified a pre-existing issue.",
  },
  commitIssueGone: {
    id: "codexSecurity.workbench.scans.detail.findings.commitIssueGone",
    defaultMessage:
      "This commit introduced an issue that was no longer present at the revision checked.",
    description:
      "The issue was absent at the head revision examined during the scan.",
  },
  commitAnalysisUnavailable: {
    id: "codexSecurity.workbench.scans.detail.findings.commitAnalysisUnavailable",
    defaultMessage:
      "No findings were reported. The detailed analysis is unavailable for this run.",
    description:
      "The completed scan has zero reported findings and no matching analysis.",
  },
  commitNoReportedFindings: {
    id: "codexSecurity.workbench.scans.detail.findings.commitNoReportedFindings",
    defaultMessage: "No findings have been reported for this commit scan.",
    description:
      "The analysis gives no definitive explanation for an empty findings list.",
  },
  findingsEmpty: {
    id: "codexSecurity.workbench.scans.detail.findings.empty",
    defaultMessage: "No findings are available for this scan.",
    description:
      "Neutral empty state when no authorized findings are associated with this scan.",
  },
  source: {
    id: "codexSecurity.workbench.scans.column.producer",
    defaultMessage: "Source",
    description: "The scanner or Codex service that produced this run.",
  },
  findings: {
    id: "codexSecurity.workbench.scans.column.findings",
    defaultMessage: "Findings",
    description:
      "Published source occurrences currently visible to the viewer.",
  },
  tokensUsed: {
    id: "codexSecurity.workbench.scans.tokensUsed",
    defaultMessage: "Tokens used",
    description: "Recorded token count for a security scan.",
  },
  filterScans: {
    id: "codexSecurity.workbench.scans.filters.label",
    defaultMessage: "Filter scans",
    description:
      "Accessible button label and panel heading for repository, scan type, and scan status filters above the Security scans table.",
  },
  activeFiltersLabel: {
    id: "codexSecurity.workbench.scans.filters.active_aria",
    defaultMessage:
      "Filter scans, {count, plural, one {# active filter} other {# active filters}}",
    description:
      "Accessible label for the scan filters button, including the number of non-default filters.",
  },
  clearFilters: {
    id: "codexSecurity.workbench.scans.filters.clear.label",
    defaultMessage: "Clear filters",
    description:
      "Action that resets repository, scan type, and status filters and returns to the first scan-history page.",
  },
  searchScans: {
    id: "codexSecurity.workbench.scans.search",
    defaultMessage: "Search scans",
    description:
      "Accessible label and placeholder for searching all authorized scan history by scan ID, repository ID, commit, or branch.",
  },
  repositoryFilter: {
    id: "codexSecurity.workbench.scans.repositoryFilter",
    defaultMessage: "Repository",
    description: "Label for the repository filter in Security scan history.",
  },
  allRepositories: {
    id: "codexSecurity.workbench.scans.allRepositories",
    defaultMessage: "All repositories",
    description:
      "Repository filter option that shows authorized scan history across repositories.",
  },
  statusFilter: {
    id: "codexSecurity.workbench.scans.statusFilter",
    defaultMessage: "Status",
    description: "Label for the execution status filter in scan history.",
  },
  allStatuses: {
    id: "codexSecurity.workbench.scans.allStatuses",
    defaultMessage: "All statuses",
    description: "Status filter option that includes every scan status.",
  },
  active: {
    id: "codexSecurity.workbench.scans.active",
    defaultMessage: "Active",
    description: "Status filter option for queued and running scans.",
  },
  preparingEnvironment: {
    id: "codexSecurity.workbench.scans.status.preparingEnvironment",
    defaultMessage: "Preparing environment",
    description:
      "Scan status while its environment configuration is selected or generated before execution starts.",
  },
  preparingEnvironmentDescription: {
    id: "codexSecurity.workbench.scans.detail.preparingEnvironment",
    defaultMessage:
      "We’re setting up an environment to scan this repository. Scanning will start automatically.",
    description:
      "Explanation while a queued scan waits for its environment configuration. No user action is needed.",
  },
  queued: {
    id: "codexSecurity.workbench.scans.status.queued",
    defaultMessage: "Queued",
    description: "Execution status for a scan that has not started yet.",
  },
  running: {
    id: "codexSecurity.workbench.scans.status.running",
    defaultMessage: "Running",
    description: "Execution status for a scan that is running.",
  },
  timedOut: {
    id: "codexSecurity.workbench.scans.status.timeout",
    defaultMessage: "Timed out",
    description:
      "Scan history status for a commit scan past its run limit with an unknown final result.",
  },
  timeoutTooltip: {
    id: "codexSecurity.workbench.scans.status.timeout.tooltip",
    defaultMessage:
      "This scan exceeded its time limit without reporting a final result. Its duration is unknown.",
    description:
      "Tooltip explaining the Timed out status and missing duration in scan history.",
  },
  preparing: {
    id: "codexSecurity.workbench.scans.status.preparing",
    defaultMessage: "Preparing",
    description:
      "Execution status for a scan preparing its approved environment.",
  },
  validatingOutput: {
    id: "codexSecurity.workbench.scans.status.validatingOutput",
    defaultMessage: "Validating output",
    description: "Execution status for a scan whose report is being validated.",
  },
  cancelRequested: {
    id: "codexSecurity.workbench.scans.status.cancelRequested",
    defaultMessage: "Cancel requested",
    description:
      "Execution status for a scan whose owner requested cancellation.",
  },
  executionDuration: {
    id: "codexSecurity.workbench.scans.detail.executionDuration",
    defaultMessage: "Execution duration",
    description:
      "Time the scanner ran, excluding later processing of findings.",
  },
  completed: {
    id: "codexSecurity.workbench.scans.detail.completed",
    defaultMessage: "Completed",
    description:
      "Scan detail status after execution has ended and no processing step is reported as active. The final findings count can still be unknown.",
  },
  scanningFinished: {
    id: "codexSecurity.workbench.scans.status.scanningFinished",
    defaultMessage: "Scan finished",
    description:
      "Status badge in scan lists and details, or filter for scans whose execution has finished. This does not confirm that all findings are published; Results ready is the status for verified result completion.",
  },
  inProgress: {
    id: "codexSecurity.workbench.scans.progressCard.status",
    defaultMessage: "Scan in progress",
    description:
      "Status badge for an active repository or continuous security scan.",
  },
  failed: {
    id: "codexSecurity.workbench.scans.status.failed",
    defaultMessage: "Failed",
    description: "Execution status for an unsuccessful scan.",
  },
  canceled: {
    id: "codexSecurity.workbench.scans.status.canceled",
    defaultMessage: "Canceled",
    description: "Execution status for a canceled scan.",
  },
  scan: {
    id: "codexSecurity.workbench.scans.column.scan",
    defaultMessage: "Scan",
    description:
      "Column containing the environment, run identifier, repository, and revision for a Security scan.",
  },
  sortScan: {
    id: "codexSecurity.workbench.scans.sortScan",
    defaultMessage: "Sort by scan",
    description:
      "Accessible action for sorting the current scan-history page by environment and revision.",
  },
  status: {
    id: "codexSecurity.workbench.scans.column.status",
    defaultMessage: "Status",
    description: "Column containing the current scan execution status.",
  },
  started: {
    id: "codexSecurity.workbench.scans.column.started",
    defaultMessage: "Started",
    description: "Column containing the start time of a scan.",
  },
  sortStarted: {
    id: "codexSecurity.workbench.scans.sortStarted",
    defaultMessage: "Sort by start time",
    description:
      "Accessible action for sorting the current scan-history page by start time.",
  },
  sortOrder: {
    id: "codexSecurity.workbench.scans.sortOrder",
    defaultMessage:
      "{field}, {direction, select, asc {ascending} other {descending}}",
    description:
      "A scan sorting option combining its existing field label and direction.",
  },
  duration: {
    id: "codexSecurity.workbench.scans.column.duration",
    defaultMessage: "Duration",
    description: "Column containing the elapsed scan duration.",
  },
  initiatedBy: {
    id: "codexSecurity.workbench.scans.detail.initiatedBy",
    defaultMessage: "Initiated by",
    description: "Metadata label for the person who initiated a scan.",
  },
  repository: {
    id: "codexSecurity.workbench.scans.column.repository",
    defaultMessage: "Repository",
    description: "Metadata label for a scan's repository.",
  },
  commit: {
    id: "codexSecurity.workbench.scans.column.commit",
    defaultMessage: "Commit",
    description: "Metadata label for the revision reviewed by a scan.",
  },
  previous: {
    id: "codexSecurity.workbench.scans.previous",
    defaultMessage: "Previous",
    description: "Button that loads the previous scan-history page.",
  },
  next: {
    id: "codexSecurity.workbench.scans.next",
    defaultMessage: "Next",
    description: "Button that loads the next scan-history page.",
  },
  onDemand: {
    id: "codexSecurity.workbench.scans.trigger.manual",
    defaultMessage: "On demand",
    description: "Label for a scan started manually by a user.",
  },
  newCommit: {
    id: "codexSecurity.workbench.scans.trigger.newCommit",
    defaultMessage: "New commit",
    description: "Label for a commit scan started by a newly observed commit.",
  },
  scheduled: {
    id: "codexSecurity.workbench.scans.trigger.schedule",
    defaultMessage: "Scheduled",
    description: "Label for a scan started by a schedule.",
  },
});
