import {
  scannerOccurrenceLabels,
  ScannerOccurrenceRow,
} from "./scanner-occurrence-row";
import { Checkbox } from "@oai/ds/ui/checkbox";
import { useState } from "react";
import { FormattedMessage } from "react-intl";

import type { DefenseFactoryImportJobRequest } from "./native-imports";
import { maxNativeWizFindingCheckouts } from "./scanner-selection-request";
import type { SelectedScannerFinding } from "./scanner-assessment-targets";
import { WorkbenchButton } from "./workbench/controls";

export type ReviewedCheckout = NonNullable<
  DefenseFactoryImportJobRequest["reviewed_groups"]
>[number];

export function WizCheckoutRecipients({
  checkout,
  findings,
  onApply,
  onCancel,
}: {
  checkout: ReviewedCheckout;
  findings: ReadonlyMap<string, SelectedScannerFinding>;
  onApply: (findings: Map<string, SelectedScannerFinding>) => void;
  onCancel: () => void;
}) {
  const [selected, setSelected] = useState(new Set<string>());
  const available = scannerOccurrenceLabels(
    Array.from(findings, ([id, { name }]) => ({ id, name })),
    true,
  ).filter(({ id }) => !findings.get(id)?.choice);
  const overLimit =
    findings.size - available.length + selected.size >
    maxNativeWizFindingCheckouts;

  function apply() {
    const { repo_id, repo_connector_id, commit_sha, repository_name } =
      checkout;
    const choice = {
      repositoryName: repository_name,
      target: { repo_id, repo_connector_id, commit_sha },
    };
    const next = new Map(findings);
    for (const id of selected) next.set(id, { ...findings.get(id)!, choice });
    onApply(next);
  }

  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="font-medium">
        <FormattedMessage
          id="defenseFactory.wiz.selectRecipients"
          defaultMessage="Choose findings for this repository and commit"
        />
      </legend>
      <p className="break-all">
        {checkout.repository_name}
        <code className="block text-xs text-secondary">
          {checkout.commit_sha}
        </code>
      </p>
      <label className="flex items-center gap-2">
        <Checkbox
          checked={
            selected.size === available.length
              ? true
              : selected.size
                ? "indeterminate"
                : false
          }
          onCheckedChange={(checked) =>
            setSelected(
              new Set(checked === true ? available.map(({ id }) => id) : []),
            )
          }
        />
        <FormattedMessage
          id="defenseFactory.wiz.selectUnassigned"
          defaultMessage="{count, plural, one {Select # available finding} other {Select all # available findings}}"
          values={{ count: available.length }}
        />
      </label>
      <div className="max-h-64 divide-y divide-token-border-light overflow-y-auto">
        {available.map((row) => (
          <ScannerOccurrenceRow key={row.id} row={row}>
            <Checkbox
              aria-label={row.name}
              checked={selected.has(row.id)}
              onCheckedChange={(checked) => {
                const next = new Set(selected);
                if (checked === true) next.add(row.id);
                else next.delete(row.id);
                setSelected(next);
              }}
            />
          </ScannerOccurrenceRow>
        ))}
      </div>
      {overLimit && (
        <p role="alert">
          <FormattedMessage
            id="defenseFactory.wiz.checkoutLimit"
            defaultMessage="You can assign a repository and commit to at most {limit} findings per import. Select fewer findings."
            values={{ limit: maxNativeWizFindingCheckouts }}
          />
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <WorkbenchButton disabled={!selected.size || overLimit} onClick={apply}>
          <FormattedMessage
            id="defenseFactory.wiz.applyCheckoutCount"
            defaultMessage="{count, plural, one {Apply to # finding} other {Apply to # findings}}"
            values={{ count: selected.size }}
          />
        </WorkbenchButton>
        <WorkbenchButton color="ghost" onClick={onCancel}>
          <FormattedMessage
            id="defenseFactory.scanner.cancelRepository"
            defaultMessage="Cancel"
          />
        </WorkbenchButton>
      </div>
    </fieldset>
  );
}
