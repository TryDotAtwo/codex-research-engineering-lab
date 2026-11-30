import { LoadingIndicator } from "@oai/ds/ui/indicator";
import { Menu } from "@oai/ds/ui/menu";
import { Tooltip } from "@oai/ds/ui/tooltip";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, type ReactNode } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { useCloud } from "./app-context";
import { securityClient } from "./client";
import { ExternalLink } from "./link";
import { getDiscoveryConnectorIds } from "./repository-catalog";
import { getRepositoryConnectionState } from "./repository-connector";
import { WorkbenchButton as Button } from "./workbench/controls";
import { WorkbenchIcon } from "./workbench/icons";
import {
  ScanSetupFieldRow,
  ScanSetupRetryNotice,
} from "./workbench/scan-setup-layout";

function ConfigureRepositoryAccess({
  connectorId,
  disabled = false,
  multiple,
  onOpen,
  variant = "field",
}: {
  connectorId: string;
  disabled?: boolean;
  multiple: boolean;
  onOpen?: () => void;
  variant?: "field" | "menu" | "inline";
}) {
  const cloud = useCloud();
  const connection = cloud.githubConnections?.find(
    (item) => item.connectorId === connectorId,
  );
  const access = useQuery({
    queryKey: [
      "github-access",
      cloud.accountId,
      cloud.identity?.workspaceId,
      cloud.identity?.userId,
      connectorId,
    ],
    queryFn: () =>
      securityClient.request({
        operation: "github_access",
        parameters: { query: { connector_id: connectorId } },
      }),
    staleTime: 60_000,
  });
  const label = multiple ? (
    <FormattedMessage
      id="defenseFactory.plugin.configureConnectionAccess"
      defaultMessage="Configure {connection} access"
      description="Open GitHub repository access settings for a named connection."
      values={{ connection: connection?.label ?? connectorId ?? "GitHub" }}
    />
  ) : variant === "menu" ? (
    <FormattedMessage
      id="defenseFactory.plugin.configureRepositoryAccessMenu"
      defaultMessage="Configure repository access"
      description="Open GitHub repository access settings from the repository menu."
    />
  ) : (
    <FormattedMessage
      id="defenseFactory.plugin.configureRepositoryAccess"
      defaultMessage="Configure access"
      description="Open GitHub to grant organization and repository access."
    />
  );
  if (
    variant === "inline" &&
    (!access.isSuccess || !access.data.installation_url)
  )
    return null;
  if (variant === "menu") {
    const url = access.isError ? undefined : access.data?.installation_url;
    const content = (
      <>
        {label}
        {access.isFetching ? (
          <LoadingIndicator size={16} aria-hidden="true" />
        ) : (
          <WorkbenchIcon name="externalLink" />
        )}
      </>
    );
    return disabled || access.isFetching || !url ? (
      <Menu.Item disabled onSelect={() => undefined}>
        {content}
      </Menu.Item>
    ) : (
      <Menu.Link as={ExternalLink} href={url} onClick={onOpen}>
        {content}
      </Menu.Link>
    );
  }
  if (access.isPending || disabled)
    return (
      <button
        type="button"
        disabled
        className="break-all text-token-text-secondary underline"
      >
        {label}
      </button>
    );
  if (access.isError)
    return (
      <ScanSetupRetryNotice
        retrying={access.isFetching}
        onRetry={() => access.refetch()}
      >
        <FormattedMessage
          id="defenseFactory.plugin.repositoryAccessError"
          defaultMessage="GitHub access settings could not be loaded."
          description="Loading a connection's GitHub setup link failed."
        />
      </ScanSetupRetryNotice>
    );
  if (!access.data.installation_url)
    return (
      <FormattedMessage
        id="defenseFactory.plugin.repositoryAccessUnavailable"
        defaultMessage="Ask your GitHub administrator to configure repository access for {connection}."
        description="No GitHub setup URL is available for this connection."
        values={{ connection: connection?.label ?? connectorId ?? "GitHub" }}
      />
    );
  return (
    <ExternalLink
      href={access.data.installation_url}
      className="break-all text-token-text-primary underline"
      onClick={onOpen}
    >
      {label}
    </ExternalLink>
  );
}

/** Keep return-to-app refresh alive after an access menu has closed. */
export function useRepositoryAccessRefresh() {
  const membershipEnabled = useCloud().securityReviewRolloutEnabled === true;
  const cache = useQueryClient();
  const accessTrip = useRef<"idle" | "opening" | "away">("idle");
  const { mutateAsync: refresh, isPending } = useMutation({
    mutationFn: async () => {
      accessTrip.current = "idle";
      await Promise.all(
        [
          "repository-catalog",
          "repository",
          "github-access",
          ...(membershipEnabled
            ? [
                "repository-selection",
                "monitoring-metadata",
                "scan-filter-repositories",
                "repository-review-membership",
                "membership-repository-metadata",
                "workflow-schedules",
              ]
            : []),
        ].map((key) =>
          cache.invalidateQueries(
            { queryKey: [key] },
            { cancelRefetch: false },
          ),
        ),
      );
    },
  });
  useEffect(() => {
    const onLeave = () => {
      if (accessTrip.current === "opening") accessTrip.current = "away";
    };
    const onReturn = () => {
      if (
        accessTrip.current === "away" &&
        document.visibilityState === "visible"
      ) {
        accessTrip.current = "idle";
        refresh();
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") onLeave();
      else onReturn();
    };
    window.addEventListener("blur", onLeave);
    window.addEventListener("focus", onReturn);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("blur", onLeave);
      window.removeEventListener("focus", onReturn);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [refresh]);
  return {
    refresh,
    isPending,
    onOpen: () => {
      accessTrip.current = "opening";
    },
  };
}

export function RepositoryAccessMenuItem({
  connectorId,
  multiple,
  onOpen,
}: {
  connectorId: string;
  multiple: boolean;
  onOpen: () => void;
}) {
  return (
    <ConfigureRepositoryAccess
      connectorId={connectorId}
      multiple={multiple}
      onOpen={onOpen}
      variant="menu"
    />
  );
}

/** Inline access links for the repository, or all known connections on legacy pages. */
export function RepositoryAccessLink({
  repositoryId,
  connectorId,
}: {
  repositoryId?: string | null;
  connectorId?: string | null;
}) {
  const cloud = useCloud();
  if (cloud.access !== "allowed" || !cloud.githubAccessEnabled) return null;
  const targetConnectorId = repositoryId
    ? getRepositoryConnectionState(cloud, repositoryId, connectorId).connectorId
    : connectorId;
  const ids = getDiscoveryConnectorIds(cloud).filter(
    (id): id is string =>
      id !== undefined &&
      (targetConnectorId == null || id === targetConnectorId),
  );
  if (!ids.length) return null;
  return (
    <span className="inline-flex flex-wrap gap-x-2">
      {ids.map((id) => (
        <ConfigureRepositoryAccess
          key={id}
          connectorId={id}
          multiple={ids.length > 1}
          variant="inline"
        />
      ))}
    </span>
  );
}

/** Refresh discovery without replacing the selected repository or scan draft. */
export function RepositoryAccess({
  label,
  children,
  enabled,
  connectorIds,
  fetching,
  stacked = false,
  supplementaryControl,
}: {
  label: ReactNode;
  children: ReactNode;
  enabled: boolean;
  connectorIds: Array<string | undefined>;
  fetching: boolean;
  stacked?: boolean;
  supplementaryControl?: ReactNode;
}) {
  const cloud = useCloud();
  const intl = useIntl();
  // Discovery's legacy fallback is not evidence of a public GitHub connection.
  const accessConnectorIds = connectorIds.filter((id) => id !== undefined);
  const refreshLabel = intl.formatMessage({
    id: "defenseFactory.plugin.refreshRepositories",
    defaultMessage: "Refresh",
    description: "Refresh accessible GitHub repositories after access changes.",
  });
  const { refresh, isPending, onOpen } = useRepositoryAccessRefresh();
  const accessHelp = enabled &&
    cloud.githubAccessEnabled &&
    accessConnectorIds.length > 0 && (
      <div className="flex flex-wrap items-baseline gap-x-1 gap-y-1 text-[12px] leading-4 text-token-text-secondary">
        <span>
          <FormattedMessage
            id="defenseFactory.plugin.missingRepository"
            defaultMessage="Missing a repository?"
            description="Help for connected GitHub users who cannot find their repository."
          />
        </span>
        {accessConnectorIds.map((connectorId) => (
          <ConfigureRepositoryAccess
            key={connectorId}
            connectorId={connectorId}
            disabled={fetching || isPending}
            multiple={accessConnectorIds.length > 1}
            onOpen={onOpen}
          />
        ))}
      </div>
    );
  if (stacked)
    return (
      <div className="df-scan-repository-field">
        <div className="flex items-center justify-between">
          {label}
          {enabled ? (
            <Tooltip content={refreshLabel}>
              <Button
                color="ghost"
                size="iconCircleSm"
                radius="small"
                aria-label={refreshLabel}
                disabled={fetching || isPending}
                onClick={() => refresh()}
              >
                <WorkbenchIcon name="refresh" />
              </Button>
            </Tooltip>
          ) : null}
        </div>
        {children}
        {supplementaryControl}
      </div>
    );
  return (
    <ScanSetupFieldRow
      label={label}
      value={
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex min-w-0 items-center gap-1">
            <div className="min-w-0 flex-1">{children}</div>
            {enabled && (
              <Tooltip content={refreshLabel}>
                <Button
                  color="ghost"
                  size="iconCircleSm"
                  radius="small"
                  className="shrink-0"
                  aria-label={refreshLabel}
                  disabled={fetching || isPending}
                  onClick={() => refresh()}
                >
                  <WorkbenchIcon name="refresh" />
                </Button>
              </Tooltip>
            )}
          </div>
          {supplementaryControl}
        </div>
      }
      valueDescription={accessHelp}
    />
  );
}

/** Kept outside the scrollable results, including empty and error states. */
export function RepositoryAccessFooter({
  connectorIds,
  onOpen,
  disabled = false,
}: {
  connectorIds: Array<string | undefined>;
  onOpen: () => void;
  disabled?: boolean;
}) {
  const cloud = useCloud();
  const ids = connectorIds.filter((id): id is string => id !== undefined);
  if (!cloud.githubAccessEnabled || !ids.length) return null;
  return (
    <div className="df-repository-access-footer">
      <FormattedMessage
        id="defenseFactory.plugin.missingRepository"
        defaultMessage="Missing a repository?"
        description="Help for connected GitHub users who cannot find their repository."
      />
      {ids.map((id) => (
        <ConfigureRepositoryAccess
          key={id}
          connectorId={id}
          disabled={disabled}
          multiple={ids.length > 1}
          onOpen={onOpen}
        />
      ))}
    </div>
  );
}
