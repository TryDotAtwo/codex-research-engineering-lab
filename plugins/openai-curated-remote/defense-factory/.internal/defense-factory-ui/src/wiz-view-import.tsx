import { FormattedMessage } from "react-intl";

import type { SelectedScannerFinding } from "./scanner-assessment-targets";
import type { ScannerImportResult } from "./native-scanner-imports";
import { WorkbenchButton } from "./workbench/controls";

type Matches = Extract<ScannerImportResult, { status: "preview" }>["wiz_view"];

/** Restore only selections present in the complete, refreshed Wiz view. */
export function reconcileWizSelection(
  previous: ReadonlyMap<string, SelectedScannerFinding>,
  matches: NonNullable<Matches>,
  page: readonly { id: string; name: string }[],
) {
  const ids = new Set(matches.occurrence_ids);
  const names = new Map(page.map(({ id, name }) => [id, name]));
  const retained = new Map<string, SelectedScannerFinding>();
  for (const [id, row] of previous) {
    if (ids.has(id)) retained.set(id, { ...row, name: names.get(id) ?? id });
  }
  return retained;
}

export function WizViewImport({
  matches,
  disabled,
  onReview,
}: {
  matches: Matches;
  disabled: boolean;
  onReview: (ids: string[]) => void;
}) {
  if (!matches) return null;
  return (
    <>
      {matches.occurrence_ids.length > 0 && (
        <p className="text-secondary">
          <FormattedMessage
            id="defenseFactory.wiz.supportedMatches"
            defaultMessage="{count, plural, one {# supported finding matches this Wiz view.} other {# supported findings match this Wiz view.}}"
            values={{ count: matches.occurrence_ids.length }}
          />
        </p>
      )}
      {matches.unsupported_count > 0 && (
        <p className="text-secondary">
          <FormattedMessage
            id="defenseFactory.wiz.unsupportedMatches"
            defaultMessage="{count, plural, one {# unsupported occurrence was excluded.} other {# unsupported occurrences were excluded.}}"
            values={{ count: matches.unsupported_count }}
          />
        </p>
      )}
      {matches.occurrence_ids.length > 0 && (
        <WorkbenchButton
          color="ghostSecondary"
          disabled={disabled}
          onClick={() => onReview(matches.occurrence_ids)}
        >
          <FormattedMessage
            id="defenseFactory.wiz.importAllMatches"
            defaultMessage="Import all matching findings"
          />
        </WorkbenchButton>
      )}
    </>
  );
}
