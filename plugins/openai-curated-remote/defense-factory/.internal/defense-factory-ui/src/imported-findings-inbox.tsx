import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { useLocation, useParams } from "react-router";

import { DefenseFactoryRequestError, securityClient } from "./client";
import { ImportedFindingDetail } from "./imported-finding-detail";
import {
  PrivateImportScope,
  type PrivateImportIdentity,
} from "./private-import-scope";
import { usePrivateBatchAssessmentExtension } from "./private-batch-assessment-extension";
import {
  RawFindingsTable,
  type RawFindingsExtension,
} from "./raw-findings-table";
import {
  WorkbenchBadge,
  WorkbenchButton,
  WorkbenchLink,
} from "./workbench/controls";
import { WorkbenchState, WorkbenchTableFooter } from "./workbench/layout";
import { WorkbenchPagination } from "./workbench/pagination";

type PageCursor = { token: string; contextVersion: string };

function unavailable(error: Error | null) {
  return (
    error instanceof DefenseFactoryRequestError &&
    ([401, 403, 404].includes(error.status ?? 0) ||
      ["unauthenticated", "permission_denied", "not_found"].includes(
        error.category ?? "",
      ))
  );
}

export function ImportedFindingsInbox({
  hasFindingsTabs = false,
  extension,
}: {
  hasFindingsTabs?: boolean;
  extension?: RawFindingsExtension;
}) {
  const { id } = useParams();
  return (
    <PrivateImportScope>
      {(scope) =>
        id ? (
          <ImportedFindingDetail
            key={id}
            scope={scope}
            id={id}
            hasFindingsTabs={hasFindingsTabs}
          />
        ) : (
          <InboxList scope={scope} extension={extension} />
        )
      }
    </PrivateImportScope>
  );
}

function InboxList({
  scope,
  extension,
}: {
  scope: PrivateImportIdentity;
  extension?: RawFindingsExtension;
}) {
  const intl = useIntl();
  const location = useLocation();
  const [pages, setPages] = useState<PageCursor[]>([]);
  const page = pages.at(-1);
  const query = useQuery({
    queryKey: ["private-imported-findings", scope, page],
    queryFn: async () => {
      const context = await securityClient.request({
        operation: "finding_import_context_get",
      });
      if (
        context.can_read !== true ||
        (page && page.contextVersion !== context.context_version)
      ) {
        return { context, findings: null };
      }
      const findings = await securityClient.request({
        operation: "imported_findings_list",
        parameters: { query: { limit: 20, page: page?.token } },
      });
      return { context, findings };
    },
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
  });
  // An earlier successful page does not establish current access.
  const result =
    query.isFetchedAfterMount && !query.isFetching && !query.error
      ? query.data
      : undefined;
  const batchContextVersion =
    result?.context.can_read === true
      ? result.context.context_version
      : undefined;
  const batchAccessDenied =
    unavailable(query.error) || (result && result.context.can_read !== true);
  const batchAssessmentExtension = usePrivateBatchAssessmentExtension({
    scope,
    contextVersion: batchContextVersion,
    resetKey: batchAccessDenied
      ? null
      : result
        ? batchContextVersion
        : undefined,
  });
  const activeExtension = extension ?? batchAssessmentExtension;
  const findings = result?.findings;
  const emptyInbox =
    findings?.data.length === 0 && !findings.has_more && pages.length === 0;
  const importReport = (
    <WorkbenchLink to="/imports/new" state={{ backgroundLocation: location }}>
      <FormattedMessage
        id="defenseFactory.inbox.importReport"
        defaultMessage="Import a report"
        description="Open private scanner report upload."
      />
    </WorkbenchLink>
  );
  const denied = batchAccessDenied;
  const refresh = () => {
    if (pages.length > 0) setPages([]);
    else void query.refetch();
  };
  return (
    <section className="flex min-w-0 flex-col gap-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-semibold">
              <FormattedMessage
                id="defenseFactory.inbox.title"
                defaultMessage="Raw findings"
                description="Heading for the current user's private raw scanner imports."
              />
            </h1>
            <WorkbenchBadge>
              <FormattedMessage
                id="defenseFactory.inbox.private"
                defaultMessage="Only you"
                description="Visibility of private imported scanner evidence."
              />
            </WorkbenchBadge>
          </div>
          <p className="mt-2 text-sm text-secondary">
            <FormattedMessage
              id="defenseFactory.inbox.description"
              defaultMessage="Raw scanner imports, visible only to you."
              description="Explain the source and private visibility of raw imported findings."
            />
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {activeExtension?.toolbarAction}
          {importReport}
          <WorkbenchButton
            color="ghost"
            disabled={query.isFetching}
            onClick={refresh}
          >
            <FormattedMessage
              id="defenseFactory.inbox.refresh"
              defaultMessage="Refresh"
              description="Reload private imported findings."
            />
          </WorkbenchButton>
        </div>
      </header>
      {denied ? (
        <WorkbenchState
          title={
            <FormattedMessage
              id="defenseFactory.inbox.unavailable"
              defaultMessage="Imported findings aren’t available"
              description="Private inbox unavailable for this signed-in account or backend."
            />
          }
          action={
            <WorkbenchLink to="/findings">
              <FormattedMessage
                id="defenseFactory.inbox.backToFindings"
                defaultMessage="Back to findings"
                description="Leave an unavailable private inbox and return to Security findings."
              />
            </WorkbenchLink>
          }
        />
      ) : query.error && !query.isFetching ? (
        <WorkbenchState
          tone="danger"
          title={
            <FormattedMessage
              id="defenseFactory.inbox.readError"
              defaultMessage="Couldn’t load imported findings"
              description="Private inbox read failed; cached evidence is hidden."
            />
          }
          action={
            <WorkbenchButton onClick={refresh}>
              <FormattedMessage
                id="defenseFactory.inbox.retry"
                defaultMessage="Try again"
                description="Retry a private inbox read."
              />
            </WorkbenchButton>
          }
        />
      ) : !result ? (
        <WorkbenchState loading>
          <FormattedMessage
            id="defenseFactory.inbox.loading"
            defaultMessage="Loading your imported findings…"
            description="Private inbox evidence loading state."
          />
        </WorkbenchState>
      ) : !findings ? (
        <WorkbenchState
          title={
            <FormattedMessage
              id="defenseFactory.inbox.contextChanged"
              defaultMessage="Your imported findings changed. Refresh to start again."
              description="A reset invalidated the current private inbox page cursor."
            />
          }
        />
      ) : (
        <>
          {findings.data.length === 0 ? (
            <WorkbenchState
              title={
                !emptyInbox ? (
                  <FormattedMessage
                    id="defenseFactory.inbox.emptyPage"
                    defaultMessage="No findings on this page"
                    description="Continue to the next page or refresh to start a new listing."
                  />
                ) : (
                  <FormattedMessage
                    id="defenseFactory.inbox.empty"
                    defaultMessage="No imported findings yet"
                    description="Private inbox empty state."
                  />
                )
              }
            />
          ) : (
            <RawFindingsTable
              findings={findings.data}
              extension={activeExtension}
            />
          )}
          {(findings.data.length > 0 ||
            pages.length > 0 ||
            findings.has_more) && (
            <WorkbenchTableFooter
              summary={
                <FormattedMessage
                  id="defenseFactory.inbox.pageCount"
                  defaultMessage="{count, plural, one {# finding on this page} other {# findings on this page}}"
                  description="Count of private reports in the current page, not the whole inbox."
                  values={{ count: findings.data.length }}
                />
              }
            >
              <WorkbenchPagination
                busy={query.isFetching}
                canGoPrevious={pages.length > 0}
                canGoNext={findings.has_more && findings.next !== null}
                previousLabel={intl.formatMessage({
                  id: "defenseFactory.inbox.previous",
                  defaultMessage: "Previous",
                  description: "Previous private findings page.",
                })}
                nextLabel={intl.formatMessage({
                  id: "defenseFactory.inbox.next",
                  defaultMessage: "Next",
                  description: "Next private findings page.",
                })}
                onPrevious={() => setPages((previous) => previous.slice(0, -1))}
                onNext={() => {
                  const next = findings.next;
                  if (next)
                    setPages((previous) => [
                      ...previous,
                      {
                        token: next,
                        contextVersion: result.context.context_version,
                      },
                    ]);
                }}
              />
            </WorkbenchTableFooter>
          )}
        </>
      )}
    </section>
  );
}
