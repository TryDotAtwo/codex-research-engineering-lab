import { RadioGroup } from "@oai/ds/ui/radio-group";
import { FormattedMessage, useIntl } from "react-intl";

import { RepositoryPathPicker } from "./repository-path-picker";
import type { RepositoryPathSource } from "./use-repository-path-source";
import {
  ScanSetupChoice,
  ScanSetupFieldRow,
} from "./workbench/scan-setup-layout";

export type RepositoryScanScope = "repository" | "paths";

export function RepositoryScanScopeFields({
  source,
  dialog,
  value,
  onChange,
  path,
  onPathChange,
  disabled,
  serverInvalid,
}: {
  dialog: boolean;
  source: RepositoryPathSource;
  value: RepositoryScanScope;
  onChange: (value: RepositoryScanScope) => void;
  path: string;
  onPathChange: (value: string) => void;
  disabled: boolean;
  serverInvalid: boolean;
}) {
  const intl = useIntl();
  const label = dialog
    ? intl.formatMessage({
        id: "defenseFactory.scan.scope.dialogLabel",
        defaultMessage: "Scope",
        description:
          "Label for choosing the repository paths covered by the scan.",
      })
    : intl.formatMessage({
        id: "defenseFactory.scan.scope.label",
        defaultMessage: "Scan scope",
        description: "Selection of full-repository or path scan scope.",
      });
  const pathField = (
    <RepositoryPathPicker
      source={source}
      value={path}
      onChange={onPathChange}
      disabled={disabled}
      serverInvalid={serverInvalid}
    />
  );
  return (
    <>
      <ScanSetupFieldRow
        align="start"
        label={label}
        value={
          <div className="df-scan-scope df-scan-path-scope puik-root">
            <RadioGroup<RepositoryScanScope>
              value={value}
              onChange={onChange}
              disabled={disabled}
              direction="col"
              aria-label={label}
            >
              <ScanSetupChoice
                value="repository"
                label={
                  <FormattedMessage
                    id="defenseFactory.scan.scope.repository"
                    defaultMessage="Full repository"
                    description="Scan the entire selected repository."
                  />
                }
                description={
                  !dialog && (
                    <FormattedMessage
                      id="defenseFactory.scan.scope.repositoryHelp"
                      defaultMessage="One scan of the entire repository."
                      description="Explanation of full repository scope."
                    />
                  )
                }
              />
              <ScanSetupChoice
                value="paths"
                label={
                  dialog ? (
                    <FormattedMessage
                      id="defenseFactory.scan.scope.dialogPaths"
                      defaultMessage="Specific folder or files"
                      description="Scan only the paths entered below the selected option."
                    />
                  ) : (
                    <FormattedMessage
                      id="defenseFactory.scan.scope.paths"
                      defaultMessage="Folders or files"
                      description="Scan selected paths in one repository scan."
                    />
                  )
                }
                description={
                  !dialog && (
                    <FormattedMessage
                      id="defenseFactory.scan.scope.pathsHelp"
                      defaultMessage="One scan of the paths you choose."
                      description="Multiple paths are assessed together in one scan."
                    />
                  )
                }
              />
            </RadioGroup>
          </div>
        }
      />
      {value === "paths" &&
        (dialog ? (
          <div className="df-scan-path-entry">{pathField}</div>
        ) : (
          <ScanSetupFieldRow
            align="start"
            label={
              <label htmlFor="scan-repository-path">
                <FormattedMessage
                  id="defenseFactory.scan.path.selectionLabel"
                  defaultMessage="Folders or files"
                  description="Paths within the repository selected for a scoped scan."
                />
              </label>
            }
            value={pathField}
          />
        ))}
    </>
  );
}
