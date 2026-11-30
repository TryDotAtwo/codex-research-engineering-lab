import { defineMessages, FormattedMessage } from "react-intl";
import { detectReportFormat } from "./report-format";
import type { UploadedReportFile } from "./report-upload";

export async function inspectImportFormat(
  selection: File,
  maxBytes: number,
  restored: UploadedReportFile | null,
) {
  // A file chosen after reload must match the saved original before its format
  // or tenant can be used to process that original.
  if (restored && selection.size <= maxBytes) {
    if (selection.size !== restored.sizeBytes)
      return { kind: "mismatch" } as const;
    const hash = new Uint8Array(
      await crypto.subtle.digest("SHA-256", await selection.arrayBuffer()),
    );
    if (
      Array.from(hash, (byte) => byte.toString(16).padStart(2, "0")).join(
        "",
      ) !== restored.sha256
    )
      return { kind: "mismatch" } as const;
  }
  return detectReportFormat(selection, maxBytes);
}

type Detection = Awaited<ReturnType<typeof inspectImportFormat>>;

const formatProblems = defineMessages({
  disabled: {
    id: "defenseFactory.reportImport.format.disabled",
    defaultMessage: "This workspace doesn’t accept this report format.",
    description: "Explain why the selected report cannot be processed.",
  },
  mixed: {
    id: "defenseFactory.reportImport.format.mixed",
    defaultMessage:
      "This report contains more than one scanner format. Choose an export from a single scanner.",
    description: "Explain why the selected report cannot be processed.",
  },
  size: {
    id: "defenseFactory.reportImport.format.size",
    defaultMessage: "This report exceeds the workspace size limit.",
    description: "Explain why the selected report cannot be processed.",
  },
  incomplete: {
    id: "defenseFactory.reportImport.format.incomplete",
    defaultMessage:
      "This export is incomplete. Choose a complete scanner report.",
    description: "Explain why the selected report cannot be processed.",
  },
  "wiz-export": {
    id: "defenseFactory.reportImport.format.wiz-export",
    defaultMessage:
      "Choose a Wiz Vulnerability Findings JSON export with Detailed columns. Raw Events and SAST exports aren’t supported.",
    description: "Explain why the selected report cannot be processed.",
  },
  unreadable: {
    id: "defenseFactory.reportImport.format.unreadable",
    defaultMessage: "Couldn’t read this report. Choose the file again.",
    description: "Explain why the selected report cannot be processed.",
  },
  unrecognized: {
    id: "defenseFactory.reportImport.format.unrecognized",
    defaultMessage:
      "Unrecognized report format. Choose another scanner export.",
    description: "Explain why the selected report cannot be processed.",
  },
});

export function ReportFormatNotice({
  detection,
  label,
  checking,
  failed,
}: {
  detection: Detection | undefined;
  label?: string;
  checking: boolean;
  failed: boolean;
}) {
  if (checking)
    return (
      <FormattedMessage
        id="defenseFactory.reportImport.detectingFormat"
        defaultMessage="Checking report format…"
        description="Inspecting the selected scanner report."
      />
    );
  if (label)
    return (
      <FormattedMessage
        id="defenseFactory.reportImport.reportFormat"
        defaultMessage="Report format: {label}"
        values={{ label }}
        description="Format of the selected or reopened report."
      />
    );
  if (!failed && (!detection || detection.kind === "mismatch")) return null;
  const reason =
    detection?.kind === "detected"
      ? "disabled"
      : detection && "reason" in detection
        ? detection.reason
        : "unreadable";
  return (
    <p role="alert">
      <FormattedMessage {...formatProblems[reason]} />
    </p>
  );
}
