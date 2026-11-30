import { ArrowUpRight } from "@oai/ds/icons/arrow-up-right";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormattedMessage } from "react-intl";

import { useCloud } from "./app-context";
import { getWorkspaceCreditAction, manageWorkspaceCredits } from "./client";
import { RequestRetry } from "./ui";
import { WorkbenchButton as Button } from "./workbench/controls";

export function useWorkspaceCreditAction(enabled = true) {
  const cloud = useCloud();
  return useQuery({
    queryKey: [
      "workspace-credit-action",
      cloud.accountId,
      cloud.identity?.userId,
    ],
    queryFn: getWorkspaceCreditAction,
    staleTime: 30_000,
    enabled,
    // The host owns the acknowledgement's expiry; recheck while it disables requests.
    refetchInterval: (query) =>
      query.state.data === "requested" ? 30_000 : false,
  });
}

export function WorkspaceCredits({ primary = false }: { primary?: boolean }) {
  const cloud = useCloud();
  const cache = useQueryClient();
  const queryKey = [
    "workspace-credit-action",
    cloud.accountId,
    cloud.identity?.userId,
  ];
  const {
    data: action,
    error: lookupError,
    refetch,
  } = useWorkspaceCreditAction();
  const {
    mutate,
    isPending,
    error,
    data: result,
  } = useMutation({
    mutationFn: manageWorkspaceCredits,
    onSuccess: (result) => {
      if (result === "requested") cache.setQueryData(queryKey, "requested");
      else if (result === "opened") void cache.invalidateQueries({ queryKey });
    },
  });
  const hideAction = action == null && !lookupError;
  if (hideAction) return null;

  const buttonColor = primary ? "primary" : "outlineSurface";
  const buttonSize = primary ? "toolbar" : "compact";
  const buttonClassName = primary ? "rounded-full! px-4!" : "rounded-full!";
  const creditsRequested = action === "requested" || result === "cooldown";
  const buttonLabel =
    creditsRequested ? (
      <FormattedMessage
        id="defenseFactory.credits.requested"
        defaultMessage="Credits requested"
        description="Credits were already requested; another request is currently unavailable."
      />
    ) : action === "add" ? (
      <FormattedMessage
        id="defenseFactory.credits.add"
        defaultMessage="Add credits"
        description="Open the workspace credit purchase flow."
      />
    ) : (
      <FormattedMessage
        id="defenseFactory.credits.request"
        defaultMessage="Request credits"
        description="Ask the workspace owner to add credits."
      />
    );
  const showExternalLinkIcon = action === "add" && !primary;

  return (
    <div
      className={
        primary
          ? "contents"
          : "flex min-w-0 flex-col items-start gap-2 text-left"
      }
    >
      {lookupError ? (
        <>
          <p
            role="alert"
            className="order-last max-w-full basis-full text-left text-sm [overflow-wrap:anywhere] whitespace-normal text-secondary"
          >
            <FormattedMessage
              id="defenseFactory.credits.lookupFailed"
              defaultMessage="Couldn’t load credit options. Please try again."
              description="Credit permissions could not be loaded from the host."
            />
          </p>
          <RequestRetry retry={() => refetch()} />
        </>
      ) : (
        <Button
          color={buttonColor}
          size={buttonSize}
          className={buttonClassName}
          disabled={isPending || creditsRequested}
          onClick={() => mutate()}
        >
          {buttonLabel}
          {showExternalLinkIcon && <ArrowUpRight aria-hidden="true" />}
        </Button>
      )}
      {result === "cooldown" && action !== "requested" && !isPending && (
        <p
          role="status"
          className="order-last max-w-full basis-full text-left text-sm [overflow-wrap:anywhere] whitespace-normal text-secondary"
        >
          <FormattedMessage
            id="defenseFactory.credits.cooldown"
            defaultMessage="Credits have already been requested."
            description="A recent credit request may have been sent by this member or another member; the server does not identify the requester."
          />
        </p>
      )}
      {error && action !== "requested" && (
        <p
          role="alert"
          className="order-last max-w-full basis-full text-left text-sm [overflow-wrap:anywhere] whitespace-normal text-secondary"
        >
          <FormattedMessage
            id="defenseFactory.credits.failed"
            defaultMessage="Couldn’t complete this action. Please try again."
            description="A credit purchase or request failed; the button remains available to retry."
          />
        </p>
      )}
    </div>
  );
}
