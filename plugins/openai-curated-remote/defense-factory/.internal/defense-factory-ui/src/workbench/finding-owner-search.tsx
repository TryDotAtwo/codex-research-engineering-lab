import { MinusCircle } from "@oai/ds/icons/minus-circle";
import { User } from "@oai/ds/icons/user";
import { Avatar } from "@oai/ds/ui/avatar";
import { Button } from "@oai/ds/ui/button";
import { useQuery } from "@tanstack/react-query";
import { FormattedMessage, useIntl } from "react-intl";

import { useCloud } from "../app-context";
import { DefenseFactoryRequestError, securityClient } from "../client";
import { useDebouncedValue } from "../use-debounced-value";

export function FindingOwnerSearch({
  value,
  disabled,
  isSaving,
  hasOwner,
  onSelect,
}: {
  value: string;
  disabled: boolean;
  isSaving: boolean;
  hasOwner: boolean;
  onSelect: (email: string) => Promise<void>;
}) {
  const cloud = useCloud();
  const intl = useIntl();
  const query = value.trim();
  const debounced = useDebouncedValue(query, 250);
  const changing = query !== debounced;
  const users = useQuery({
    queryKey: [
      "finding-assignees",
      cloud.accountId,
      cloud.identity?.userId,
      cloud.identity?.workspaceId,
      debounced,
    ],
    queryFn: () =>
      securityClient.request({
        operation: "canonical_findings_assignees",
        parameters: { query: { query: debounced } },
      }),
    enabled: !changing && !disabled,
    retry: false,
    refetchOnMount: "always",
  });
  const denied =
    users.error instanceof DefenseFactoryRequestError &&
    (users.error.status === 403 ||
      users.error.category === "permission_denied");

  return (
    <div className="flex flex-col gap-2">
      {cloud.identity?.workspaceId === null && (
        <p className="text-sm text-secondary">
          <FormattedMessage
            id="codex.security.findings.owner.personal"
            defaultMessage="Personal findings can only be assigned to you."
            description="Explain the assignment restriction in a personal account."
          />
        </p>
      )}
      {disabled && !isSaving ? null : isSaving ? (
        <p className="text-sm text-secondary" role="status">
          <FormattedMessage
            id="codex.security.findings.owner.saving"
            defaultMessage="Saving owner…"
            description="A finding owner change is being saved."
          />
        </p>
      ) : changing || users.isFetching || users.isPending ? (
        <p className="text-sm text-secondary" role="status">
          <FormattedMessage
            id="codex.security.findings.owner.searching"
            defaultMessage="Searching workspace users…"
            description="Workspace finding owners are loading."
          />
        </p>
      ) : users.isError ? (
        <div className="flex flex-col gap-2" role="alert">
          <p className="text-sm text-secondary">
            {denied ? (
              <FormattedMessage
                id="codex.security.findings.owner.searchDenied"
                defaultMessage="You don't have permission to search workspace users."
                description="The workspace directory denied search access."
              />
            ) : (
              <FormattedMessage
                id="codex.security.findings.owner.searchError"
                defaultMessage="Workspace users couldn't be loaded. Try again, or enter an email and save."
                description="Workspace user search failed; manual assignment remains available."
              />
            )}
          </p>
          {!denied && (
            <Button
              type="button"
              color="secondary"
              size="sm"
              disabled={disabled}
              onClick={() => void users.refetch()}
            >
              <FormattedMessage
                id="codex.security.findings.owner.searchRetry"
                defaultMessage="Try again"
                description="Retry a failed request"
              />
            </Button>
          )}
        </div>
      ) : users.data?.items.length ? (
        <>
          <ul
            className="flex max-h-60 flex-col overflow-y-auto"
            aria-label={intl.formatMessage({
              id: "codex.security.findings.owner.searchResults",
              defaultMessage: "Matching users",
              description: "Workspace users matching the finding owner search.",
            })}
          >
            {users.data.items.map((user) => {
              const email = user.email;
              if (!email) return null;
              return (
                <li key={email}>
                  <Button
                    type="button"
                    color="primary"
                    variant="ghost"
                    block
                    pill={false}
                    size="lg"
                    className="h-auto py-2"
                    disabled={disabled}
                    onClick={() => void onSelect(email)}
                  >
                    <span className="flex w-full items-center gap-2 text-left">
                      <Avatar
                        size={24}
                        color="secondary"
                        variant="solid"
                        Icon={User}
                      />
                      <span className="min-w-0 flex-1 leading-4">
                        {user.name && (
                          <span className="block truncate">{user.name}</span>
                        )}
                        <span
                          className="block truncate text-secondary"
                          title={email}
                        >
                          {email}
                        </span>
                      </span>
                    </span>
                  </Button>
                </li>
              );
            })}
          </ul>
          {users.data.has_more && (
            <p className="text-sm text-secondary">
              {query ? (
                <FormattedMessage
                  id="codex.security.findings.owner.searchMore"
                  defaultMessage="More users match. Keep typing to narrow the search."
                  description="The finding owner search has more matches than can be displayed."
                />
              ) : (
                <FormattedMessage
                  id="codex.security.findings.owner.initialSuggestions"
                  defaultMessage="Search to see more workspace members."
                  description="The owner picker is showing its initial suggestions."
                />
              )}
            </p>
          )}
        </>
      ) : (
        <p className="text-sm text-secondary" role="status">
          <FormattedMessage
            id="codex.security.findings.owner.searchEmpty"
            defaultMessage="No workspace users found."
            description="No workspace users match the finding owner search."
          />
        </p>
      )}
      {hasOwner && (
        <div className="border-t border-subtle pt-2">
          <Button
            type="button"
            color="secondary"
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={() => void onSelect("")}
          >
            <MinusCircle />
            <FormattedMessage
              id="codex.security.findings.owner.remove"
              defaultMessage="Remove owner"
              description="Clear the current owner of the finding."
            />
          </Button>
        </div>
      )}
    </div>
  );
}
