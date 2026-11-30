import { useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { FormattedMessage } from "react-intl";
import {
  ProjectCommit,
  type SelectedScannerFinding,
} from "./scanner-assessment-targets";
import {
  WizCheckoutRecipients,
  type ReviewedCheckout,
} from "./wiz-checkout-recipients";
import { ImportRepositoryPicker } from "./import-repository-picker";
import { DefenseFactoryRequestError, reviewScannerImport } from "./client";
import type { ScannerImportIntent } from "./native-scanner-imports";
import type { DefenseFactoryImportJobRequest } from "./native-imports";
import { ConnectedScannerConfirmation } from "./connected-scanner-confirmation";
import { ReportIntakeConfirmation } from "./report-intake-confirmation";
import { WorkbenchButton } from "./workbench/controls";

type ReviewInput =
  | Omit<
      Extract<ScannerImportIntent, { operation: "reviewFile" }>,
      "request_id"
    >
  | Omit<
      Extract<ScannerImportIntent, { operation: "reviewSelection" }>,
      "request_id"
    >;

export type ReviewedAction = Pick<
  DefenseFactoryImportJobRequest,
  | "request_id"
  | "assessment_version"
  | "project_checkout"
  | "finding_checkouts"
  | "reviewed_groups"
  | "publication"
>;

type Props = {
  input: ReviewInput;
  sourceProject?: string;
  wizTargets?: {
    findings: ReadonlyMap<string, SelectedScannerFinding>;
    editor: (allMissing: boolean) => ReactNode;
    onRefreshPreview: () => void;
    onApply: (findings: Map<string, SelectedScannerFinding>) => void;
  };
  contextVersion: string;
  workspace: string | null;
  disabled: boolean;
  onConfirm: (action: ReviewedAction) => void;
};

export function ScannerIntakeReview(props: Props) {
  return (
    <CurrentReview
      key={JSON.stringify([props.contextVersion, props.workspace, props.input])}
      {...props}
    />
  );
}

function CurrentReview({
  input,
  sourceProject,
  wizTargets,
  contextVersion,
  workspace,
  disabled,
  onConfirm,
}: Props) {
  const [requestId] = useState(() => crypto.randomUUID());
  const [checkout, setCheckout] =
    useState<ReviewedAction["project_checkout"]>();
  const [choosingCheckout, setChoosingCheckout] = useState(false);
  const [reuse, setReuse] = useState<ReviewedCheckout>();
  const [scopeTooLarge, setScopeTooLarge] = useState(false);
  const chosenProject =
    input.operation === "reviewSelection" && input.provider === "snyk";

  const query = useQuery({
    queryKey: ["scanner-intake-review", requestId, checkout],
    queryFn: () =>
      reviewScannerImport(
        {
          ...input,
          request_id: requestId,
          ...(chosenProject && checkout && { project_checkout: checkout }),
        },
        contextVersion,
      ),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  const review = query.data;
  const eligible =
    review?.groups.reduce((total, group) => total + group.count, 0) ?? 0;
  const repository =
    review?.groups.length === 1 ? review.groups[0].repository_name : undefined;
  const assigned = Object.values(
    input.operation === "reviewSelection"
      ? (input.finding_checkouts ?? {})
      : {},
  );
  const allChoicesVerified =
    assigned.every((target) =>
      review?.groups.some(
        (group) =>
          group.repo_id === target.repo_id &&
          group.repo_connector_id === target.repo_connector_id &&
          group.commit_sha === target.commit_sha,
      ),
    ) && eligible >= assigned.length;
  // Review reports counts, not occurrence IDs. Offer the unassigned rows only
  // when all manual assignments are verified and account for every eligible row.
  const canReuse =
    wizTargets &&
    review &&
    !query.isError &&
    !query.isFetching &&
    !disabled &&
    review.rejected === 0 &&
    review.unresolved > 0 &&
    eligible === assigned.length &&
    allChoicesVerified;
  const staleWizPreview =
    wizTargets &&
    query.error instanceof DefenseFactoryRequestError &&
    query.error.status === 409 &&
    query.error.code === "project_selection_changed";
  const activeReuse =
    canReuse && reuse && review.groups.includes(reuse) ? reuse : undefined;
  const sourceIsRepository =
    !!repository &&
    (sourceProject === repository ||
      sourceProject === `https://github.com/${repository}` ||
      sourceProject === `https://github.com/${repository}.git`);
  function confirmReviewed(publication?: ReviewedAction["publication"]) {
    if (!review) return;
    const scope = {
      assessment_version: review.assessment_version,
      reviewed_groups: review.groups,
      ...(checkout && { project_checkout: checkout }),
      ...(input.operation === "reviewSelection" &&
        input.finding_checkouts && {
          finding_checkouts: input.finding_checkouts,
        }),
      ...(publication && { publication }),
    };
    if (input.operation === "reviewSelection") {
      const { operation: _, ...selection } = input;
      if (
        new TextEncoder().encode(
          JSON.stringify({ ...selection, ...scope, assess_after_import: true }),
        ).byteLength >
        256 * 1024
      ) {
        setScopeTooLarge(true);
        return;
      }
    }
    setScopeTooLarge(false);
    onConfirm({ request_id: requestId, ...scope });
  }
  const savePrivately = (
    <WorkbenchButton
      className="self-start"
      color={eligible ? "ghostSecondary" : "primary"}
      disabled={disabled}
      onClick={() => onConfirm({ request_id: requestId })}
    >
      {eligible > 0 ? (
        <FormattedMessage
          id="defenseFactory.scanner.saveWithoutAssessment"
          defaultMessage="Save without assessment"
        />
      ) : (
        <FormattedMessage
          id="defenseFactory.scanner.confirmSaveOnly"
          defaultMessage="Save privately"
        />
      )}
    </WorkbenchButton>
  );
  return (
    <section aria-live="polite" className="flex min-w-0 flex-col gap-3 text-sm">
      {query.isPending && (
        <FormattedMessage
          id="defenseFactory.import.reviewCheckingTargets"
          defaultMessage="Checking repository revisions and available destinations…"
        />
      )}
      {sourceProject && !sourceIsRepository && !query.isPending && (
        <details className="text-secondary">
          <summary className="cursor-pointer">
            <FormattedMessage
              id="defenseFactory.import.sourceProject"
              defaultMessage="Source project"
            />
          </summary>
          <p className="mt-1 break-all">{sourceProject}</p>
        </details>
      )}
      {staleWizPreview ? (
        <div>
          <p role="alert">
            <FormattedMessage
              id="defenseFactory.wiz.refreshChangedPreview"
              defaultMessage="This Wiz preview is no longer current. Refresh it with the same filters, then review your selection again."
            />
          </p>
          <WorkbenchButton
            color="secondary"
            onClick={wizTargets.onRefreshPreview}
          >
            <FormattedMessage
              id="defenseFactory.wiz.refreshPreview"
              defaultMessage="Refresh preview"
            />
          </WorkbenchButton>
        </div>
      ) : query.isError && input.operation === "reviewSelection" ? (
        <p role="alert">
          {input.provider === "wiz" &&
          query.error instanceof DefenseFactoryRequestError &&
          query.error.status === 413 ? (
            <FormattedMessage
              id="defenseFactory.wiz.reviewLimit"
              defaultMessage="This Wiz selection exceeds the import or assessment size limit. Narrow the view by severity, fix availability or CVE, then preview it again."
            />
          ) : (
            <FormattedMessage
              id="defenseFactory.scanner.connectedReviewFailed"
              defaultMessage="Couldn’t verify the current selection and destinations. Edit the selection and review it again."
            />
          )}
        </p>
      ) : (
        query.isError && (
          <p>
            {query.error instanceof DefenseFactoryRequestError &&
            query.error.status === 413 ? (
              <FormattedMessage
                id="defenseFactory.import.reviewTooLarge"
                defaultMessage="This selection is too large to assess in one import. Split it into smaller reports or save the whole report privately."
              />
            ) : query.error instanceof DefenseFactoryRequestError &&
              query.error.status === 409 ? (
              <FormattedMessage
                id="defenseFactory.import.checkoutConflict"
                defaultMessage="The selection changed or already has a reported checkout. Remove any conflicting finding checkout and review again."
              />
            ) : (
              <FormattedMessage
                id="defenseFactory.import.reviewTargetsFailed"
                defaultMessage="Couldn’t check assessment targets. You can still save this report privately."
              />
            )}
          </p>
        )
      )}
      {review && (
        <>
          {!!review.groups.length && (
            <ul className="space-y-2">
              {review.groups.map((group) => (
                <li
                  key={JSON.stringify([
                    group.repo_id,
                    group.repo_connector_id,
                    group.commit_sha,
                  ])}
                >
                  <details>
                    <summary className="cursor-pointer break-words font-medium [overflow-wrap:anywhere]">
                      {group.repository_name}{" "}
                      <span aria-hidden="true" className="px-1 text-secondary">
                        ·
                      </span>{" "}
                      <code className="text-xs text-secondary">
                        {group.commit_sha.slice(0, 8)}
                      </code>
                    </summary>
                    <p className="mt-1 break-all text-xs text-secondary">
                      <FormattedMessage
                        id="defenseFactory.scanner.checkoutCount"
                        defaultMessage="{count, plural, one {# finding} other {# findings}} · "
                        values={{ count: group.count }}
                      />
                      <FormattedMessage
                        id="defenseFactory.import.verifiedCommit"
                        defaultMessage="Verified commit {sha}"
                        values={{ sha: <code>{group.commit_sha}</code> }}
                      />
                    </p>
                    {sourceIsRepository && sourceProject !== repository && (
                      <p className="mt-1 break-all text-xs text-secondary">
                        {sourceProject}
                      </p>
                    )}
                  </details>
                  {canReuse && !activeReuse && (
                    <WorkbenchButton
                      size="compact"
                      color="ghostSecondary"
                      onClick={() => setReuse(group)}
                    >
                      <FormattedMessage
                        id="defenseFactory.wiz.reuseCheckout"
                        defaultMessage="Reuse repository and commit"
                      />
                    </WorkbenchButton>
                  )}
                </li>
              ))}
            </ul>
          )}
          {review.unresolved > 0 && (
            <p className="text-secondary">
              {wizTargets && !allChoicesVerified ? (
                <FormattedMessage
                  id="defenseFactory.wiz.unverifiedChoice"
                  defaultMessage="Review couldn’t verify a repository and commit you chose. Check that you can open the commit in the connected repository, or change your choice."
                />
              ) : wizTargets ? (
                <FormattedMessage
                  id="defenseFactory.wiz.unassignedCount"
                  defaultMessage="{count, plural, one {# finding needs a repository and commit for assessment.} other {# findings need a repository and commit for assessment.}}"
                  values={{ count: review.unresolved }}
                />
              ) : (
                <FormattedMessage
                  id="defenseFactory.import.unresolvedSelection"
                  defaultMessage="{count, plural, one {# finding needs a checkout for assessment.} other {# findings need a checkout for assessment.}}"
                  values={{ count: review.unresolved }}
                />
              )}
            </p>
          )}
          {review.rejected > 0 && (
            <p className="text-secondary">
              <FormattedMessage
                id="defenseFactory.import.rejectedSelection"
                defaultMessage="{count, plural, one {# input was rejected.} other {# inputs were rejected.}}"
                values={{ count: review.rejected }}
              />
            </p>
          )}
        </>
      )}
      {wizTargets &&
        !staleWizPreview &&
        (activeReuse ? (
          <WizCheckoutRecipients
            checkout={activeReuse}
            findings={wizTargets.findings}
            onApply={wizTargets.onApply}
            onCancel={() => setReuse(undefined)}
          />
        ) : (
          wizTargets.editor(
            assigned.length === 0 &&
              review?.unresolved === wizTargets.findings.size,
          )
        ))}
      {scopeTooLarge && (
        <p role="alert">
          <FormattedMessage
            id="defenseFactory.scanner.selectionScopeTooLarge"
            defaultMessage="This confirmation is too large. Edit the selection to import fewer findings or repositories."
          />
        </p>
      )}
      {chosenProject && review && (review.unresolved > 0 || checkout) && (
        <div className="space-y-2">
          {review.unresolved > 0 && (
            <p className="text-sm text-token-text-secondary">
              <FormattedMessage
                id="defenseFactory.import.snykAssessmentCheckout"
                defaultMessage="Snyk did not provide a verified checkout for these findings. Choose a repository and exact commit to assess them. Findings without a checkout stay private."
              />
            </p>
          )}
          <WorkbenchButton
            color="ghostSecondary"
            disabled={disabled}
            onClick={() => {
              setCheckout(undefined);
              setChoosingCheckout((v) => !v);
            }}
          >
            <FormattedMessage
              id="defenseFactory.import.chooseProjectCheckout"
              defaultMessage="Choose project checkout"
            />
          </WorkbenchButton>
          {choosingCheckout && (
            <ImportRepositoryPicker scopeKey={requestId}>
              {(repo) => (
                <ProjectCommit
                  key={JSON.stringify([repo.id, repo.connector])}
                  onResolve={(commit_sha) => {
                    setChoosingCheckout(false);
                    setCheckout({
                      repo_id: repo.id,
                      repo_connector_id: repo.connector,
                      commit_sha,
                    });
                  }}
                />
              )}
            </ImportRepositoryPicker>
          )}
        </div>
      )}
      {input.operation === "reviewSelection" ? (
        review &&
        !query.isError && (
          <ConnectedScannerConfirmation
            key={review.preview_version}
            workspace={workspace}
            count={input.occurrence_ids.length}
            canAssess={eligible > 0}
            preview={review}
            disabled={
              disabled || choosingCheckout || !!activeReuse || query.isFetching
            }
            onConfirm={
              eligible > 0
                ? confirmReviewed
                : () => onConfirm({ request_id: requestId })
            }
          />
        )
      ) : eligible > 0 && review ? (
        <ReportIntakeConfirmation
          workspace={workspace}
          scopeKey={requestId}
          preview={review}
          disabled={disabled || choosingCheckout || query.isFetching}
          privateLabel={
            <FormattedMessage
              id="defenseFactory.scanner.confirmAssessment"
              defaultMessage="Import and assess privately"
            />
          }
          secondaryAction={savePrivately}
          onPrivate={() => confirmReviewed()}
          onScoped={confirmReviewed}
        />
      ) : (
        eligible === 0 && savePrivately
      )}
    </section>
  );
}
