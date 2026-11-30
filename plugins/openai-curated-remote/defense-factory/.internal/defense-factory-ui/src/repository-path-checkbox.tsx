import type { RepositoryTreeEntry } from "./repository-tree-data";

export function pathSelection(
  entry: RepositoryTreeEntry,
  paths: readonly string[],
) {
  const selectable = entry.kind === "directory" || entry.kind === "file";
  const ancestor = paths.find((path) => entry.path.startsWith(path + "/"));
  const checked = selectable && (!!ancestor || paths.includes(entry.path));
  const mixed =
    !checked &&
    entry.kind === "directory" &&
    paths.some((path) => path.startsWith(entry.path + "/"));
  const reason = !selectable
    ? "This entry cannot be included in a path scan."
    : ancestor
      ? `Included by ${ancestor}. Deselect that folder to choose individual paths.`
      : undefined;
  return { checked, mixed, reason };
}

export function RepositoryPathCheckbox({
  entry,
  paths,
  onToggle,
  disabled,
  tabIndex,
}: {
  entry: RepositoryTreeEntry;
  paths: readonly string[];
  onToggle: (path: string) => void;
  disabled: boolean;
  tabIndex?: number;
}) {
  const { checked, mixed, reason } = pathSelection(entry, paths);
  return (
    <input
      type="checkbox"
      className="df-path-checkbox"
      aria-label={`Select ${entry.path}`}
      aria-description={reason}
      title={reason}
      checked={checked}
      ref={(input) => {
        if (input) input.indeterminate = mixed;
      }}
      disabled={disabled || !!reason}
      tabIndex={tabIndex}
      onChange={() => onToggle(entry.path)}
    />
  );
}
