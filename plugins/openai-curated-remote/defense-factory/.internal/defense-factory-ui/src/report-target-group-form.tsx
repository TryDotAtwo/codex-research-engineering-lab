import { Checkbox } from "@oai/ds/ui/checkbox";
import type { DefenseFactoryImportTargetGroups } from "./native-imports";
import { useRef, useState } from "react";
import { FormattedMessage } from "react-intl";

import {
  getGithubConnectorIdFromRepositoryId,
  PUBLIC_GITHUB_CONNECTOR_ID,
} from "./repository-connector";
import { useDebouncedValue } from "./use-debounced-value";
import { useRepositoryCatalog } from "./use-repository-catalog";
import {
  WorkbenchButton,
  WorkbenchInput,
  WorkbenchLink,
} from "./workbench/controls";

type Member = Parameters<
  DefenseFactoryImportTargetGroups["confirmTargetGroup"]
>[2]["members"][number];
type Target = NonNullable<Member["target"]>;

/** The owner remounts this editor when the displayed group version changes. */
export function ReportTargetGroupForm({
  members,
  recordIndex,
  locked,
  onConfirm,
  next,
}: {
  members: Member[];
  recordIndex?: number;
  locked: boolean;
  onConfirm: (members: Member[]) => void;
  next?: () => void;
}) {
  const [selected, setSelected] = useState<number[]>(
    recordIndex === undefined ? [] : [recordIndex],
  );
  const [assignments, setAssignments] = useState(
    new Map<number, { target: Target; name: string }>(),
  );
  const [reviewing, setReviewing] = useState(false);
  const heading = useRef<HTMLLegendElement>(null);
  function showReview(value: boolean) {
    setReviewing(value);
    heading.current?.focus();
  }
  const [search, setSearch] = useState("");
  const term = useDebouncedValue(search.trim(), 250);
  const catalog = useRepositoryCatalog(term, selected.length > 0, "always");
  const [repoId, setRepoId] = useState("");
  const [sha, setSha] = useState("");
  const repositories =
    catalog.isFetchedAfterMount &&
    !catalog.isFetching &&
    !catalog.error &&
    term === search.trim()
      ? catalog.repositories
      : [];
  const repository = repositories.find((item) => item.id === repoId);
  const assign = () => {
    if (!repository || !/^[0-9a-f]{40}$/.test(sha)) return;
    const target: Target = {
      repo_id: repository.id,
      repo_connector_id:
        getGithubConnectorIdFromRepositoryId(repository.id) ??
        PUBLIC_GITHUB_CONNECTOR_ID,
      commit_sha: sha,
    };
    const next = new Map(assignments);
    for (const i of selected)
      next.set(i, { target, name: repository.repository_full_name });
    setAssignments(next);
    showReview(true);
    setSelected([]);
    setRepoId("");
    setSearch("");
    setSha("");
  };
  return (
    <fieldset disabled={locked} className="flex min-w-0 flex-col gap-3">
      <legend ref={heading} tabIndex={-1} className="font-semibold">
        {reviewing ? (
          <FormattedMessage
            id="defenseFactory.importGroup.ready"
            defaultMessage="Ready to confirm"
          />
        ) : (
          <FormattedMessage
            id="defenseFactory.importGroup.title"
            defaultMessage="Confirm assessment targets"
            description="Choose the exact code for private assessment."
          />
        )}
      </legend>
      {!reviewing && members.length > 0 && (
        <p className="text-sm text-secondary">
          <FormattedMessage
            id="defenseFactory.importGroup.selectRows"
            defaultMessage="Select rows that use the same repository and commit."
          />
        </p>
      )}
      {members.length === 0 && (
        <p>
          <FormattedMessage
            id="defenseFactory.importGroup.empty"
            defaultMessage="This group has no eligible findings."
          />
        </p>
      )}
      <ul className="flex flex-col gap-2">
        {members.map((member) => {
          const idx = member.record_index;
          const assignment = assignments.get(idx);
          if (reviewing && !assignment) return null;
          const target = assignment?.target ?? member.target;
          const rowLabel = (
            <FormattedMessage
              id="defenseFactory.importGroup.row"
              defaultMessage="Row {number}"
              description="One-based row number in the original report."
              values={{ number: idx + 1 }}
            />
          );
          return (
            <li
              key={idx}
              className="flex flex-wrap items-baseline gap-2 text-sm"
            >
              {!reviewing && (
                <label className="flex items-center gap-2">
                  <Checkbox
                    checked={selected.includes(idx)}
                    onCheckedChange={(value) =>
                      setSelected(
                        value === true
                          ? [...selected, idx]
                          : selected.filter((i) => i !== idx),
                      )
                    }
                  />
                  {rowLabel}
                </label>
              )}
              <WorkbenchLink
                to={`/imports/${encodeURIComponent(member.imported_finding_id)}`}
                color="ghostSecondary"
              >
                {reviewing ? (
                  rowLabel
                ) : (
                  <FormattedMessage
                    id="defenseFactory.importGroup.open"
                    defaultMessage="View finding"
                    description="Read this private scanner finding."
                  />
                )}
              </WorkbenchLink>
              {target ? (
                <div className="min-w-0">
                  <span className="break-words">
                    {assignment?.name ?? target.repo_id}
                  </span>
                  <details className="text-xs text-secondary">
                    <summary className="cursor-pointer">
                      <code>{target.commit_sha.slice(0, 12)}</code>
                    </summary>
                    <code className="break-all">{target.commit_sha}</code>
                  </details>
                </div>
              ) : (
                <FormattedMessage
                  id="defenseFactory.importGroup.noTarget"
                  defaultMessage="Needs a target"
                  description="This finding has no confirmed repository and commit."
                />
              )}
            </li>
          );
        })}
      </ul>
      {selected.length > 0 && (
        <div className="flex min-w-0 flex-col gap-2">
          <label>
            <FormattedMessage
              id="defenseFactory.importGroup.search"
              defaultMessage="Search repositories"
              description="Filter repositories available to the signed-in user."
            />
            <WorkbenchInput
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setRepoId("");
              }}
            />
          </label>
          <label>
            <FormattedMessage
              id="defenseFactory.importGroup.repository"
              defaultMessage="Repository"
              description="Repository to assign to the selected findings."
            />
            <select
              className="block max-w-full"
              value={repository?.id ?? ""}
              onChange={(e) => setRepoId(e.target.value)}
            >
              <option value="">—</option>
              {repositories.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.repository_full_name}
                </option>
              ))}
            </select>
          </label>
          {catalog.error && (
            <p role="alert">
              <FormattedMessage
                id="defenseFactory.importGroup.catalogError"
                defaultMessage="Couldn’t load accessible repositories."
                description="The repository lookup failed."
              />
            </p>
          )}
          <label>
            <FormattedMessage
              id="defenseFactory.importGroup.commit"
              defaultMessage="Full commit SHA"
              description="Exact 40-character commit for the selected findings."
            />
            <WorkbenchInput
              value={sha}
              onChange={(e) => setSha(e.target.value.trim().toLowerCase())}
            />
          </label>
          <WorkbenchButton
            color="outlineSurface"
            disabled={!repository || !/^[0-9a-f]{40}$/.test(sha)}
            onClick={assign}
          >
            <FormattedMessage
              id="defenseFactory.importGroup.apply"
              defaultMessage="Apply to selected rows"
              description="Stage the repository and commit for review before confirmation."
            />
          </WorkbenchButton>
        </div>
      )}
      {reviewing && (
        <div className="flex flex-wrap gap-2">
          <WorkbenchButton
            onClick={() =>
              onConfirm(
                members.map((member) => ({
                  ...member,
                  target: assignments.get(member.record_index)?.target ?? null,
                })),
              )
            }
          >
            <FormattedMessage
              id="defenseFactory.importGroup.confirm"
              defaultMessage="Confirm {count, plural, one {# target} other {# targets}}"
              description="Save the displayed group of target changes for this report."
              values={{ count: assignments.size }}
            />
          </WorkbenchButton>
          <WorkbenchButton color="ghost" onClick={() => showReview(false)}>
            <FormattedMessage
              id="defenseFactory.importGroup.edit"
              defaultMessage="Edit targets"
            />
          </WorkbenchButton>
          <WorkbenchButton
            color="ghost"
            onClick={() => {
              setAssignments(new Map());
              showReview(false);
            }}
          >
            <FormattedMessage
              id="defenseFactory.importGroup.reset"
              defaultMessage="Discard changes"
              description="Clear unconfirmed target changes."
            />
          </WorkbenchButton>
        </div>
      )}
      {!reviewing && assignments.size > 0 && !selected.length && (
        <WorkbenchButton
          color="outlineSurface"
          onClick={() => showReview(true)}
        >
          <FormattedMessage
            id="defenseFactory.importGroup.reviewChanges"
            defaultMessage="Review changes"
          />
        </WorkbenchButton>
      )}
      {next && !locked && assignments.size === 0 && selected.length === 0 && (
        <WorkbenchButton color="ghost" onClick={next}>
          <FormattedMessage
            id="defenseFactory.importGroup.next"
            defaultMessage="Next group"
          />
        </WorkbenchButton>
      )}
    </fieldset>
  );
}
