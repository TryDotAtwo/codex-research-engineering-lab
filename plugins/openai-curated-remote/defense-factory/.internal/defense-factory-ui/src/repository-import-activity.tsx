import { useMutation, useQuery } from "@tanstack/react-query";
import { FormattedMessage } from "react-intl";
import { useLocation, useParams, useSearchParams } from "react-router";

import {
  getImportUploads,
  readScannerRepositoryStatus,
  submitScannerRepository,
} from "./client";
import {
  PrivateImportScope,
  type PrivateImportIdentity,
} from "./private-import-scope";
import { WorkbenchButton, WorkbenchLink } from "./workbench/controls";

export function RepositoryImportActivity() {
  const { requestId } = useParams();
  return (
    <PrivateImportScope>
      {(scope) => (
        <Receipt
          key={JSON.stringify([scope, requestId])}
          scope={scope}
          requestId={requestId ?? ""}
        />
      )}
    </PrivateImportScope>
  );
}

function Receipt({
  scope,
  requestId,
}: {
  scope: PrivateImportIdentity;
  requestId: string;
}) {
  const [search] = useSearchParams();
  const { state } = useLocation();
  const historyState = {
    importOrigin: state?.importOrigin,
    scansReturnSearch: state?.scansReturnSearch,
  };
  const github = search.get("provider") === "github";
  const receipt = useQuery({
    queryKey: ["repository-import-receipt", scope, requestId, github],
    queryFn: () =>
      github
        ? readScannerRepositoryStatus(requestId, "github")
        : readScannerRepositoryStatus(requestId),
    gcTime: 0,
    retry: false,
    refetchOnMount: "always",
  });
  const resume = useMutation({
    retry: false,
    mutationFn: async () => {
      const original = receipt.data?.confirmation;
      if (!original) return;
      const host = await getImportUploads();
      if (!host) throw new Error("Private import unavailable");
      try {
        const context = await host.getContext();
        // Replay the server's original decision. Reading the receipt never advances it.
        await submitScannerRepository(
          {
            operation: "submitRepository",
            request_id: requestId,
            provider: original.provider,
            link_id: original.link_id,
            repository: original.repository,
            review_version: original.review_version,
            ...(original.github_revision && {
              github_revision: original.github_revision,
            }),
            ...(original.org_id && { org_id: original.org_id }),
            ...(original.snyk_fallback_revision && {
              snyk_fallback_revision: original.snyk_fallback_revision,
            }),
            ...(original.publication && { publication: original.publication }),
          },
          context.context_version,
        );
      } finally {
        await host.cancel().catch(() => {});
        await receipt.refetch();
      }
    },
  });
  const data = receipt.data;
  return (
    <section className="flex min-w-0 flex-col items-start gap-3">
      <WorkbenchLink
        color="ghostSecondary"
        to="/imports/activity"
        state={historyState}
      >
        <FormattedMessage
          id="defenseFactory.repositoryImport.history"
          defaultMessage="Import activity"
        />
      </WorkbenchLink>
      <h1>
        <FormattedMessage
          id="defenseFactory.repositoryImport.title"
          defaultMessage="Repository import"
        />
      </h1>
      {receipt.isFetching ? (
        <p role="status">
          <FormattedMessage
            id="defenseFactory.repositoryImport.loading"
            defaultMessage="Loading repository import…"
          />
        </p>
      ) : receipt.isError || !data ? (
        <p role="alert">
          <FormattedMessage
            id="defenseFactory.repositoryImport.unavailable"
            defaultMessage="This repository import is unavailable with your current access."
          />
        </p>
      ) : (
        <>
          <h2>{data.repository_name}</h2>
          {data.confirmation.provider === "github" &&
            data.confirmation.github_revision && (
              <p>
                <FormattedMessage
                  id="defenseFactory.ghsa.revisionLabel"
                  defaultMessage="Revision to assess"
                />
                <code className="block break-all text-xs">
                  {data.confirmation.github_revision}
                </code>
              </p>
            )}
          <p role="status">
            {data.confirmation.provider === "github" ? (
              <FormattedMessage
                id="defenseFactory.ghsa.acceptedForImport"
                defaultMessage="Accepted {accepted} of {total, plural, one {# published advisory} other {# published advisories}} for import."
                values={{
                  accepted: data.admitted_count,
                  total: data.occurrence_count,
                }}
              />
            ) : (
              <FormattedMessage
                id="defenseFactory.repositoryImport.acceptedForImport"
                defaultMessage="Accepted {accepted} of {total, plural, one {# finding} other {# findings}} for import."
                values={{
                  accepted: data.admitted_count,
                  total: data.occurrence_count,
                }}
              />
            )}
          </p>
          {data.confirmation.publication ? (
            <p>
              <FormattedMessage
                id="defenseFactory.repositoryImport.eligibleSharing"
                defaultMessage="Only eligible findings assessed as Reportable can be shared with {destination}. Other results stay private."
                values={{
                  destination:
                    data.destination_name ??
                    data.confirmation.publication.destinations[0]
                      .environment_id,
                }}
              />
            </p>
          ) : (
            <p>
              <FormattedMessage
                id="defenseFactory.repositoryImport.private"
                defaultMessage="Assessment results stay private."
              />
            </p>
          )}
          {data.pending_count > 0 && (
            <>
              <p>
                <FormattedMessage
                  id="defenseFactory.repositoryImport.remainingWork"
                  defaultMessage="{accepted, plural, =0 {Resume the import to start processing.} other {Accepted findings can continue processing. Resume the import to submit the rest.}}"
                  values={{ accepted: data.admitted_count }}
                />
              </p>
              <WorkbenchButton
                disabled={resume.isPending}
                onClick={() => resume.mutate()}
              >
                <FormattedMessage
                  id="defenseFactory.repositoryImport.resume"
                  defaultMessage="Resume import"
                />
              </WorkbenchButton>
            </>
          )}
          {resume.isError && (
            <p role="alert">
              <FormattedMessage
                id="defenseFactory.repositoryImport.resumeFailed"
                defaultMessage="The original import could not be resumed. Check your access and try again."
              />
            </p>
          )}
          {data.import_ids.length > 0 && (
            <details>
              <summary>
                <FormattedMessage
                  id="defenseFactory.repositoryImport.progressAndResults"
                  defaultMessage="View import progress and results"
                />
              </summary>
              <ul>
                {data.import_ids.map((id) => (
                  <li key={id}>
                    <WorkbenchLink
                      to={`/imports/activity/${id}`}
                      state={historyState}
                    >
                      {data.repository_name} · {id.slice(-8)}
                    </WorkbenchLink>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </section>
  );
}
