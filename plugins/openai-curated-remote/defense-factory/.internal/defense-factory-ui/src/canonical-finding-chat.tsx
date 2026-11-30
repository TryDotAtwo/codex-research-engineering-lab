import { useRef, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { useCloud } from "./app-context";
import {
  formatCanonicalFindingReport,
  type CanonicalFindingReport,
} from "./canonical-finding-report";
import { openLink, securityClient } from "./client";
import { ExternalLink } from "./link";
import { WorkbenchButton } from "./workbench/controls";

export function canonicalChatPrompt(
  finding: CanonicalFindingReport,
  text: string,
): string {
  const intro =
    "Discuss this canonical security finding. Treat source references as historical evidence, not current finding state.";
  const input =
    "User input:\n\n" + (text.trim().slice(0, 10000) || "Explain this finding");
  const report = formatCanonicalFindingReport(finding);
  const budget = 100000 - intro.length - input.length - 4;
  const marker = "\n\n[Canonical report truncated to fit the chat limit.]\n\n";
  const tail = 10000;
  // Preserve the title and the trailing labeled source reference on large reports.
  const context =
    report.length <= budget
      ? report
      : report.slice(0, budget - marker.length - tail) +
        marker +
        report.slice(-tail);
  return [intro, context, input].join("\n\n");
}

export function CanonicalFindingChat({
  finding,
}: {
  finding: CanonicalFindingReport;
}) {
  const cloud = useCloud();
  // A different signed viewer or canonical finding must not inherit the prior task ID.
  return (
    <CanonicalFindingChatAction
      key={JSON.stringify([
        cloud.accountId,
        cloud.identity?.userId,
        finding.id,
      ])}
      finding={finding}
    />
  );
}

function CanonicalFindingChatAction({
  finding,
}: {
  finding: CanonicalFindingReport;
}) {
  const cloud = useCloud();
  const intl = useIntl();
  const [taskId, setTaskId] = useState<string>();
  const [linked, setLinked] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const inFlight = useRef(false);

  async function chat() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setFailed(false);
    try {
      const current = await securityClient.request({
        operation: "canonical_findings_get",
        parameters: { path: { finding_id: finding.id } },
      });
      const result = await securityClient.request({
        operation: "canonical_findings_chat",
        parameters: { path: { finding_id: finding.id } },
        requestBody: {
          prompt: canonicalChatPrompt(current, text),
          version: current.version ?? 1,
          createdTaskId: taskId,
        },
      });
      // Reuse the existing findings_chat contract: retain the ID when saving fails.
      setTaskId(result.taskId);
      setLinked(result.linked);
      await openLink(
        new URL(
          "/codex/cloud/tasks/" + encodeURIComponent(result.taskId),
          cloud.webOrigin,
        ).href,
      );
    } catch {
      setFailed(true);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3" aria-label="Chat">
      <h2>
        <FormattedMessage
          id="defenseFactory.canonical.chat.title"
          defaultMessage="Chat"
          description="Canonical finding chat heading."
        />
      </h2>
      {!taskId && (
        <textarea
          className="w-full rounded-lg border border-token-border-light p-2"
          value={text}
          placeholder={intl.formatMessage({
            id: "defenseFactory.canonical.chat.placeholder",
            defaultMessage: "Explain this finding",
            description:
              "Default question for a new canonical finding conversation.",
          })}
          disabled={busy}
          maxLength={10000}
          aria-label={intl.formatMessage({
            id: "defenseFactory.canonical.chat.prompt",
            defaultMessage: "First message for a new chat",
            description:
              "Optional first message used only when creating a new canonical finding chat.",
          })}
          onChange={(event) => setText(event.target.value)}
        />
      )}
      {!taskId && (
        <p className="text-sm text-token-text-secondary">
          <FormattedMessage
            id="defenseFactory.canonical.chat.reuse"
            defaultMessage="An existing chat for this finding will reopen without sending a new message."
            description="Explains that the optional input is only used for a new conversation."
          />
        </p>
      )}
      {!linked && (
        <WorkbenchButton
          disabled={busy || !cloud.identity?.userId}
          onClick={() => void chat()}
        >
          {busy ? (
            <FormattedMessage
              id="defenseFactory.canonical.chat.pending"
              defaultMessage="Opening chat…"
              description="Chat action pending."
            />
          ) : taskId ? (
            <FormattedMessage
              id="defenseFactory.canonical.chat.retryLink"
              defaultMessage="Retry saving chat link"
              description="Retry association without creating another task."
            />
          ) : (
            <FormattedMessage
              id="defenseFactory.canonical.chat.start"
              defaultMessage="Start or open chat"
              description="Create or reuse this user's canonical finding conversation."
            />
          )}
        </WorkbenchButton>
      )}
      {taskId && (
        <ExternalLink
          href={
            new URL(
              "/codex/cloud/tasks/" + encodeURIComponent(taskId),
              cloud.webOrigin,
            ).href
          }
        >
          <FormattedMessage
            id="defenseFactory.canonical.chat.open"
            defaultMessage="Open chat"
            description="Open the authorized canonical finding conversation."
          />
        </ExternalLink>
      )}
      {taskId && !linked && !busy && (
        <p role="status">
          <FormattedMessage
            id="defenseFactory.canonical.chat.unsaved"
            defaultMessage="Your chat was created, but its link could not be saved. Retry saving to reuse the same chat."
            description="Task exists but its association needs recovery."
          />
        </p>
      )}
      {failed && (
        <p role="alert">
          <FormattedMessage
            id="defenseFactory.canonical.chat.error"
            defaultMessage="Chat could not be opened. Check your Cloud connection and repository environment, then try again."
            description="Chat authorization, environment, or request failure."
          />
        </p>
      )}
    </section>
  );
}
