import { DotsHorizontal } from "@oai/ds/icons/dots-horizontal";
import { Menu } from "@oai/ds/ui/menu";
import { useId, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { WorkbenchButton, WorkbenchLink } from "./workbench/controls";
import { publishedFindingPath, type PublishedMembership } from "./published-finding";
import { shortHash } from "./workbench/findings-utils";
import { CRITICALITY_MESSAGES } from "./workbench/messages";
import type { ActiveAssessmentStatus } from "./private-assessment-selection";
import type { FindingCriticality } from "./workbench/types";

import { AssessmentRevisionPicker, type AssessmentRepository } from "./assessment-revision-picker";

type Disposition = "reportable" | "suppressed" | "not_applicable" | "deferred";

type Result = {
  disposition: Disposition;
  rationale: string;
  commitSha: string;
};

type Props = {
  deferredSetupSearch?: string;
  repositoryName?: string;
  repositoryId?: string;
  reportedSeverity: FindingCriticality | null;
  result?: Result;
  publication?: PublishedMembership;
  repeatPublication?: () => void;
  publicationEnabled: boolean;
  pending?: "starting" | "publishing" | ActiveAssessmentStatus;
  error?: { message: string; retry: () => void; retryLabel: string };
  repository?: AssessmentRepository;
  initialCommit: string;
  assess: (commit: string) => void;
  destinations?: ReadonlyArray<{ id: string; label: string }>;
  publish: (severity: FindingCriticality, destinationId: string) => void;
};

function AssessmentRevisionDetails({
  commit,
  assessed = false,
  repositoryName,
  repositoryId,
}: {
  commit: string;
  assessed?: boolean;
  repositoryName?: string;
  repositoryId?: string;
}) {
  return (
    <details className="text-xs text-secondary">
      <summary className="cursor-pointer">
        {repositoryName && <span>{repositoryName} · </span>}
        {assessed ? (
          <FormattedMessage
            id="defenseFactory.privateAssessment.commit"
            defaultMessage="Assessed commit {sha}"
            description="Immutable revision actually assessed by the worker."
            values={{ sha: <code>{shortHash(commit)}</code> }}
          />
        ) : (
          <FormattedMessage
            id="defenseFactory.assessRevision.pinned"
            defaultMessage="Selected commit {sha}"
            description="Immutable commit saved with the assessment request."
            values={{ sha: <code>{shortHash(commit)}</code> }}
          />
        )}
      </summary>
      <dl className="mt-2 space-y-2 break-all">
        {repositoryId && (
          <div>
            <dt>
              <FormattedMessage
                id="defenseFactory.privateAssessment.repositoryId"
                defaultMessage="Repository ID"
                description="Technical identifier of the assessed repository."
              />
            </dt>
            <dd>
              <code>{repositoryId}</code>
            </dd>
          </div>
        )}
        <div>
          <dt>
            <FormattedMessage
              id="defenseFactory.privateAssessment.fullCommit"
              defaultMessage="Full commit SHA"
              description="Full identifier of the revision used for this assessment."
            />
          </dt>
          <dd>
            <code>{commit}</code>
          </dd>
        </div>
      </dl>
    </details>
  );
}

export function PrivateAssessmentActions({
  deferredSetupSearch,
  repositoryName,
  repositoryId,
  reportedSeverity,
  result,
  publication,
  repeatPublication,
  publicationEnabled,
  pending,
  error,
  initialCommit,
  repository,
  assess,
  destinations,
  publish,
}: Props) {
  const intl = useIntl();
  const headingId = useId();
  const [selection, setSelection] = useState<FindingCriticality>();
  const [selectedDestination, setSelectedDestination] = useState("");
  const destination = destinations?.find(
    (item) => item.id === selectedDestination,
  );
  const severity = reportedSeverity ?? selection;
  const locked = Boolean(error || pending || publication);
  return (
    <section
      className="min-w-0 space-y-3 break-words rounded-xl border border-default p-4 text-sm"
      aria-labelledby={headingId}
    >
      <h2 className="text-sm font-semibold" id={headingId}>
        {repositoryName && !result ? (
          <FormattedMessage
            id="defenseFactory.privateAssessment.heading"
            defaultMessage="Assessment for {repository}"
            description="Heading with the confirmed, authorized repository."
            values={{ repository: repositoryName }}
          />
        ) : (
          <FormattedMessage
            id="defenseFactory.privateAssessment.codexAssessment"
            defaultMessage="Codex assessment"
            description="Heading for the private Codex assessment of scanner evidence."
          />
        )}
      </h2>
      {result ? (
        <>
          <h3 className="text-lg font-semibold">
            <FormattedMessage
              id="defenseFactory.privateAssessment.disposition"
              defaultMessage="{value, select, reportable {Reportable} suppressed {Suppressed} not_applicable {Not applicable} deferred {Deferred} other {Unknown result}}"
              description="Disposition returned by the private assessment validator."
              values={{ value: result.disposition }}
            />
          </h3>
          <AssessmentRevisionDetails
            commit={result.commitSha}
            assessed
            repositoryName={repositoryName}
            repositoryId={repositoryId}
          />
          <p className="whitespace-pre-wrap break-words leading-6">
            {result.rationale}
          </p>
          {result.disposition !== "reportable" && (
            <p className="text-secondary">
              <FormattedMessage
                id="defenseFactory.privateAssessment.staysPrivate"
                defaultMessage="This result stays private."
                description="A non-reportable result cannot be published to shared findings."
              />
            </p>
          )}
          {result.disposition === "deferred" && (
            <div className="space-y-2">
              <p>
                <FormattedMessage
                  id="defenseFactory.privateAssessment.deferredEvidence"
                  defaultMessage="The scanner evidence and commit in this saved assessment are read-only."
                  description="A deferred assessment records the evidence and revision it used."
                />
              </p>
              {deferredSetupSearch ? (
                <WorkbenchLink
                  to={{
                    search: deferredSetupSearch,
                    hash: "#private-repository-and-environment",
                  }}
                >
                  <FormattedMessage
                    id="defenseFactory.privateAssessment.review"
                    defaultMessage="Review repository selection"
                    description="Review the evidence and target before a new assessment."
                  />
                </WorkbenchLink>
              ) : (
                <a href="#private-scanner-evidence" className="underline">
                  <FormattedMessage
                    id="defenseFactory.privateAssessment.reviewSavedEvidence"
                    defaultMessage="Review saved scanner evidence"
                    description="Read the original evidence for a deferred private assessment."
                  />
                </a>
              )}
            </div>
          )}
        </>
      ) : repository && !locked ? (
        <AssessmentRevisionPicker
          key={repository.scopeKey}
          repository={repository}
          onResolve={assess}
        />
      ) : initialCommit ? (
        <AssessmentRevisionDetails
          commit={initialCommit}
          repositoryId={repositoryId}
        />
      ) : null}
      {result?.disposition === "reportable" &&
        publicationEnabled &&
        !locked && (
          <>
            <label className="block text-sm">
              <FormattedMessage
                id="defenseFactory.privateAssessment.publishDestination"
                defaultMessage="Destination environment"
                description="Choose where the private result will be published."
              />
              <select
                className="mt-1 block"
                value={destination?.id ?? ""}
                disabled={!destinations?.length}
                onChange={(event) => setSelectedDestination(event.target.value)}
              >
                <option value="">
                  {intl.formatMessage({
                    id: "defenseFactory.privateAssessment.chooseDestination",
                    defaultMessage: "Select an authorized environment",
                    description:
                      "No publication destination is selected automatically.",
                  })}
                </option>
                {destinations?.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            {destinations?.length === 0 && (
              <p role="status">
                <FormattedMessage
                  id="defenseFactory.privateAssessment.noDestination"
                  defaultMessage="No authorized publication environment is available for this repository."
                  description="The authorized environment lookup returned no match for the repository and connector."
                />
              </p>
            )}
            {reportedSeverity == null && (
              <label className="block text-sm">
                <FormattedMessage
                  id="defenseFactory.privateAssessment.chooseSeverity"
                  defaultMessage="Choose a severity to publish this finding"
                  description="The selected original observation has no recognized source severity."
                />
                <select
                  className="mt-1 block"
                  value={selection ?? ""}
                  onChange={(event) => {
                    const selected = Object.keys(CRITICALITY_MESSAGES).find(
                      (item): item is FindingCriticality =>
                        item === event.target.value,
                    );
                    setSelection(selected);
                  }}
                >
                  <option value="">
                    {intl.formatMessage({
                      id: "defenseFactory.privateAssessment.noSeverity",
                      defaultMessage: "Select severity",
                      description:
                        "Placeholder, not a default publication severity.",
                    })}
                  </option>
                  {Object.entries(CRITICALITY_MESSAGES).map(
                    ([value, message]) => (
                      <option key={value} value={value}>
                        {intl.formatMessage(message)}
                      </option>
                    ),
                  )}
                </select>
              </label>
            )}
            <WorkbenchButton
              disabled={!severity || !destination}
              onClick={() => {
                if (severity && destination) publish(severity, destination.id);
              }}
            >
              <FormattedMessage
                id="defenseFactory.privateAssessment.publish"
                defaultMessage="Publish to shared findings"
                description="Explicitly share the reportable assessment with the workspace."
              />
            </WorkbenchButton>
          </>
        )}
      {pending && (
        <p role="status" className="leading-5">
          <FormattedMessage
            id="defenseFactory.privateAssessment.phase"
            defaultMessage="{step, select, starting {Starting the private assessment…} preparing_input {Preparing the scanner evidence for this assessment…} queued {The assessment is queued and waiting for a worker.} preparing {Preparing the assessment environment…} running {Assessing the scanner evidence against the selected repository revision…} validating_output {Checking the assessment result before showing the verdict…} cancel_requested {Cancellation requested. Waiting for the assessment to stop…} publishing {Publishing to shared findings…} other {Assessment in progress…}}"
            description="Current private assessment or explicit workspace publication operation."
            values={{ step: pending }}
          />
        </p>
      )}
      {error && (
        <div role="alert" className="space-y-2 text-sm">
          <p>{error.message}</p>
          <WorkbenchButton
            color="ghost"
            disabled={!!pending}
            onClick={error.retry}
          >
            {error.retryLabel}
          </WorkbenchButton>
        </div>
      )}
      {publication && (
        <div className="df-published-assessment-actions flex flex-wrap items-center gap-2">
          <WorkbenchLink to={publishedFindingPath(publication)}>
            <FormattedMessage
              id="defenseFactory.privateAssessment.viewSharedFinding"
              defaultMessage="View shared finding"
              description="Open the shared finding for the published assessment."
            />
          </WorkbenchLink>
          {repeatPublication && (
            <Menu>
              <Menu.Trigger>
                <WorkbenchButton
                  color="ghost"
                  size="compact"
                  uniform
                  disabled={!!pending}
                  aria-label={intl.formatMessage({
                    id: "defenseFactory.privateAssessment.publicationActions",
                    defaultMessage: "More publication actions",
                    description: "Open additional actions for an acknowledged publication.",
                  })}
                >
                  <DotsHorizontal aria-hidden className="size-4" />
                </WorkbenchButton>
              </Menu.Trigger>
              <Menu.Content align="end">
                <Menu.Item disabled={!!pending} onSelect={repeatPublication}>
                  <FormattedMessage
                    id="defenseFactory.privateAssessment.resendPublication"
                    defaultMessage="Resend publication request"
                    description="Replay the acknowledged publication with its original request."
                  />
                </Menu.Item>
              </Menu.Content>
            </Menu>
          )}
        </div>
      )}
    </section>
  );
}
