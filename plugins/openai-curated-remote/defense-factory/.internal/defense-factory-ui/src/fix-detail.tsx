import { useFindingDetailUrls } from "./use-finding-detail-urls";
import { CodexNew } from "@oai/ds/icons/codex-new";
import { ChevronDown } from "@oai/ds/icons/chevron-down";
import { Button } from "@oai/ds/ui/button";
import { Menu } from "@oai/ds/ui/menu";
import { useMutation, useQuery } from "@tanstack/react-query";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { Navigate, useNavigate, useParams } from "react-router";

import { useCloud } from "./app-context";
import { ActionError } from "./action-error";
import {
  fixActionLabels,
  fixErrorMessages,
  STATUS_MESSAGES,
} from "./workbench/messages";
import { canonicalFindingKeys } from "./canonical-findings";
import { useCanonicalFindingSources } from "./use-canonical-finding-sources";
import { securityClient, startConversation } from "./client";
import { useNativeFixStarter } from "./native-fix-starter";
import { AppLink } from "./link";
import { WorkbenchButton, WorkbenchLink } from "./workbench/controls";
import { FindingSeverityBadge } from "./workbench/finding-badges";
import { WorkbenchState } from "./workbench/layout";
import {
  FixReview,
  FixReviewToolbar,
  useFindingRemediation,
} from "./workbench/suggested-fix";

import { fixDetailUrl } from "./published-finding";
export { fixDetailUrl };

const findingFixActions = defineMessages({
  unrequested: {
    id: "defenseFactory.canonical.generateFix",
    defaultMessage: "Generate fix",
    description: "Start generating a code change for this finding.",
  },
  preparing: {
    id: "defenseFactory.canonical.viewFixProgress",
    defaultMessage: "View progress",
    description: "Open the status of a fix that is queued or being generated.",
  },
  ready: {
    id: "codex.security.fix.view",
    defaultMessage: "View fix",
    description: "Open the saved fix.",
  },
  result: {
    id: "defenseFactory.canonical.viewFixResult",
    defaultMessage: "View result",
    description: "Open a previous fix attempt or its review decision.",
  },
  propose: {
    id: "codex.security.fix.prepare",
    defaultMessage: "Propose a fix",
    description: "Start preparing a fix for this canonical finding.",
  },
});

const fixChatPrompts = defineMessages({
  start: {
    id: "defenseFactory.findingChat.prepareFixPrompt",
    defaultMessage:
      "Prepare a fix for finding {findingId} and show me the proposed changes.",
    description:
      "Message sent to the composer to request the first fix for a finding.",
  },
  continue: {
    id: "defenseFactory.findingChat.continuePrompt",
    defaultMessage:
      "Show me the status and changes for the saved fix {patchId} on finding {findingId}.",
    description: "User message that continues an existing fix.",
  },
});

function FindingFixComposerActions({
  findingId,
  patchId,
}: {
  findingId: string;
  patchId?: string;
}) {
  const intl = useIntl();
  const navigate = useNavigate();
  const native = useNativeFixStarter(patchId ? undefined : findingId);
  const send = useMutation({
    mutationFn: () =>
      patchId
        ? startConversation(
            intl.formatMessage(fixChatPrompts.continue, { findingId, patchId }),
            "active",
          )
        : startConversation(
            intl.formatMessage(fixChatPrompts.start, { findingId }),
            "active",
          ),
  });
  const variant = patchId ? "outline" : "solid";
  return (
    <div className="df-fix-split">
      <ActionError
        error={send.error || native.status === "error"}
        message={
          <FormattedMessage
            id="defenseFactory.findingChat.sendError"
            defaultMessage="Couldn’t send the message to Codex. Try again."
            description="The finding action could not open the composer and send its request."
          />
        }
      >
        <Button
          className="df-finding-toolbar-action df-fix-primary"
          ref={native.ref}
          style={native.status ? { opacity: 0 } : undefined}
          color="primary"
          size="lg"
          variant={variant}
          pill
          loading={send.isPending}
          disabled={send.isPending}
          onFocus={native.onFocus}
          onClick={() => {
            if (!native.status) send.mutate();
          }}
        >
          <CodexNew />
          {patchId ? (
            <FormattedMessage
              id="defenseFactory.findingChat.continue"
              defaultMessage="Continue fix"
              description="Continue discussing the saved fix in the composer."
            />
          ) : (
            <FormattedMessage
              id="defenseFactory.findingChat.fixWithCodex"
              defaultMessage="Fix with Codex"
              description="Submit a request to prepare a fix for this finding while preserving the current composer draft."
            />
          )}
        </Button>
      </ActionError>
      <Menu>
        <Menu.Trigger>
          <Button
            className="df-finding-toolbar-action df-fix-more"
            color="primary"
            size="lg"
            variant={variant}
            pill
            uniform
            aria-label={intl.formatMessage({
              id: "defenseFactory.findingChat.more",
              defaultMessage: "More fix options",
              description: "Open the finding’s alternate fix action.",
            })}
          >
            <ChevronDown />
          </Button>
        </Menu.Trigger>
        <Menu.Content align="end">
          <Menu.Item onSelect={() => navigate(fixDetailUrl(findingId))}>
            {patchId ? (
              <FormattedMessage {...findingFixActions.ready} />
            ) : (
              <FormattedMessage
                id="defenseFactory.findingChat.background"
                defaultMessage="Fix in background"
                description="Start the existing fix preparation flow on the fix details page."
              />
            )}
          </Menu.Item>
        </Menu.Content>
      </Menu>
    </div>
  );
}

export function FindingFixLink({
  canonicalFindingId,
  remediation,
  design = false,
  color,
  withComposer = false,
}: {
  canonicalFindingId: string;
  remediation: ReturnType<typeof useFindingRemediation>;
  design?: boolean;
  color?: "primary" | "outlineSurface";
  withComposer?: boolean;
}) {
  const { state } = remediation;
  if (!state) return null;
  if (withComposer && state.stage === "unrequested")
    return (
      <FindingFixComposerActions key={canonicalFindingId} findingId={canonicalFindingId} />
    );
  if (withComposer && remediation.query.data?.latest_patch?.id)
    return (
      <FindingFixComposerActions
        findingId={canonicalFindingId}
        patchId={remediation.query.data?.latest_patch?.id}
      />
    );
  const label = design
    ? findingFixActions[state.stage]
    : state.stage === "unrequested"
      ? findingFixActions.propose
      : findingFixActions.ready;
  return (
    <WorkbenchLink
      className="df-finding-toolbar-action"
      color={color}
      to={fixDetailUrl(canonicalFindingId)}
      data-pill={design || undefined}
    >
      <FormattedMessage {...label} />
    </WorkbenchLink>
  );
}

export function FixDetailPage({
  startPreparation = true,
}: {
  startPreparation?: boolean;
}) {
  const cloud = useCloud();
  const { id } = useParams();
  if (!cloud.remediationEnabled || !id)
    return <Navigate replace to="/findings" />;
  return (
    <FixDetail
      key={`${cloud.accountId}:${cloud.identity?.userId}:${id}`}
      id={id}
      startPreparation={startPreparation}
    />
  );
}

export function useFixFinding(
  id: string,
  enabled: boolean,
  refetchInterval: number | false = false,
) {
  const cloud = useCloud();
  return useQuery({
    enabled,
    queryKey: canonicalFindingKeys.detail(
      cloud.accountId,
      cloud.identity?.userId,
      id,
    ),
    queryFn: () =>
      securityClient.request({
        operation: "canonical_findings_get",
        parameters: { path: { finding_id: id } },
      }),
    refetchOnMount: "always",
    refetchInterval,
  });
}

function FixDetail({
  id,
  startPreparation,
}: {
  id: string;
  startPreparation: boolean;
}) {
  const { canonicalFindingUrl } = useFindingDetailUrls();
  const cloud = useCloud();
  const intl = useIntl();
  const detail = useFixFinding(id, cloud.canonicalFindingsEnabled === true);
  const sources = useCanonicalFindingSources(id, true);
  const finding =
    cloud.canonicalFindingsEnabled && !detail.error ? detail.data : undefined;
  const loading =
    detail.isPending || (detail.isFetching && !detail.isFetchedAfterMount);
  const source =
    sources.isFetchedAfterMount && !sources.error
      ? sources.data?.pages.flatMap((page) => page.items)[0]
      : undefined;
  return (
    <section className="df-fix-detail">
      {cloud.canonicalFindingsEnabled && (loading || !finding) && (
        <FixReviewToolbar titleLoading={loading} />
      )}
      {!cloud.canonicalFindingsEnabled ? (
        <FixReview
          canonicalFindingId={id}
          startPreparation={startPreparation}
        />
      ) : loading ? (
        <WorkbenchState variant="panel" loading>
          <FormattedMessage
            id="codex.security.fix.loading"
            defaultMessage="Loading fix…"
            description="Loading the dedicated fix page."
          />
        </WorkbenchState>
      ) : !finding ? (
        <WorkbenchState
          variant="inline"
          tone="danger"
          action={
            <WorkbenchButton
              loading={detail.isFetching}
              onClick={() => detail.refetch()}
            >
              <FormattedMessage {...fixActionLabels.refreshStatus} />
            </WorkbenchButton>
          }
        >
          <FormattedMessage {...fixErrorMessages.general} />
        </WorkbenchState>
      ) : (
        <FixReview
          canonicalFindingId={id}
          finding={finding}
          startPreparation={startPreparation}
        >
          <section className="df-fix-affected">
            <div className="df-fix-section-heading">
              <h2>
                <FormattedMessage
                  id="codex.security.fix.affected"
                  defaultMessage="Affected findings"
                  description="Findings addressed by this fix."
                />
              </h2>
              <span>
                <FormattedMessage
                  id="codex.security.fix.one_finding"
                  defaultMessage="1 finding"
                  description="One canonical finding is associated with this saved fix."
                />
              </span>
            </div>
            <div className="df-fix-affected-card">
              <FindingSeverityBadge
                severity={finding.severity.level}
                density="compact"
              />
              <div>
                <AppLink to={canonicalFindingUrl(id)}>
                  {finding.title} <span aria-hidden="true">↗</span>
                </AppLink>
                <p className="df-fix-finding-meta">
                  {finding.status &&
                    intl.formatMessage(STATUS_MESSAGES[finding.status])}
                  {source?.summary?.observed_revision && (
                    <>
                      {finding.status && " · "}
                      <FormattedMessage
                        id="codex.security.fix.finding_commit"
                        defaultMessage="commit:{revision}"
                        description="Revision of the observed finding."
                        values={{ revision: source.summary.observed_revision }}
                      />
                    </>
                  )}
                </p>
              </div>
            </div>
          </section>
        </FixReview>
      )}
    </section>
  );
}
