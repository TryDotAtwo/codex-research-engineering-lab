import { useState } from "react";
import { FormattedMessage } from "react-intl";

import {
  ScannerOccurrenceRow,
  scannerOccurrenceLabels,
} from "./scanner-occurrence-row";
import { AssessmentRevisionPicker } from "./assessment-revision-picker";
import { ImportRepositoryPicker } from "./import-repository-picker";
import {
  maxTargetsPerGroup,
  type DefenseFactoryImportJobRequest,
} from "./native-imports";
import { WorkbenchButton } from "./workbench/controls";

type Target = NonNullable<
  DefenseFactoryImportJobRequest["target_selection"]
>["members"][number]["target"];

type ScannerTargetChoice = { target: Target; repositoryName: string };
export type SelectedScannerFinding = {
  name: string;
  choice?: ScannerTargetChoice;
};

export function ScannerAssessmentTargets({
  scopeKey,
  exactCommit,
  assignmentLimit = maxTargetsPerGroup,
  findings,
  editing,
  setEditing,
  onChange,
}: {
  scopeKey: string;
  exactCommit?: boolean;
  assignmentLimit?: number;
  findings: ReadonlyMap<string, SelectedScannerFinding>;
  editing: string | undefined;
  setEditing: (id: string | undefined) => void;
  onChange: (occurrence: string, choice?: ScannerTargetChoice) => void;
}) {
  const assigned = Array.from(findings.values()).filter(
    (row) => row.choice,
  ).length;
  const atLimit = assigned >= assignmentLimit;
  const rows = scannerOccurrenceLabels(
    Array.from(findings, ([id, { name }]) => ({ id, name })),
    !!exactCommit,
  );
  return (
    <ul className="mt-3 flex min-w-0 flex-col gap-2">
      {atLimit && assigned < findings.size && (
        <li className="text-secondary">
          <FormattedMessage
            id="defenseFactory.scanner.assignmentLimit"
            defaultMessage="You can assign a repository and commit to at most {limit} findings per import. Remove an assignment to choose another finding."
            values={{ limit: assignmentLimit }}
          />
        </li>
      )}
      {rows.map((row) => {
        const { id, name } = row;
        const choice = findings.get(id)?.choice;
        return (
          <li key={id} className="flex min-w-0 flex-col items-start gap-1">
            {row.summary ? (
              <ScannerOccurrenceRow row={row} />
            ) : (
              <span className="max-w-full break-words">{name}</span>
            )}
            <span className="max-w-full break-all text-secondary">
              {choice ? (
                <>
                  {choice.repositoryName} ·{" "}
                  <code title={choice.target.commit_sha}>
                    {choice.target.commit_sha.slice(0, 12)}
                  </code>
                </>
              ) : (
                <FormattedMessage
                  id="defenseFactory.scanner.needsTarget"
                  defaultMessage="Needs a repository before assessment."
                />
              )}
            </span>
            {editing === id ? (
              <>
                <ImportRepositoryPicker scopeKey={scopeKey}>
                  {(repo) => {
                    const choose = (commit_sha: string) => {
                      onChange(id, {
                        repositoryName: repo.name,
                        target: {
                          repo_id: repo.id,
                          repo_connector_id: repo.connector,
                          commit_sha,
                        },
                      });
                      setEditing(undefined);
                    };
                    return exactCommit ? (
                      <ProjectCommit
                        key={JSON.stringify([repo.id, repo.connector])}
                        onResolve={choose}
                      />
                    ) : (
                      <AssessmentRevisionPicker
                        key={JSON.stringify([repo.id, repo.connector])}
                        repository={{
                          repo_id: repo.id,
                          connector_id: repo.connector,
                          defaultBranch: repo.defaultBranch,
                          reportedRevision: null,
                          scopeKey: JSON.stringify([
                            scopeKey,
                            id,
                            repo.id,
                            repo.connector,
                          ]),
                        }}
                        label={
                          <FormattedMessage
                            id="defenseFactory.scanner.useRevision"
                            defaultMessage="Use this revision"
                          />
                        }
                        onResolve={choose}
                      />
                    );
                  }}
                </ImportRepositoryPicker>
                <WorkbenchButton
                  color="ghost"
                  onClick={() => setEditing(undefined)}
                >
                  <FormattedMessage
                    id="defenseFactory.scanner.cancelRepository"
                    defaultMessage="Cancel"
                  />
                </WorkbenchButton>
              </>
            ) : (
              <div className="flex flex-wrap gap-2">
                <WorkbenchButton
                  color="ghostSecondary"
                  disabled={!choice && atLimit}
                  onClick={() => setEditing(id)}
                >
                  {choice ? (
                    <FormattedMessage
                      id="defenseFactory.scanner.changeRepository"
                      defaultMessage="Change repository or revision"
                    />
                  ) : (
                    <FormattedMessage
                      id="defenseFactory.scanner.chooseRepository"
                      defaultMessage="Choose repository"
                    />
                  )}
                </WorkbenchButton>
                {choice && (
                  <WorkbenchButton color="ghost" onClick={() => onChange(id)}>
                    <FormattedMessage
                      id="defenseFactory.scanner.removeTarget"
                      defaultMessage="Remove target"
                    />
                  </WorkbenchButton>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function ProjectCommit({
  onResolve,
}: {
  onResolve: (sha: string) => void;
}) {
  const [commit, setCommit] = useState("");
  return (
    <div className="space-y-2">
      <label className="block">
        <FormattedMessage
          id="defenseFactory.import.commitToAssess"
          defaultMessage="Commit to assess"
        />
        <input
          spellCheck={false}
          value={commit}
          onChange={(e) => setCommit(e.target.value.trim())}
          className="block w-full rounded-md border border-token-border-light px-2 py-1 font-mono text-sm"
        />
      </label>
      <WorkbenchButton
        disabled={!/^[a-f0-9]{40}$/i.test(commit)}
        onClick={() => onResolve(commit.toLowerCase())}
      >
        <FormattedMessage
          id="defenseFactory.import.useProjectCommit"
          defaultMessage="Use this commit"
        />
      </WorkbenchButton>
    </div>
  );
}
