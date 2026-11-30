import { useQuery } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { FormattedMessage } from "react-intl";

import { useCloud } from "../app-context";
import { securityClient } from "../client";
import { automaticReviewEnabled } from "../bulk-security-review-model";
import { repositoryReviewKey, scanListData } from "../scan-list-queries";
import { RequestState } from "../ui";
import { WorkbenchStatusBadge } from "./layout";

type RepositoryReviewProps = { repoId: string; repoConnectorId?: string };

/** Repository/team configuration only; individual author preferences are not shown. */
export function RepositorySecurityReviewStatus({
  repoId,
  repoConnectorId,
  lazy = false,
}: RepositoryReviewProps & { lazy?: boolean }) {
  const cloud = useCloud();
  const [visible, setVisible] = useState(!lazy);
  // Keep offscreen rows disabled, including after they've been visited, so
  // returning from settings only refreshes repositories currently on screen.
  const observe = useCallback(
    (element: HTMLDivElement | null) => {
      if (!element || !lazy) return;
      const observer = new IntersectionObserver(([entry]) =>
        setVisible(entry?.isIntersecting ?? false),
      );
      observer.observe(element);
      return () => observer.disconnect();
    },
    [lazy],
  );
  const settings = useQuery({
    queryKey: [
      ...repositoryReviewKey(cloud),
      repoId,
      repoConnectorId,
    ],
    queryFn: () =>
      securityClient.request({
        operation: "security_review_get",
        parameters: { path: { repo_id: repoId }, query: { connector_id: repoConnectorId } },
      }),
    enabled: cloud.securityReviewRolloutEnabled === true && visible,
    staleTime: 30_000,
    refetchOnMount: lazy ? true : "always",
    refetchOnWindowFocus: "always",
  });
  if (cloud.securityReviewRolloutEnabled !== true) return null;
  const data = scanListData(settings);
  const review = data?.security_review;
  // A repository-wide disable overrides the team setting. Personal opt-ins do
  // not affect this indicator.
  const enabled = automaticReviewEnabled(review ?? null);
  const badge = (
    <WorkbenchStatusBadge variant={enabled ? "success" : "neutral"}>
      <FormattedMessage
        id="codexSecurity.repository.securityReview.status"
        defaultMessage="{status, select, enabled {Enabled} disabled {Disabled} other {Unavailable}}"
        description="Whether repository or team settings enable automatic Security Reviews, without considering individual author preferences."
        values={{ status: !review ? "unavailable" : enabled ? "enabled" : "disabled" }}
      />
    </WorkbenchStatusBadge>
  );
  return (
    <div ref={observe} className="flex min-h-8 items-center gap-1">
      {!data ? (
        <RequestState error={settings.error} retry={() => settings.refetch()}>
          <FormattedMessage
            id="codexSecurity.repository.securityReview.statusError"
            defaultMessage="Status unavailable"
            description="The repository Security Review setting could not be loaded; retry is available."
          />
        </RequestState>
      ) : (
        badge
      )}
    </div>
  );
}
