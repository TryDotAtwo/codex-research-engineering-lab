import { Fragment, useEffect, type ReactNode } from "react";
import { FormattedMessage } from "react-intl";

import { useCloud } from "./app-context";
import { discardOtherAssessmentScopes } from "./pending-assessment-request";
import { WorkbenchLink } from "./workbench/controls";
import { WorkbenchState } from "./workbench/layout";

export function canOpenReportImports(
  cloud: ReturnType<typeof useCloud>,
): boolean {
  return (
    cloud.privateImportedFindingsEnabled === true &&
    !!cloud.identity?.userId &&
    !!cloud.identity.workspaceId &&
    cloud.identity.accountId === cloud.accountId
  );
}

export type PrivateImportIdentity = {
  accountId: string;
  userId: string;
  workspaceId: string | null;
};

export function PrivateImportScope({
  children,
}: {
  children: (scope: PrivateImportIdentity) => ReactNode;
}) {
  const cloud = useCloud();
  const identity = cloud.identity;
  useEffect(() => {
    discardOtherAssessmentScopes(
      cloud.privateImportedFindingsEnabled === true &&
        identity?.userId &&
        identity.accountId === cloud.accountId
        ? {
            accountId: cloud.accountId,
            userId: identity.userId,
            workspaceId: identity.workspaceId,
          }
        : undefined,
    );
  }, [
    cloud.accountId,
    cloud.privateImportedFindingsEnabled,
    identity?.accountId,
    identity?.userId,
    identity?.workspaceId,
  ]);
  if (
    cloud.privateImportedFindingsEnabled !== true ||
    !identity?.userId ||
    identity.accountId !== cloud.accountId
  ) {
    return (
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
    );
  }
  const scope = {
    accountId: cloud.accountId,
    userId: identity.userId,
    workspaceId: identity.workspaceId,
  };
  // Discard private selections and pending views when the signed-in subject changes.
  return <Fragment key={JSON.stringify(scope)}>{children(scope)}</Fragment>;
}
