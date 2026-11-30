import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useState } from "react";
import { FormattedMessage } from "react-intl";

import { useCloud } from "../app-context";
import { reviewStatuses, supportsSecurityReview } from "../bulk-security-review-model";
import { DefenseFactoryRequestError, securityClient } from "../client";
import type { DefenseFactoryResponse } from "../contract";
import { ExternalLink } from "../link";
import { repositoryReviewKey } from "../scan-list-queries";

function reviewSetting(repoId: string, response: DefenseFactoryResponse<"security_review_query">) {
  const [row] = response.results;
  if (response.results.length !== 1 || row?.repository !== repoId) return "unavailable";
  if (row.status !== "ok") return row.status === "forbidden" ? "forbidden" : "unavailable";
  const status = reviewStatuses([repoId], response)[repoId];
  return status === "enabled" &&
    row.setting?.security_review?.review_preference === "review_everyone"
    ? "required"
    : status;
}

export class RepositoryReviewSaveError extends Error {}

async function readSetting(repoId: string) {
  try {
    const response = await securityClient.request({
      operation: "security_review_query", requestBody: { repositories: [repoId] },
    });
    return reviewSetting(repoId, response);
  } catch (error) {
    return error instanceof DefenseFactoryRequestError && error.status === 403 ? "forbidden" : "unavailable";
  }
}

export function useRepositoryReviewSettings(repoId: string) {
  const cloud = useCloud();
  const cache = useQueryClient();
  const visible = cloud.securityReviewRolloutEnabled === true;
  const canQuery =
    visible &&
    cloud.securityReviewEnabled === true &&
    cloud.securityReviewBatchEnabled === true &&
    !!cloud.identity?.workspaceId &&
    supportsSecurityReview(repoId);
  const [setting, setSetting] = useState<ReturnType<typeof reviewSetting>>();
  const [draft, setDraft] = useState<boolean | null>(null);

  useEffect(() => {
    if (!canQuery) return;
    let open = true;
    queueMicrotask(async () => {
      if (!open) return;
      const current = await readSetting(repoId);
      if (open) setSetting(current);
    });
    return () => { open = false; };
  }, [canQuery, repoId]);

  const checked = setting === "enabled" || setting === "required";
  const canEdit =
    canQuery &&
    cloud.isWorkspaceAdmin !== false &&
    (setting === "ready" || (setting === "enabled" && cloud.securityReviewDisableEnabled === true));
  const dirty = canEdit && draft !== null && draft !== checked;
  async function save() {
    if (!dirty) return;
    try {
      const response = await securityClient.request({
        operation: draft ? "security_review_enable" : "security_review_disable",
        requestBody: { repositories: [repoId] },
      });
      const saved = reviewSetting(repoId, response);
      if (saved !== (draft ? "enabled" : "ready"))
        throw new Error("Review setting was not confirmed.");
      setSetting(saved);
    } catch (error) {
      setSetting(undefined);
      void readSetting(repoId).then(setSetting);
      throw new RepositoryReviewSaveError("Review setting was not confirmed.", { cause: error });
    } finally {
      setDraft(null);
      void cache.invalidateQueries({ queryKey: repositoryReviewKey(cloud) });
    }
  }
  return {
    visible,
    canEdit,
    dirty,
    save,
    pending: canQuery && setting === undefined,
    checked: canEdit ? draft ?? checked : checked,
    denied: setting === "forbidden" || cloud.isWorkspaceAdmin === false,
    policyLocked: setting === "policy_blocked" || setting === "required",
    href: `${cloud.webOrigin}/settings/code-review/repositories/${encodeURIComponent(repoId)}`,
    change: setDraft,
  };
}

export function RepositoryReviewField({
  review,
  busy,
  saveFailed,
}: {
  review: ReturnType<typeof useRepositoryReviewSettings>;
  busy: boolean;
  saveFailed: boolean;
}) {
  const id = useId();
  if (!review.visible) return null;
  return (
    <div className="border-b border-token-border-light pb-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <label htmlFor={id} className="text-[14px] leading-5">
            <FormattedMessage
              id="security.repository.prReviews.label"
              defaultMessage="Review pull requests"
              description="Workspace automatic Security Review switch for this repository."
            />
          </label>
          <p id={id + "-description"} className="df-monitoring-field-hint mt-1">
            <FormattedMessage
              id="security.repository.prReviews.descriptionWithSettings"
              defaultMessage="Review pull requests from workspace members for security issues. When off, individual preferences apply. <settings>Full review settings</settings>"
              description="The link opens advanced Code Review settings for this repository."
              values={{
                settings: (label) => (
                  <ExternalLink
                    href={review.href}
                    openInNewTab
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline"
                  >
                    {label}
                  </ExternalLink>
                ),
              }}
            />
          </p>
        </div>
        <span className="df-monitoring-toggle">
          <input
            id={id}
            type="checkbox"
            role="switch"
            aria-describedby={id + "-description"}
            checked={review.checked}
            disabled={busy || !review.canEdit}
            onChange={(event) => review.change(event.target.checked)}
          />
        </span>
      </div>
      {(saveFailed || !review.canEdit) && (
        <p role={saveFailed ? "alert" : "status"} className="df-monitoring-field-hint mt-2">
          <FormattedMessage
            id="security.repository.prReviews.availability"
            defaultMessage="{state, select, loading {Loading…} denied {You don’t have permission to change this setting.} failed {Couldn’t confirm the change. Check the current review setting before trying again.} locked {Repository-wide policy controls this setting.} other {Workspace review setup is unavailable for this repository.}}"
            description="Status of the repository review setting or a change that could not be confirmed."
            values={{ state: review.pending ? "loading" : review.denied ? "denied" : saveFailed ? "failed" : review.policyLocked ? "locked" : "unavailable" }}
          />
        </p>
      )}
    </div>
  );
}
