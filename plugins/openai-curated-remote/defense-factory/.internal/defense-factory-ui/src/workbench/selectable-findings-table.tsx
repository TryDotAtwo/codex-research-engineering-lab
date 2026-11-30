import { X } from "@oai/ds/icons/x";
import { Checkbox } from "@oai/ds/ui/checkbox";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { useCloud } from "../app-context";
import {
  generateBulkFindingFixes,
  type BulkFindingFixOutcome,
} from "./bulk-finding-fixes";
import { WorkbenchButton, WorkbenchLink } from "./controls";
import { FindingsTableView } from "./findings-table";
import { OPEN_FINDING_STATUSES } from "./findings-utils";

const MAX_SELECTED_FINDINGS = 10;

export function SelectableFindingsTable(
  table: ComponentProps<typeof FindingsTableView>,
) {
  const cloud = useCloud();
  const cache = useQueryClient();
  const intl = useIntl();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [result, setResult] = useState<Map<string, BulkFindingFixOutcome>>();
  const [busy, setBusy] = useState(false);
  const lastToggledId = useRef<string | null>(null);
  // Checkbox reports the new checked state without the originating click.
  const shiftClick = useRef(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  const eligible = new Set(
    (table.findingsQuery.error ? [] : (table.findingsQuery.data?.items ?? []))
      .filter(
        (finding) =>
          OPEN_FINDING_STATUSES.includes(finding.status) &&
          finding.hasFixContext,
      )
      .map((finding) => finding.id),
  );
  // Admission can move a finding out of the current filter before dispatch
  // fails. Retain those selected failures for same-key retries until cleared.
  const retainSelection = (id: string) =>
    eligible.has(id) || result?.get(id) === "failed";
  const selection = [...selected].filter(retainSelection);
  const selectionLimit = Math.min(
    MAX_SELECTED_FINDINGS,
    new Set([...eligible, ...selection]).size,
  );
  const retrying =
    selection.length > 0 &&
    selection.every((id) => result?.get(id) === "failed");

  function toggleFinding(id: string, checked: boolean) {
    const ids = [...eligible];
    const anchor =
      shiftClick.current && lastToggledId.current !== null
        ? ids.indexOf(lastToggledId.current)
        : -1;
    const target = ids.indexOf(id);
    const range =
      anchor === -1
        ? [id]
        : ids.slice(Math.min(anchor, target), Math.max(anchor, target) + 1);
    // Fill from the anchor toward the click when the range exceeds the limit.
    if (anchor > target) range.reverse();
    lastToggledId.current = id;
    shiftClick.current = false;
    setSelected((previous) => {
      const next = new Set([...previous].filter(retainSelection));
      for (const findingId of range) {
        if (!checked) next.delete(findingId);
        else if (next.size < selectionLimit) next.add(findingId);
      }
      return next;
    });
  }

  async function submit() {
    if (active.current || !selection.length) return;
    lastToggledId.current = null;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    try {
      const outcomes = await generateBulkFindingFixes({
        ids: selection,
        cloud,
        cache,
        signal: controller.signal,
        retryIds: new Set(
          selection.filter((id) => result?.get(id) === "failed"),
        ),
      });
      if (!controller.signal.aborted) {
        setResult(outcomes);
        setSelected(
          new Set(
            [...outcomes]
              .filter(([, state]) => state === "failed")
              .map(([id]) => id),
          ),
        );
      }
    } finally {
      active.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  const totals = { requested: 0, existing: 0, unavailable: 0, failed: 0 };
  for (const state of result?.values() ?? []) totals[state]++;
  return (
    <>
      <FindingsTableView
        {...table}
        selection={{
          selectedFindingIds: new Set(selection),
          renderCheckbox: (finding, title) => (
            <div
              className="contents"
              onClickCapture={(event) => {
                shiftClick.current = event.shiftKey;
              }}
            >
              <Checkbox
                aria-label={intl.formatMessage(
                  {
                    id: "defenseFactory.bulkFix.selectFinding",
                    defaultMessage: "Select {title}",
                    description:
                      "Select the finding with this title for Cloud fix generation.",
                  },
                  { title },
                )}
                checked={selection.includes(finding.id)}
                disabled={
                  busy ||
                  !eligible.has(finding.id) ||
                  (!selected.has(finding.id) &&
                    selection.length >= selectionLimit)
                }
                onCheckedChange={(checked) =>
                  toggleFinding(finding.id, checked)
                }
              />
            </div>
          ),
        }}
      />
      {selection.length || result || busy ? (
        <div className="df-findings-bulk-bar">
          <div className="df-findings-bulk-status" role="status">
            {busy ? (
              <FormattedMessage
                id="defenseFactory.bulkFix.requesting"
                defaultMessage="Requesting fixes…"
                description="A batch of Cloud fix requests is being submitted."
              />
            ) : result && (retrying || !selection.length) ? (
              <FormattedMessage
                id="defenseFactory.bulkFix.result"
                defaultMessage="{requested, plural, =0 {} one {Fix requested for # finding. } other {Fix requested for # findings. }}{existing, plural, =0 {} one {# already has a fix. } other {# already have fixes. }}{unavailable, plural, =0 {} other {# unavailable. }}{failed, plural, =0 {} other {# failed.}}"
                description="Counts of selected findings by outcome after submitting a batch. Only failed requests are selected for retry."
                values={totals}
              />
            ) : (
              <FormattedMessage
                id="defenseFactory.bulkFix.selected"
                defaultMessage="{selected, number} of {eligible, number} selected"
                description="Number of selected findings and the maximum selectable on this page."
                values={{
                  selected: selection.length,
                  eligible: selectionLimit,
                }}
              />
            )}
          </div>
          <WorkbenchButton
            type="button"
            color="outlineSurface"
            size="iconCircleSm"
            disabled={busy}
            aria-label={intl.formatMessage({
              id: "defenseFactory.bulkFix.clear",
              defaultMessage: "Clear selection",
              description:
                "Clear the selected findings and dismiss the bulk fix toolbar.",
            })}
            onClick={() => {
              lastToggledId.current = null;
              setSelected(new Set());
              setResult(undefined);
            }}
          >
            <X aria-hidden="true" className="size-4" />
          </WorkbenchButton>
          {selection.length || busy ? (
            <WorkbenchButton
              type="button"
              size="compact"
              radius="full"
              loading={busy}
              onClick={() => void submit()}
            >
              {retrying ? (
                <FormattedMessage
                  id="defenseFactory.bulkFix.retry"
                  defaultMessage="Retry ({count, number})"
                  description="Retry the selected fix requests that failed. The count is the number to retry."
                  values={{ count: selection.length }}
                />
              ) : (
                <FormattedMessage
                  id="defenseFactory.bulkFix.generate"
                  defaultMessage="Generate fix"
                  description="Request a proposed Cloud fix for each selected finding."
                />
              )}
            </WorkbenchButton>
          ) : null}
          {result && (totals.requested > 0 || totals.existing > 0) ? (
            <WorkbenchLink to="/fixes" size="compact" color="outlineSurface">
              <FormattedMessage
                id="defenseFactory.bulkFix.view"
                defaultMessage="View fixes"
                description="Open the Cloud Fixes page after bulk generation."
              />
            </WorkbenchLink>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
