import { useContext, useState } from "react";
import { FormattedMessage } from "react-intl";

import { CloudContext } from "./app-context";
import {
  repositoryKey,
  type IntakePublication,
  type PublicationDestinationOption,
  type PublicationPreview,
} from "./report-intake-publication";
import { WorkbenchButton } from "./workbench/controls";

export function ConnectedScannerConfirmation({
  workspace,
  count,
  unit = "finding",
  preview,
  canAssess,
  disabled,
  bulk,
  onConfirm,
  onCancel,
}: {
  workspace: string | null;
  count: number;
  unit?: "advisory" | "finding";
  preview?: PublicationPreview;
  canAssess: boolean;
  disabled: boolean;
  bulk?: boolean;
  onConfirm: (publication?: IntakePublication) => void;
  onCancel?: () => void;
}) {
  const cloud = useContext(CloudContext);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const groups = new Map<string, PublicationDestinationOption[]>();
  if (canAssess) {
    for (const destination of preview?.destinations ?? []) {
      const key = repositoryKey(destination);
      const group = groups.get(key);
      if (group) group.push(destination);
      else groups.set(key, [destination]);
    }
  }
  const selected = Array.from(groups, ([key, options]) =>
    options.length === 1
      ? options[0]
      : options.find((option) => option.environment_id === choices[key]),
  ).filter((option) => option !== undefined);
  const shared = groups.size > 0;
  const identity = cloud?.identity;
  const verified = Boolean(
    identity?.accountId &&
    identity.userId &&
    identity.workspaceId === workspace,
  );
  const workspaceName = verified ? cloud?.workspaceName?.trim() : undefined;
  const blocked =
    disabled ||
    !Number.isSafeInteger(count) ||
    count < 1 ||
    !verified ||
    (shared &&
      (!workspace || selected.length !== groups.size || groups.size > 100));
  return (
    <div className="flex min-w-0 flex-col gap-3 text-sm">
      {!verified || (shared && !workspace) ? (
        <p role="alert">
          <FormattedMessage
            id="defenseFactory.scanner.connectedUnknownAudience"
            defaultMessage="Reopen the import to verify your current workspace."
          />
        </p>
      ) : shared ? (
        <>
          <p>
            {workspaceName ? (
              <FormattedMessage
                id="defenseFactory.scanner.connectedAudience"
                defaultMessage="After assessment and deduplication, only Reportable findings and their source evidence appear in shared Findings for {workspace}."
                values={{ workspace: <strong>{workspaceName}</strong> }}
              />
            ) : (
              <FormattedMessage
                id="defenseFactory.scanner.connectedCurrentAudience"
                defaultMessage="After assessment and deduplication, only Reportable findings and their source evidence appear in shared Findings in this workspace."
              />
            )}
          </p>
          <ul className="space-y-2">
            {Array.from(groups, ([key, options]) => (
              <li key={key}>
                {options.length === 1 ? (
                  <p className="break-words">
                    <FormattedMessage
                      id="defenseFactory.scanner.connectedDestination"
                      defaultMessage="{repository} · Destination: {destination}"
                      values={{
                        repository: options[0].repository_name,
                        destination: (
                          <strong>{options[0].environment_name}</strong>
                        ),
                      }}
                    />
                  </p>
                ) : (
                  <label className="df-scanner-field">
                    <FormattedMessage
                      id="defenseFactory.scanner.connectedChooseDestination"
                      defaultMessage="Destination for {repository}"
                      values={{ repository: options[0].repository_name }}
                    />
                    <select
                      value={choices[key] ?? ""}
                      disabled={disabled}
                      onChange={(event) =>
                        setChoices({ ...choices, [key]: event.target.value })
                      }
                    >
                      <option value="" disabled>
                        <FormattedMessage
                          id="defenseFactory.import.chooseEnvironment"
                          defaultMessage="Choose a destination"
                        />
                      </option>
                      {options.map((option) => (
                        <option
                          key={option.environment_id}
                          value={option.environment_id}
                        >
                          {option.environment_name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </li>
            ))}
          </ul>
          <p className="text-secondary">
            <FormattedMessage
              id="defenseFactory.scanner.connectedPrivateSummary"
              defaultMessage="Every outcome stays in your private import summary. Findings without a shared destination stay private."
            />
          </p>
          {groups.size > 100 && (
            <p role="alert">
              <FormattedMessage
                id="defenseFactory.scanner.connectedTooManyDestinations"
                defaultMessage="This selection exceeds the publication limit of 100 destinations. Choose fewer repositories before confirming."
              />
            </p>
          )}
        </>
      ) : (
        <p>
          {canAssess ? (
            <FormattedMessage
              id="defenseFactory.scanner.connectedAssessPrivate"
              defaultMessage="Codex will assess eligible findings privately. All outcomes stay in your private import summary."
            />
          ) : (
            <FormattedMessage
              id="defenseFactory.scanner.connectedSavePrivate"
              defaultMessage="These findings will be saved in your private import summary without assessment or publication."
            />
          )}
        </p>
      )}
      {bulk && (
        <p className="text-secondary">
          <FormattedMessage
            id="defenseFactory.scanner.connectedBackground"
            defaultMessage="Large imports can take longer. Once the import starts, you can close Settings and check My recent imports."
          />
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <WorkbenchButton
          disabled={blocked}
          onClick={() => {
            if (blocked) return;
            if (shared && workspace && preview) {
              onConfirm({
                audience_workspace_id: workspace,
                evidence: "assessed_finding_and_source_v1",
                preview_version: preview.preview_version,
                destinations: selected.map(
                  ({ repo_id, repo_connector_id, environment_id }) => ({
                    repo_id,
                    repo_connector_id,
                    environment_id,
                  }),
                ),
              });
            } else onConfirm();
          }}
        >
          {unit === "advisory" ? (
            <FormattedMessage
              id="defenseFactory.ghsa.confirmCount"
              defaultMessage="{count, plural, one {Import # advisory} other {Import # advisories}}"
              values={{ count }}
            />
          ) : (
            <FormattedMessage
              id="defenseFactory.scanner.confirmConnectedCount"
              defaultMessage="{count, plural, one {Import # finding} other {Import # findings}}"
              values={{ count }}
            />
          )}
        </WorkbenchButton>
        {onCancel && (
          <WorkbenchButton color="ghostSecondary" onClick={onCancel}>
            <FormattedMessage
              id="defenseFactory.scanner.cancelConnectedImport"
              defaultMessage="Cancel"
            />
          </WorkbenchButton>
        )}
      </div>
    </div>
  );
}
