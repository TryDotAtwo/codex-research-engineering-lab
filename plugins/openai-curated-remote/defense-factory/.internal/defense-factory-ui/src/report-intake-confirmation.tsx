import { useState, type ReactNode } from "react";
import { FormattedMessage } from "react-intl";
import {
  destinationKey,
  repositoryKey,
  type PublicationDestinationOption,
  type PublicationPreview,
  type IntakePublication,
  type IntakeDestination,
} from "./report-intake-publication";
import { PUBLIC_GITHUB_CONNECTOR_ID } from "./repository-connector";
import { WorkbenchButton } from "./workbench/controls";

export function ReportIntakeConfirmation({
  workspace,
  scopeKey,
  preview,
  disabled,
  privateDisabled,
  privateLabel,
  secondaryAction,
  onPrivate,
  onScoped,
}: {
  workspace: string | null;
  scopeKey: string;
  preview?: PublicationPreview;
  disabled: boolean;
  privateDisabled?: boolean;
  privateLabel: ReactNode;
  secondaryAction?: ReactNode;
  onPrivate: () => void;
  onScoped?: (permission: IntakePublication) => void;
}) {
  const [choice, setChoice] = useState<{
    key: string;
    version: string;
    workspace: string;
    destinations: IntakeDestination[];
    privateGroups: string[];
  } | null>(null);
  const groups = new Map<string, PublicationDestinationOption[]>();
  for (const option of preview?.destinations ?? []) {
    const key = repositoryKey(option);
    const group = groups.get(key);
    if (group) group.push(option);
    else groups.set(key, [option]);
  }
  const soleDestinations = Array.from(groups.values()).flatMap((options) =>
    options.length === 1 ? options : [],
  );
  const stale =
    !!choice &&
    (!preview ||
      choice.key !== scopeKey ||
      choice.version !== preview.preview_version ||
      workspace !== choice.workspace ||
      choice.destinations.some(
        (d) =>
          !preview.destinations.some(
            (item) => destinationKey(item) === destinationKey(d),
          ),
      ));
  const unanswered =
    !!choice &&
    Array.from(groups).some(
      ([key, options]) =>
        options.length > 1 &&
        !choice.privateGroups.includes(key) &&
        !choice.destinations.some((d) => repositoryKey(d) === key),
    );
  const blocked =
    disabled ||
    (choice
      ? !onScoped ||
        stale ||
        unanswered ||
        (!choice.destinations.length && privateDisabled)
      : privateDisabled);
  return (
    <>
      {((workspace && groups.size > 0 && onScoped) || choice) && (
        <label className="inline-flex items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            className="size-4 appearance-auto accent-current"
            checked={!!choice}
            onChange={(event) =>
              setChoice(
                event.currentTarget.checked && preview && workspace
                  ? {
                      key: scopeKey,
                      version: preview.preview_version,
                      workspace,
                      privateGroups: [],
                      destinations:
                        soleDestinations.length <= 100 ? soleDestinations : [],
                    }
                  : null,
              )
            }
          />{" "}
          <FormattedMessage
            id="defenseFactory.import.choosePublication"
            defaultMessage="Also publish Reportable findings"
          />
        </label>
      )}
      {choice && (
        <fieldset className="min-w-0 space-y-2 rounded-lg border border-token-border-light p-3">
          <legend className="max-w-prose px-1 text-sm text-token-text-secondary">
            <FormattedMessage
              id="defenseFactory.import.publicationTerms"
              defaultMessage="Share Reportable assessments and their source evidence with workspace {workspace} in the selected destinations. You can stop future sharing in Activity. Permission expires with this import."
              values={{ workspace: choice.workspace }}
            />
          </legend>
          {Array.from(groups, ([key, options]) => {
            const selected = choice.destinations.find(
              (item) => repositoryKey(item) === key,
            );
            return (
              <label
                key={key}
                className="flex flex-wrap items-center justify-between gap-2 text-sm"
              >
                <span title={options[0].repo_connector_id}>
                  {options[0].repository_name} ·{" "}
                  {options[0].repo_connector_id === PUBLIC_GITHUB_CONNECTOR_ID
                    ? "GitHub"
                    : options[0].repo_connector_id}
                </span>
                <select
                  className="min-w-40 cursor-pointer rounded-lg border border-token-border-light bg-token-bg-primary px-3 py-1.5"
                  value={
                    selected?.environment_id ??
                    (choice.privateGroups.includes(key) ? "keep-private" : "")
                  }
                  disabled={stale}
                  onChange={(event) => {
                    const option = options.find(
                      (item) => item.environment_id === event.target.value,
                    );
                    const rest = choice.destinations.filter(
                      (item) => repositoryKey(item) !== key,
                    );
                    setChoice({
                      ...choice,
                      destinations: option ? [...rest, option] : rest,
                      privateGroups: option
                        ? choice.privateGroups.filter((k) => k !== key)
                        : [
                            ...choice.privateGroups.filter((k) => k !== key),
                            key,
                          ],
                    });
                  }}
                >
                  {options.length > 1 && (
                    <option value="" disabled>
                      <FormattedMessage
                        id="defenseFactory.import.chooseEnvironment"
                        defaultMessage="Choose a destination"
                      />
                    </option>
                  )}
                  <option value="keep-private">
                    <FormattedMessage
                      id="defenseFactory.import.keepRepositoryPrivate"
                      defaultMessage="Keep private"
                    />
                  </option>
                  {options.map((option) => (
                    <option
                      key={option.environment_id}
                      value={option.environment_id}
                      disabled={!selected && choice.destinations.length >= 100}
                    >
                      {option.environment_name}
                    </option>
                  ))}
                </select>
              </label>
            );
          })}
          {stale && (
            <p role="alert">
              <FormattedMessage
                id="defenseFactory.import.publicationUnavailable"
                defaultMessage="This publication preview is no longer available. Clear the publication choice to review the current options."
              />
            </p>
          )}
        </fieldset>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <WorkbenchButton
          className="self-start"
          disabled={!!blocked}
          onClick={() => {
            if (blocked) return;
            if (choice && choice.destinations.length) {
              onScoped?.({
                preview_version: choice.version,
                audience_workspace_id: choice.workspace,
                evidence: "assessed_finding_and_source_v1",
                destinations: choice.destinations.map(
                  ({ repo_id, repo_connector_id, environment_id }) => ({
                    repo_id,
                    repo_connector_id,
                    environment_id,
                  }),
                ),
              });
            } else onPrivate();
          }}
        >
          {choice && choice.destinations.length ? (
            <FormattedMessage
              id="defenseFactory.import.confirmPublication"
              defaultMessage="Import and publish reportable findings"
            />
          ) : (
            privateLabel
          )}
        </WorkbenchButton>
        {secondaryAction}
      </div>
    </>
  );
}
