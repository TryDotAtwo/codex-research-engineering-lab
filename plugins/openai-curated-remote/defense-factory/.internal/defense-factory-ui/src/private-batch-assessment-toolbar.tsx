import { X } from "@oai/ds/icons/x";
import { Checkbox } from "@oai/ds/ui/checkbox";
import { useEffect, useRef, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import type { PrivateImportIdentity } from "./private-import-scope";
import {
  assessSelectedPrivateFindings,
  PRIVATE_BATCH_ASSESSMENT_LIMIT,
  type PrivateAssessmentIneligibility,
  type PrivateBatchAssessmentOutcome,
  type PrivateBatchAssessmentProgress,
  type SelectedPrivateFinding,
} from "./private-batch-assessment";
import { WorkbenchButton } from "./workbench/controls";

export function usePrivateBatchAssessmentController({
  scope,
  initial = [],
  resetKey,
}: {
  scope: PrivateImportIdentity;
  initial?: readonly SelectedPrivateFinding[];
  resetKey?: string | null;
}) {
  const [selected, setSelected] = useState(
    () => new Map(initial.map((finding) => [finding.id, finding])),
  );
  const [progress, setProgress] = useState(
    new Map<string, PrivateBatchAssessmentProgress>(),
  );
  const [results, setResults] =
    useState<Map<string, PrivateBatchAssessmentOutcome>>();
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  const currentResetKey = useRef(resetKey);
  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    if (resetKey === undefined || currentResetKey.current === resetKey) return;
    currentResetKey.current = resetKey;
    active.current?.abort();
    active.current = null;
    setSelected(new Map());
    setProgress(new Map());
    setResults(undefined);
    setBusy(false);
  }, [resetKey]);

  const items = [...selected.values()];
  const selectedIds = new Set(selected.keys());
  const eligible = items.filter(
    (finding) => finding.eligibility.status === "eligible",
  );
  const failed = eligible.filter(
    (finding) => results?.get(finding.id)?.status === "failed",
  );
  const retrying = Boolean(results && failed.length > 0);
  const locked = busy || results !== undefined;

  async function submit() {
    if (active.current) return;
    const requested = retrying ? failed : eligible;
    if (!requested.length) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    try {
      const outcomes = await assessSelectedPrivateFindings({
        findings: requested,
        scope,
        signal: controller.signal,
        onProgress: (findingId, state) =>
          setProgress((current) => new Map(current).set(findingId, state)),
      });
      if (!controller.signal.aborted) {
        setResults((current) => {
          const next = new Map(current);
          for (const [id, outcome] of outcomes) next.set(id, outcome);
          return next;
        });
      }
    } finally {
      if (active.current === controller) active.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return {
    items,
    selectedIds,
    progress,
    results,
    busy,
    locked,
    atLimit: selected.size >= PRIVATE_BATCH_ASSESSMENT_LIMIT,
    has: (id: string) => selected.has(id),
    toggle: (finding: SelectedPrivateFinding, checked: boolean) => {
      if (locked) return;
      setSelected((previous) => {
        const next = new Map(previous);
        if (checked) {
          if (
            next.has(finding.id) ||
            next.size < PRIVATE_BATCH_ASSESSMENT_LIMIT
          )
            next.set(finding.id, finding);
        } else next.delete(finding.id);
        return next;
      });
    },
    clear: () => {
      if (busy) return;
      setSelected(new Map());
      setProgress(new Map());
      setResults(undefined);
    },
    submit,
  };
}

export type PrivateBatchAssessmentController = ReturnType<
  typeof usePrivateBatchAssessmentController
>;

export function PrivateBatchAssessmentCheckbox({
  finding,
  controller,
  disabled = false,
  onCheckedChange,
}: {
  finding: SelectedPrivateFinding;
  controller: PrivateBatchAssessmentController;
  disabled?: boolean;
  onCheckedChange?: (checked: boolean) => void;
}) {
  const intl = useIntl();
  const checked = controller.has(finding.id);
  return (
    <Checkbox
      aria-label={intl.formatMessage(
        {
          id: "defenseFactory.privateBatchAssessment.selectFinding",
          defaultMessage: "Select {title} for assessment",
          description:
            "Select a private imported finding for an explicit batch assessment.",
        },
        { title: finding.title },
      )}
      checked={checked}
      disabled={
        disabled || controller.locked || (!checked && controller.atLimit)
      }
      onCheckedChange={(value) => {
        if (onCheckedChange) onCheckedChange(value);
        else controller.toggle(finding, value);
      }}
    />
  );
}

function reasonMessage(reason: PrivateAssessmentIneligibility) {
  switch (reason) {
    case "repository-unconfirmed":
      return (
        <FormattedMessage
          id="defenseFactory.privateBatchAssessment.repositoryUnconfirmed"
          defaultMessage="Review and confirm a saved repository mapping."
          description="A batch assessment row needs an explicit saved repository target."
        />
      );
    case "revision-unconfirmed":
      return (
        <FormattedMessage
          id="defenseFactory.privateBatchAssessment.revisionUnconfirmed"
          defaultMessage="Confirm a full repository commit."
          description="A batch assessment row needs an explicit 40-character commit."
        />
      );
    case "pending-selection-mismatch":
      return (
        <FormattedMessage
          id="defenseFactory.privateBatchAssessment.pendingMismatch"
          defaultMessage="Finish or recover the earlier assessment selection first."
          description="A recoverable request belongs to a different explicit selection."
        />
      );
    case "selection-limit":
      return (
        <FormattedMessage
          id="defenseFactory.privateBatchAssessment.selectionLimit"
          defaultMessage="The batch limit is 10 findings."
          description="The selected row exceeds the supported batch size."
        />
      );
    case "selection-changed":
      return (
        <FormattedMessage
          id="defenseFactory.privateBatchAssessment.selectionChanged"
          defaultMessage="Evidence, repository access, or the saved mapping changed."
          description="The explicit batch selection is no longer current."
        />
      );
  }
}

export function PrivateBatchAssessmentProgressLabel({
  progress,
}: {
  progress: PrivateBatchAssessmentProgress;
}) {
  switch (progress.status) {
    case "waiting":
      return (
        <FormattedMessage
          id="defenseFactory.privateBatchAssessment.waiting"
          defaultMessage="Waiting"
          description="A selected assessment is waiting for the bounded dispatcher."
        />
      );
    case "starting":
      return (
        <FormattedMessage
          id="defenseFactory.privateBatchAssessment.starting"
          defaultMessage="Starting"
          description="An assessment request is being submitted."
        />
      );
    case "started":
      return (
        <FormattedMessage
          id="defenseFactory.privateBatchAssessment.started"
          defaultMessage="Assessing"
          description="The assessment was accepted and is running asynchronously."
        />
      );
    case "failed":
      return (
        <FormattedMessage
          id="defenseFactory.privateBatchAssessment.failed"
          defaultMessage="Retry available"
          description="The assessment request was not confirmed and can be retried."
        />
      );
    case "ineligible":
      return reasonMessage(progress.reason);
  }
}

function progressFor(
  finding: SelectedPrivateFinding,
  progress: ReadonlyMap<string, PrivateBatchAssessmentProgress>,
) {
  return (
    progress.get(finding.id) ??
    (finding.eligibility.status === "ineligible"
      ? ({
          status: "ineligible",
          reason: finding.eligibility.reason,
        } as const)
      : ({ status: "waiting" } as const))
  );
}

export function PrivateBatchAssessmentRowProgress({
  findingId,
  controller,
}: {
  findingId: string;
  controller: PrivateBatchAssessmentController;
}) {
  const finding = controller.items.find((item) => item.id === findingId);
  if (!finding) return null;
  return (
    <PrivateBatchAssessmentProgressLabel
      progress={progressFor(finding, controller.progress)}
    />
  );
}

export function PrivateBatchAssessmentToolbar({
  controller,
  onOpenAssessment,
  onClear,
  selectionPending = false,
}: {
  controller: PrivateBatchAssessmentController;
  onOpenAssessment?: (findingId: string, assessmentId: string) => void;
  onClear?: () => void;
  selectionPending?: boolean;
}) {
  const intl = useIntl();
  const [expanded, setExpanded] = useState(true);
  const { items, progress, results, busy, clear, submit } = controller;
  if (!items.length) return null;
  const eligible = items.filter(
    (finding) => finding.eligibility.status === "eligible",
  );
  const failed = eligible.filter(
    (finding) => results?.get(finding.id)?.status === "failed",
  );
  const retrying = Boolean(results && failed.length > 0);
  const totals = { started: 0, failed: 0, ineligible: 0 };
  for (const finding of items) {
    const state = progress.get(finding.id);
    if (state?.status === "started") totals.started++;
    else if (state?.status === "failed") totals.failed++;
    else if (
      state?.status === "ineligible" ||
      finding.eligibility.status === "ineligible"
    )
      totals.ineligible++;
  }
  return (
    <section
      className="df-findings-bulk-bar flex-col items-stretch"
      aria-label={intl.formatMessage({
        id: "defenseFactory.privateBatchAssessment.label",
        defaultMessage: "Selected private finding assessments",
        description:
          "Accessible label for batch assessment controls and progress.",
      })}
    >
      <div className="flex w-full flex-wrap items-center gap-2">
        <div className="df-findings-bulk-status flex-1" role="status">
          {results ? (
            <FormattedMessage
              id="defenseFactory.privateBatchAssessment.results"
              defaultMessage="{started, plural, =0 {} one {# assessing. } other {# assessing. }}{failed, plural, =0 {} other {# failed. }}{ineligible, plural, =0 {} other {# need action.}}"
              description="Per-outcome summary after a private assessment batch."
              values={totals}
            />
          ) : (
            <FormattedMessage
              id="defenseFactory.privateBatchAssessment.selected"
              defaultMessage="{selected, plural, one {# imported finding selected} other {# imported findings selected}} · {eligible, number} eligible · {ineligible, number} need action"
              description="Selected and eligible private imported findings before batch assessment."
              values={{
                selected: items.length,
                eligible: eligible.length,
                ineligible: items.length - eligible.length,
              }}
            />
          )}
        </div>
        <WorkbenchButton
          type="button"
          color="ghost"
          size="compact"
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? (
            <FormattedMessage
              id="defenseFactory.privateBatchAssessment.hide"
              defaultMessage="Hide findings"
              description="Collapse the selected assessment row list."
            />
          ) : (
            <FormattedMessage
              id="defenseFactory.privateBatchAssessment.view"
              defaultMessage="View findings"
              description="Expand the selected assessment row list."
            />
          )}
        </WorkbenchButton>
        <WorkbenchButton
          type="button"
          color="outlineSurface"
          size="iconCircleSm"
          disabled={busy}
          aria-label={intl.formatMessage({
            id: "defenseFactory.privateBatchAssessment.clear",
            defaultMessage: "Clear assessment selection",
            description:
              "Clear private imported findings selected for assessment.",
          })}
          onClick={onClear ?? clear}
        >
          <X aria-hidden="true" className="size-4" />
        </WorkbenchButton>
        {(retrying ||
          (!results && eligible.length > 0 && !selectionPending)) && (
          <WorkbenchButton
            type="button"
            size="compact"
            radius="full"
            loading={busy}
            onClick={() => void submit()}
          >
            {retrying ? (
              <FormattedMessage
                id="defenseFactory.privateBatchAssessment.retry"
                defaultMessage="Retry ({count, number})"
                description="Retry only unconfirmed assessment requests with their original request IDs."
                values={{ count: failed.length }}
              />
            ) : (
              <FormattedMessage
                id="defenseFactory.privateBatchAssessment.assess"
                defaultMessage="Assess ({count, number})"
                description="Start private assessments for the eligible selected findings."
                values={{ count: eligible.length }}
              />
            )}
          </WorkbenchButton>
        )}
      </div>
      {expanded && (
        <ul className="w-full divide-y divide-token-border-light">
          {items.map((finding) => {
            const state = progressFor(finding, progress);
            return (
              <li
                key={finding.id}
                className="flex min-w-0 flex-wrap items-center gap-3 py-2 text-sm"
              >
                <span className="min-w-0 flex-1 truncate font-medium">
                  {finding.title}
                </span>
                <span className="text-secondary">
                  <PrivateBatchAssessmentProgressLabel progress={state} />
                </span>
                {state.status === "started" && onOpenAssessment ? (
                  <WorkbenchButton
                    type="button"
                    color="outlineSurface"
                    size="compact"
                    onClick={() =>
                      onOpenAssessment(finding.id, state.assessmentId)
                    }
                  >
                    <FormattedMessage
                      id="defenseFactory.privateBatchAssessment.open"
                      defaultMessage="View"
                      description="Open the accepted private assessment."
                    />
                  </WorkbenchButton>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
