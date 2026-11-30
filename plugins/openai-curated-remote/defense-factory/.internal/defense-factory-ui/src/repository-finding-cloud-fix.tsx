import { useEffect, useRef, useState, type ReactNode } from "react";
import { defineMessages, useIntl } from "react-intl";

import { useCloud } from "./app-context";
import { openLink, securityClient } from "./client";
import { WorkbenchButton } from "./workbench/controls";

const messages = defineMessages({
  fix: {
    id: "securityCloud.finding.cloudFix.fix",
    defaultMessage: "Fix in Codex",
    description: "Start a new Cloud thread to fix this repository finding",
  },
  failed: {
    id: "securityCloud.finding.cloudFix.failed",
    defaultMessage:
      "Couldn’t start or open the fix in Codex. Trying again may create another thread.",
    description: "Cloud fix failure; an explicit retry launches a new thread",
  },
});

export function RepositoryFindingFixAction({
  findingId,
  fallback,
}: {
  findingId: string;
  fallback: ReactNode;
}) {
  const cloud = useCloud();
  const scope = JSON.stringify([
    cloud.accountId,
    cloud.identity?.workspaceId,
    cloud.identity?.userId,
    findingId,
  ]);
  return cloud.fixWithCodexCloudEnabled &&
    cloud.fixWithCodexCloudBackendVersion === 1 ? (
    <CloudFixAction key={scope} findingId={findingId} />
  ) : (
    fallback
  );
}

function CloudFixAction({ findingId }: { findingId: string }) {
  const intl = useIntl();
  const [state, setState] = useState<"idle" | "pending" | "failed">("idle");
  const inFlight = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function start() {
    if (inFlight.current) return;
    inFlight.current = true;
    setState("pending");
    try {
      const { thread_id } = await securityClient.request({
        operation: "findings_cloud_fix_start",
        parameters: { path: { id: findingId } },
      });
      if (!mounted.current) return;
      await openLink(
        `codex://threads/${encodeURIComponent(thread_id)}?hostId=durable`,
      );
      if (mounted.current) setState("idle");
    } catch {
      if (mounted.current) setState("failed");
    } finally {
      inFlight.current = false;
    }
  }

  return (
    <div className="max-w-sm space-y-2">
      <WorkbenchButton
        type="button"
        disabled={state === "pending"}
        loading={state === "pending"}
        onClick={(event) => {
          if (event.detail <= 1) void start();
        }}
      >
        {intl.formatMessage(messages.fix)}
      </WorkbenchButton>
      {state === "failed" && (
        <p role="alert" className="text-sm text-secondary">
          {intl.formatMessage(messages.failed)}
        </p>
      )}
    </div>
  );
}
