import { repositoryScannerConfirmation } from "@oai/first-party-plugin-bridge/defense-factory";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { FormattedMessage } from "react-intl";
import { z } from "zod";

import { AssessmentRevisionPicker } from "./assessment-revision-picker";
import {
  DefenseFactoryRequestError,
  getImportUploads,
  readScannerRepositoryStatus,
  reviewScannerRepository,
  submitScannerRepository,
} from "./client";
import { ImportRepositoryPicker } from "./import-repository-picker";
import type { ScannerImportIntent } from "./native-scanner-imports";
import { storageKey } from "./pending-import-request";
import type { PrivateImportIdentity } from "./private-import-scope";
import { ConnectedScannerConfirmation } from "./connected-scanner-confirmation";
import type { IntakePublication } from "./report-intake-publication";
import { WorkbenchButton, WorkbenchLink } from "./workbench/controls";

type Review = Extract<ScannerImportIntent, { operation: "reviewRepository" }>;
const savedConfirmation = repositoryScannerConfirmation.extend({
  context_version: z.string().min(1),
});
type Confirmation = z.infer<typeof savedConfirmation>;

function readConfirmation(key: string): Confirmation | undefined {
  try {
    return savedConfirmation.safeParse(
      JSON.parse(sessionStorage.getItem(key) ?? "null"),
    ).data;
  } catch {
    return undefined;
  }
}

function forgetConfirmation(key: string, requestId: string) {
  try {
    if (readConfirmation(key)?.request_id === requestId)
      sessionStorage.removeItem(key);
  } catch {
    // Storage can become unavailable after a confirmation was saved.
  }
}

export function RepositoryScannerImport({
  scope,
  provider,
  link,
  org,
  onClose,
}: {
  scope: PrivateImportIdentity;
  link: string;
  onClose: () => void;
} & (
  | { provider: "snyk" | "endor"; org: string }
  | { provider: "github"; org?: never }
)) {
  const key =
    storageKey(scope) + JSON.stringify(["repository", provider, link, org]);
  const receiptSearch = provider === "github" ? "?provider=github" : "";
  const [pending, setPending] = useState(() => readConfirmation(key));

  const [input, setInput] = useState<Review>();
  const [progress, setProgress] =
    useState<Awaited<ReturnType<typeof submitScannerRepository>>>();
  const active = useRef(true);
  const busy = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const context = useQuery({
    queryKey: ["repository-import-context", key],
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const host = await getImportUploads();
      if (!host) throw new Error("Private import unavailable");
      try {
        const current = await host.getContext();
        const format =
          provider === "endor"
            ? "endor.findings_json.v1"
            : "security.findings.v1";
        if (
          !current.can_upload ||
          !current.can_create_import_jobs ||
          current.nativeJobVersion !== 1 ||
          !current.formats.includes(format)
        ) {
          throw new Error("Private import unavailable");
        }
        return current.context_version;
      } finally {
        await host.cancel().catch(() => {});
      }
    },
  });
  const review = useQuery({
    queryKey: ["repository-import-review", key, input, context.data],
    enabled: !!input && !!context.data && !pending && !progress,
    queryFn: () => reviewScannerRepository(input!, context.data!),
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  function resetLocalReview(requestId: string) {
    forgetConfirmation(key, requestId);
    setPending(undefined);
    setProgress(undefined);
    setInput(undefined);
  }
  const submit = useMutation({
    retry: false,
    onError: (error, body) => {
      if (
        error instanceof DefenseFactoryRequestError &&
        (error.code === "repository_review_expired" ||
          error.code === "repository_review_changed") &&
        active.current
      ) {
        // The service returns this only before accepting the original confirmation.
        resetLocalReview(body.request_id);
      }
    },
    mutationFn: async (body: Confirmation) => {
      if (busy.current) return;
      busy.current = true;
      try {
        if (body.context_version !== context.data)
          throw new Error("Private context changed");
        setPending(body);
        try {
          sessionStorage.setItem(key, JSON.stringify(body));
        } catch {
          // Once confirmed the same body is recoverable from the private receipt URL.
        }
        const { context_version, ...request } = body;
        const result = await submitScannerRepository(
          { ...request, operation: "submitRepository" },
          context_version,
        );
        if (active.current) {
          setProgress(result);
          if (result.pending_count === 0) {
            forgetConfirmation(key, request.request_id);
            setPending(undefined);
          }
        }
      } catch (error) {
        if (active.current) {
          try {
            const status =
              provider === "github"
                ? await readScannerRepositoryStatus(body.request_id, "github")
                : await readScannerRepositoryStatus(body.request_id);
            if (active.current) setProgress(status);
          } catch {
            // The original POST may not yet have reached the service. Keep its UUID and body.
          }
        }
        throw error;
      } finally {
        busy.current = false;
      }
    },
  });
  const confirm = (publication?: IntakePublication) => {
    if (!input || !context.data || !review.data) return;
    const { operation: _, ...original } = input;
    submit.mutate({
      ...original,
      context_version: context.data,
      review_version: review.data.review_version,
      publication,
    });
  };
  return (
    <section
      className="flex min-w-0 flex-col items-start gap-2"
      data-scanner-review
      aria-label="Repository import"
    >
      {!pending && !progress && !review.data && (
        <WorkbenchButton onClick={onClose}>
          {provider === "github" ? (
            <FormattedMessage
              id="defenseFactory.ghsa.backToIds"
              defaultMessage="Back to advisory selection"
            />
          ) : (
            <FormattedMessage
              id="defenseFactory.repositoryImport.back"
              defaultMessage="Back to individual findings"
            />
          )}
        </WorkbenchButton>
      )}
      {context.isError && (
        <p role="alert">
          <FormattedMessage
            id="defenseFactory.repositoryImport.access"
            defaultMessage="Repository import access could not be verified."
          />
        </p>
      )}
      {provider === "github" &&
        context.data &&
        !input &&
        !pending &&
        !progress && (
          <p>
            <FormattedMessage
              id="defenseFactory.ghsa.selectIssuer"
              defaultMessage="Choose the public repository that published the advisories."
            />
          </p>
        )}
      {context.data && !input && !pending && !progress && (
        <ImportRepositoryPicker scopeKey={key}>
          {(repo) => {
            const reviewRepository = (revision?: string) =>
              setInput({
                operation: "reviewRepository",
                provider,
                link_id: link,
                ...(provider === "snyk" && { org_id: org }),
                repository: {
                  repo_id: repo.id,
                  repo_connector_id: repo.connector,
                },
                ...(revision &&
                  (provider === "github"
                    ? { github_revision: revision }
                    : { snyk_fallback_revision: revision })),
                request_id: crypto.randomUUID(),
              });
            if (provider === "github") {
              if (repo.connector !== link)
                return (
                  <p role="alert">
                    <FormattedMessage
                      id="defenseFactory.ghsa.publicGithubOnly"
                      defaultMessage="Choose a repository connected through GitHub.com."
                    />
                  </p>
                );
              return (
                <AssessmentRevisionPicker
                  key={repo.id}
                  allowCommit
                  repository={{
                    repo_id: repo.id,
                    connector_id: repo.connector,
                    defaultBranch: repo.defaultBranch,
                    reportedRevision: null,
                    scopeKey: key,
                  }}
                  label={
                    <FormattedMessage
                      id="defenseFactory.ghsa.reviewPublished"
                      defaultMessage="Review published advisories"
                    />
                  }
                  onResolve={reviewRepository}
                />
              );
            }
            return (
              <>
                <WorkbenchButton onClick={() => reviewRepository()}>
                  <FormattedMessage
                    id="defenseFactory.repositoryImport.review"
                    defaultMessage="Review all findings"
                  />
                </WorkbenchButton>
                {provider === "snyk" && (
                  <details>
                    <summary>
                      <FormattedMessage
                        id="defenseFactory.repositoryImport.fallback"
                        defaultMessage="Choose a fallback revision for findings without a checkout"
                      />
                    </summary>
                    <AssessmentRevisionPicker
                      key={repo.id}
                      repository={{
                        repo_id: repo.id,
                        connector_id: repo.connector,
                        defaultBranch: repo.defaultBranch,
                        reportedRevision: null,
                        scopeKey: key,
                      }}
                      label={
                        <FormattedMessage
                          id="defenseFactory.repositoryImport.reviewFallback"
                          defaultMessage="Review with this fallback"
                        />
                      }
                      onResolve={reviewRepository}
                    />
                  </details>
                )}
              </>
            );
          }}
        </ImportRepositoryPicker>
      )}
      {input && review.isFetching && (
        <p role="status">
          {provider === "github" ? (
            <FormattedMessage
              id="defenseFactory.ghsa.enumerating"
              defaultMessage="Checking all published advisories from this repository…"
            />
          ) : (
            <FormattedMessage
              id="defenseFactory.repositoryImport.reading"
              defaultMessage="Checking all matching projects and findings…"
            />
          )}
        </p>
      )}
      {review.isError && !pending && (
        <>
          <p role="alert">
            {provider === "github" ? (
              <FormattedMessage
                id="defenseFactory.ghsa.incompleteInventory"
                defaultMessage="Couldn’t verify the complete published advisory list for this public repository. Choose the issuer again to retry."
              />
            ) : review.error instanceof DefenseFactoryRequestError &&
              review.error.status === 413 ? (
              <FormattedMessage
                id="defenseFactory.repositoryImport.limit"
                defaultMessage="This repository is too large to import. Choose a smaller repository or select findings from a smaller scanner project."
              />
            ) : (
              <FormattedMessage
                id="defenseFactory.repositoryImport.incomplete"
                defaultMessage="Couldn’t read all findings for this repository. Select the repository again to retry."
              />
            )}
          </p>
          <WorkbenchButton onClick={() => setInput(undefined)}>
            <FormattedMessage
              id="defenseFactory.repositoryImport.chooseRepository"
              defaultMessage="Choose repository"
            />
          </WorkbenchButton>
        </>
      )}
      {review.data && !pending && !progress && (
        <>
          {provider === "github" ? (
            <>
              <p>
                <FormattedMessage
                  id="defenseFactory.ghsa.issuer"
                  defaultMessage="Published by {repository}"
                  values={{
                    repository: <strong>{review.data.repository_name}</strong>,
                  }}
                />
              </p>
              <p>
                <FormattedMessage
                  id="defenseFactory.ghsa.revisionLabel"
                  defaultMessage="Revision to assess"
                />
                <code className="block break-all text-xs">
                  {input?.github_revision}
                </code>
              </p>
              {review.data.occurrence_count === 0 ? (
                <p role="status">
                  <FormattedMessage
                    id="defenseFactory.ghsa.emptyIssuer"
                    defaultMessage="{repository} has no published GitHub Security Advisories."
                    values={{ repository: review.data.repository_name }}
                  />
                </p>
              ) : (
                <>
                  <p>
                    <FormattedMessage
                      id="defenseFactory.ghsa.publishedCount"
                      defaultMessage="{count, plural, one {# published advisory} other {# published advisories}}"
                      values={{ count: review.data.occurrence_count }}
                    />
                  </p>
                  {review.data.reviewed_advisory_ids && (
                    <div>
                      {review.data.occurrence_count >
                        review.data.reviewed_advisory_ids.length && (
                        <p>
                          <FormattedMessage
                            id="defenseFactory.ghsa.sampleSize"
                            defaultMessage="Showing the first {shown} of {count} published advisories."
                            values={{
                              shown: review.data.reviewed_advisory_ids.length,
                              count: review.data.occurrence_count,
                            }}
                          />
                        </p>
                      )}
                      <ul>
                        {review.data.reviewed_advisory_ids.map((id) => (
                          <li key={id}>
                            <code>{id}</code>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}
            </>
          ) : (
            <>
              {" "}
              <p>
                <strong>{review.data.repository_name}</strong>
              </p>
              <p>
                <FormattedMessage
                  id="defenseFactory.repositoryImport.summary"
                  defaultMessage="{projects, plural, one {# project} other {# projects}} · {findings, plural, one {# finding} other {# findings}}"
                  values={{
                    projects: review.data.project_count,
                    findings: review.data.occurrence_count,
                  }}
                />
              </p>
              {provider === "endor" && (
                <p>
                  <FormattedMessage
                    id="defenseFactory.repositoryImport.endorEvidenceUpdates"
                    defaultMessage="Accepted updates to Endor evidence are saved as new versions. Earlier versions stay available."
                  />
                </p>
              )}
            </>
          )}
          {provider !== "github" && review.data.groups.length > 0 && (
            <details>
              <summary>
                <FormattedMessage
                  id="defenseFactory.repositoryImport.revisions"
                  defaultMessage="{count, plural, one {View # revision} other {View # revisions}}"
                  values={{ count: review.data.groups.length }}
                />
              </summary>
              <ul>
                {review.data.groups.map((group) => (
                  <li key={group.commit_sha}>
                    <code>{group.commit_sha.slice(0, 12)}</code> · {group.count}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {!!(review.data.unresolved + review.data.rejected) && (
            <p>
              <FormattedMessage
                id="defenseFactory.repositoryImport.unresolved"
                defaultMessage="{count, plural, one {# finding will remain private without assessment.} other {# findings will remain private without assessment.}}"
                values={{
                  count: review.data.unresolved + review.data.rejected,
                }}
              />
            </p>
          )}
          {(provider !== "github" || review.data.occurrence_count > 0) && (
            <ConnectedScannerConfirmation
              unit={provider === "github" ? "advisory" : "finding"}
              key={JSON.stringify([
                input?.request_id,
                review.data.review_version,
              ])}
              workspace={scope.workspaceId}
              count={review.data.occurrence_count}
              canAssess={review.data.groups.length > 0}
              bulk
              disabled={!review.data.occurrence_count || submit.isPending}
              preview={{
                version: 1,
                preview_version: review.data.review_version,
                destinations: review.data.destinations,
              }}
              onCancel={() => setInput(undefined)}
              onConfirm={confirm}
            />
          )}
        </>
      )}
      {provider === "github" &&
        !pending &&
        !progress &&
        (review.isError || review.data?.occurrence_count === 0) && (
          <WorkbenchButton
            color="ghostSecondary"
            onClick={() => setInput(undefined)}
          >
            <FormattedMessage
              id="defenseFactory.ghsa.chooseAnotherRepo"
              defaultMessage="Choose another repository"
            />
          </WorkbenchButton>
        )}
      {progress && (
        <div role="status">
          <p>
            {provider === "github" ? (
              <FormattedMessage
                id="defenseFactory.ghsa.acceptedForImport"
                defaultMessage="Accepted {accepted} of {total, plural, one {# published advisory} other {# published advisories}} for import."
                values={{
                  accepted: progress.admitted_count,
                  total: progress.occurrence_count,
                }}
              />
            ) : progress.pending_count ? (
              <FormattedMessage
                id="defenseFactory.repositoryImport.partiallyAccepted"
                defaultMessage="Accepted {accepted} of {total, plural, one {# finding} other {# findings}} for import. {remaining} remaining."
                values={{
                  accepted: progress.admitted_count,
                  total: progress.occurrence_count,
                  remaining: progress.pending_count,
                }}
              />
            ) : (
              <FormattedMessage
                id="defenseFactory.repositoryImport.accepted"
                defaultMessage="Accepted {total, plural, one {# finding} other {# findings}} for import."
                values={{ total: progress.occurrence_count }}
              />
            )}
          </p>
          {progress.pending_count === 0 &&
            progress.confirmation.publication && (
              <p>
                <FormattedMessage
                  id="defenseFactory.repositoryImport.working"
                  defaultMessage="You can close Settings. Assessment and deduplication run in the background. Eligible Reportable findings will be shared with {destination}."
                  values={{
                    destination:
                      progress.destination_name ??
                      progress.confirmation.publication.destinations[0]
                        .environment_id,
                  }}
                />
              </p>
            )}
          {progress.import_ids.length > 0 && (
            <WorkbenchLink
              to={`/imports/activity/repository/${progress.request_id}${receiptSearch}`}
              state={{ importOrigin: "settings" }}
            >
              <FormattedMessage
                id="defenseFactory.repositoryImport.activity"
                defaultMessage="View import activity"
              />
            </WorkbenchLink>
          )}
        </div>
      )}
      {submit.isError && !pending && (
        <p role="alert">
          <FormattedMessage
            id="defenseFactory.repositoryImport.expired"
            defaultMessage="The review expired or the repository changed. Review the current count and destination again."
          />
        </p>
      )}
      {submit.isError && pending && (
        <p role="alert">
          <FormattedMessage
            id="defenseFactory.repositoryImport.interrupted"
            defaultMessage="The import did not finish. Resume to check the original request and continue."
          />
        </p>
      )}
      {submit.isPending && !progress && (
        <p role="status">
          {review.data && provider === "github" ? (
            <FormattedMessage
              id="defenseFactory.ghsa.startingPublished"
              defaultMessage="{count, plural, one {Starting import of # published advisory…} other {Starting import of # published advisories…}}"
              values={{ count: review.data.occurrence_count }}
            />
          ) : review.data ? (
            <FormattedMessage
              id="defenseFactory.repositoryImport.starting"
              defaultMessage="Starting import of {count, plural, one {# finding} other {# findings}}…"
              values={{ count: review.data.occurrence_count }}
            />
          ) : (
            <FormattedMessage
              id="defenseFactory.repositoryImport.checking"
              defaultMessage="Checking the original import…"
            />
          )}
        </p>
      )}
      {pending && !progress && (
        <WorkbenchLink
          to={`/imports/activity/repository/${pending.request_id}${receiptSearch}`}
          state={{ importOrigin: "settings" }}
        >
          <FormattedMessage
            id="defenseFactory.repositoryImport.receipt"
            defaultMessage="Open import receipt"
          />
        </WorkbenchLink>
      )}
      {pending &&
        !submit.isPending &&
        (context.data && pending.context_version !== context.data ? (
          <>
            <p role="status">
              <FormattedMessage
                id="defenseFactory.repositoryImport.contextChanged"
                defaultMessage="Your import access changed. Check Activity for work already started, or clear this tab’s saved confirmation to review the repository again."
              />
            </p>
            <WorkbenchButton
              color="ghostSecondary"
              onClick={() => {
                resetLocalReview(pending.request_id);
                submit.reset();
              }}
            >
              <FormattedMessage
                id="defenseFactory.repositoryImport.clearSaved"
                defaultMessage="Clear saved confirmation"
              />
            </WorkbenchButton>
          </>
        ) : (
          <WorkbenchButton
            disabled={!context.data}
            onClick={() => submit.mutate(pending)}
          >
            <FormattedMessage
              id="defenseFactory.repositoryImport.resume"
              defaultMessage="Resume import"
            />
          </WorkbenchButton>
        ))}
    </section>
  );
}
