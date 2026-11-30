import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { useCloud } from "./app-context";
import {
  BulkSecurityReviewBody,
  securityReviewSetupPermissionMessage,
} from "./bulk-security-review";
import type { ReviewRepository } from "./bulk-security-review-model";
import { connectGithub } from "./client";
import { canSetUpFirstUseReviews } from "./first-use-review-setup";
import { FirstUseGitHubProvider, FirstUseSetupHeader } from "./first-use-setup";
import { RepositoryAccessLink } from "./repository-access";
import { getRepositoryConnectionState } from "./repository-connector";
import { requiresGithubAuthorization } from "./request-error";
import { useDebouncedValue } from "./use-debounced-value";
import { useRepositoryCatalog } from "./use-repository-catalog";
import {
  WorkbenchButton as Button,
  WorkbenchSearchInput,
} from "./workbench/controls";
import "./first-use-reviews.css";

type Props = {
  onBack: () => void;
  onComplete: (repositories: ReviewRepository[]) => void;
  onActivated: () => void;
  onSelectionCountChange: (count: number) => void;
};

export function FirstUseReviews({
  onBack,
  onComplete,
  onActivated,
  onSelectionCountChange,
}: Props) {
  const cloud = useCloud();
  const intl = useIntl();
  const cache = useQueryClient();
  const searchId = useId();
  const [search, setSearch] = useState("");
  const term = useDebouncedValue(search.trim(), 250);
  const allowed = canSetUpFirstUseReviews(cloud);
  const connection = getRepositoryConnectionState(cloud, null, null, true);
  const catalog = useRepositoryCatalog(
    term,
    allowed && connection.status !== "connect",
  );
  const termPending = term !== search.trim();
  const needsConnection = connection.status === "connect";
  const {
    mutate: connect,
    isPending: connecting,
    isError: connectionError,
  } = useMutation({
    mutationFn: (connectorId: string | undefined) => {
      if (!connectorId) throw new Error("GitHub connection unavailable");
      return connectGithub(connectorId);
    },
    onSuccess: async () => {
      await cache.invalidateQueries({ queryKey: ["bootstrap"] });
      await cache.invalidateQueries({
        queryKey: [
          "repository-catalog",
          cloud.accountId,
          cloud.identity?.workspaceId,
          cloud.identity?.userId,
        ],
      });
    },
  });
  const back = (
    <Button color="outlineSurface" onClick={onBack}>
      <FormattedMessage
        id="security.onboarding.prReviewBack"
        defaultMessage="Back"
        description="Return to the Welcome use cases."
      />
    </Button>
  );
  const searchLabel = intl.formatMessage({
    id: "security.onboarding.prReviewSearch",
    defaultMessage: "Search repositories",
    description:
      "Search the connected GitHub repositories for automatic pull request reviews.",
  });
  return (
    <section className="df-first-use-setup">
      <FirstUseSetupHeader
        key={needsConnection ? "connect" : "configure"}
        greeting={
          needsConnection ? (
            <FormattedMessage
              id="security.onboarding.prReviewConnectGreeting"
              defaultMessage="Set up PR reviews"
              description="Use case shown above the GitHub connection step."
            />
          ) : (
            <FormattedMessage
              id="security.onboarding.prReviewGreeting"
              defaultMessage="Pull request reviews"
              description="Eyebrow for the first PR review configuration."
            />
          )
        }
        title={
          needsConnection ? (
            <FormattedMessage
              id="security.onboarding.prReviewConnectTitle"
              defaultMessage="Connect GitHub"
              description="Title for connecting GitHub to enable PR reviews."
            />
          ) : (
            <FormattedMessage
              id="security.onboarding.prReviewTitle"
              defaultMessage="Set up PR reviews"
              description="Title for choosing repositories to receive automatic PR reviews."
            />
          )
        }
        description={
          needsConnection ? (
            <FormattedMessage
              id="security.onboarding.prReviewConnectDescription"
              defaultMessage="Connect your GitHub organization to see which repositories are available for PR reviews."
              description="Explains which access is required for the first PR review selection."
            />
          ) : (
            <FormattedMessage
              id="security.onboarding.prReviewDescription"
              defaultMessage="Choose where Codex Security reviews new pull requests from workspace members."
              description="Explains repository selection for first-use PR review setup."
            />
          )
        }
      />
      {!allowed ? (
        <div className="df-first-use-form df-first-use-review-body">
          <p role="alert">
            <FormattedMessage {...securityReviewSetupPermissionMessage} />
          </p>
          {back}
        </div>
      ) : needsConnection ? (
        <FirstUseGitHubProvider
          connecting={connecting}
          onConnect={() => connect(connection.connectorId)}
          onBack={onBack}
          description={
            <FormattedMessage
              id="security.onboarding.prReviewConnectHelp"
              defaultMessage="Authorize access in GitHub. Then choose which repositories get PR reviews."
              description="Describes the GitHub authorization handoff before PR setup."
            />
          }
        >
          {connectionError && (
            <p role="alert">
              <FormattedMessage
                id="defenseFactory.plugin.connectGithubError"
                defaultMessage="GitHub connection setup could not be completed. Try again."
                description="Sanitized error shown when GitHub connection setup fails."
              />
            </p>
          )}
        </FirstUseGitHubProvider>
      ) : !catalog.canQuery ? (
        <div className="df-first-use-form df-first-use-review-body">
          <p role="status">
            <FormattedMessage
              id="security.onboarding.prReviewDiscoveryUnavailable"
              defaultMessage="Repository access could not be confirmed. Check your GitHub connection and try again."
              description="Explains why PR setup cannot query any GitHub connection."
            />
          </p>
          <div className="df-first-use-review-footer">
            {back}
            <Button
              color="outlineSurface"
              onClick={() =>
                void cache.invalidateQueries({ queryKey: ["bootstrap"] })
              }
            >
              <FormattedMessage
                id="security.onboarding.prReviewRetry"
                defaultMessage="Try again"
                description="Retry repository discovery for PR setup."
              />
            </Button>
          </div>
        </div>
      ) : (
        <div
          className="df-first-use-form"
          role="region"
          aria-label={intl.formatMessage({
            id: "security.onboarding.prReviewRegion",
            defaultMessage: "Set up PR security reviews",
            description:
              "Labels the inline repository selection and enablement actions.",
          })}
        >
          <BulkSecurityReviewBody
            repositories={catalog.repositories.map((repo) => ({
              id: repo.id,
              name: repo.repository_full_name,
            }))}
            isMember={false}
            onClose={onBack}
            onEnabled={onActivated}
            inline={{
              onComplete,
              onSelectionCountChange,
              term,
              search: (selectedCount) => (
                <>
                  <div className="df-first-use-review-title">
                    <label
                      htmlFor={searchId}
                      className="df-first-use-review-label"
                    >
                      <FormattedMessage
                        id="security.onboarding.prReviewRepositories"
                        defaultMessage="Repositories"
                        description="Labels the repository list for PR review configuration."
                      />
                    </label>
                    {selectedCount > 0 && (
                      <span>
                        <FormattedMessage
                          id="security.onboarding.prReviewSelectedCount"
                          defaultMessage="{count} selected"
                          description="Number of authorized repositories selected for automatic PR reviews."
                          values={{ count: selectedCount }}
                        />
                      </span>
                    )}
                  </div>
                  <WorkbenchSearchInput
                    id={searchId}
                    label={searchLabel}
                    placeholder={searchLabel}
                    searchQuery={search}
                    onSearchQueryChange={setSearch}
                  />
                </>
              ),
              pending: catalog.isFetching || termPending,
              catalogFeedback: (
                <>
                  {(catalog.isFetching || termPending) && (
                    <p role="status">
                      <FormattedMessage
                        id="security.onboarding.prReviewLoading"
                        defaultMessage="Loading repositories…"
                        description="Announces a repository search or page load."
                      />
                    </p>
                  )}
                  {catalog.error && (
                    <div role="alert">
                      <FormattedMessage
                        id="security.onboarding.prReviewCatalogFailure"
                        defaultMessage="Some repositories could not be loaded."
                        description="Repository discovery failed or returned partial results."
                      />{" "}
                      <Button
                        color="ghostSecondary"
                        onClick={() => void catalog.refetch()}
                      >
                        <FormattedMessage
                          id="security.onboarding.prReviewRetry"
                          defaultMessage="Try again"
                          description="Retry repository discovery for PR setup."
                        />
                      </Button>
                    </div>
                  )}
                  {catalog.failedConnections
                    .filter((item) => requiresGithubAuthorization(item.error))
                    .map((item) => (
                      <Button
                        key={item.connectorId}
                        color="outlineSurface"
                        disabled={connecting}
                        onClick={() => connect(item.connectorId)}
                      >
                        <FormattedMessage
                          id="security.onboarding.prReviewReconnect"
                          defaultMessage="Reconnect GitHub"
                          description="Restore authorization for an unavailable GitHub connection."
                        />
                      </Button>
                    ))}
                  {!catalog.isFetching &&
                    !termPending &&
                    !catalog.error &&
                    !catalog.repositories.length && <RepositoryAccessLink />}
                  {catalog.hasNextPage && (
                    <Button
                      color="ghostSecondary"
                      disabled={catalog.isFetching}
                      onClick={() => void catalog.fetchNextPage()}
                    >
                      <FormattedMessage
                        id="security.onboarding.prReviewMore"
                        defaultMessage="Load more repositories"
                        description="Fetch the next page of connected GitHub repositories."
                      />
                    </Button>
                  )}
                </>
              ),
            }}
          />
        </div>
      )}
    </section>
  );
}
