import { Textarea } from "@oai/ds/ui/textarea";
import { useId, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import type { WorkflowSchedule } from "./workflow-schedules";

// Match Cloud's Unicode codepoint ordering, including supplementary characters.
function compareRepositoryPaths(left: string, right: string): number {
  const a = Array.from(left, (character) => character.codePointAt(0)!);
  const b = Array.from(right, (character) => character.codePointAt(0)!);
  for (let index = 0; index < Math.min(a.length, b.length); index++) {
    if (a[index] !== b[index]) return a[index] - b[index];
  }
  return a.length - b.length;
}

// Empty/root scope means the full repository; null means invalid input.
export function parseRepositoryPaths(value: string): string[] | null {
  // Newlines delimit entries only in the edit field.
  return normalizeRepositoryPaths(value.split(/\r?\n/).filter(Boolean));
}

function normalizeRepositoryPaths(values: readonly string[]): string[] | null {
  const paths = new Set<string>();
  for (const path of values) {
    const parts = path.split("/");
    const normalized = parts.filter((part) => part && part !== ".").join("/");
    if (
      !path ||
      path.startsWith("/") ||
      parts.includes("..") ||
      /^[A-Za-z]:/.test(normalized) ||
      /[\\\u0000-\u001f\ud800-\udfff]/u.test(normalized)
    )
      return null;
    paths.add(normalized || ".");
  }
  if (paths.has(".")) return paths.size === 1 ? [] : null;
  return [...paths].sort(compareRepositoryPaths);
}

export function scheduleRepositoryPaths(
  configuration: WorkflowSchedule["configuration"],
): string[] | null {
  if (configuration.scope) return configuration.scope.paths;
  if (configuration.workflow_id !== "codex-security.security-scan") return [];
  const raw = configuration.steps?.["security-scan"]?.variables?.paths;
  if (!raw) return [];
  try {
    // The hosted shell accepts legacy paths as a JSON array of literal names.
    const paths: unknown = JSON.parse(raw);
    return Array.isArray(paths) &&
      paths.length > 0 &&
      paths.every((path) => typeof path === "string")
      ? normalizeRepositoryPaths(paths)
      : null;
  } catch {
    return null;
  }
}

export function RepositoryPathField({
  value,
  onChange,
  disabled,
  serverInvalid = false,
  sourceInvalid = false,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  serverInvalid?: boolean;
  sourceInvalid?: boolean;
}) {
  const intl = useIntl();
  const paths = parseRepositoryPaths(value);
  const invalid = serverInvalid || paths === null;
  return (
    <div className="min-w-0 space-y-2">
      <Textarea
        id="scan-repository-path"
        aria-label={intl.formatMessage({
          id: "defenseFactory.scan.path.selectionLabel",
          defaultMessage: "Folders or files",
          description:
            "Paths within the repository selected for a scoped scan.",
        })}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={"api/sonata\nlib/example.ts"}
        rows={3}
        disabled={disabled}
        aria-invalid={invalid || sourceInvalid}
        aria-describedby={`scan-repository-path-help${
          (invalid ? " scan-repository-path-error" : "") +
          (sourceInvalid ? " scan-repository-source-error" : "")
        }`}
      />
      <p id="scan-repository-path-help" className="df-scan-field-description">
        <FormattedMessage
          id="defenseFactory.scan.path.selectionHelp"
          defaultMessage="Enter one path per line, relative to the repository root."
          description="Explains one-time scan path selection."
        />
      </p>
      {invalid && (
        <p
          id="scan-repository-path-error"
          role="alert"
          className="df-scan-field-description"
        >
          <FormattedMessage
            id="defenseFactory.scan.path.invalid"
            defaultMessage="Enter relative folders or files, one per line, using valid text without a leading slash, .., drive prefixes, backslashes, or control characters. Do not combine . with other paths."
            description="Syntax error displayed beneath the scan path textbox."
          />
        </p>
      )}
    </div>
  );
}

export function formatRepositoryPath(path: string): string {
  return /[,"\\\u0000-\u001f\u007f]/u.test(path) ||
    path !== path.trim().replace(/\s+/gu, " ")
    ? JSON.stringify(path)
    : path;
}

function CompactPathList({ paths }: { paths: readonly string[] }) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  return (
    <>
      <button
        id={`${id}-toggle`}
        type="button"
        aria-expanded={expanded}
        aria-controls={expanded ? id : undefined}
        className="interactive-button rounded-sm underline decoration-dotted underline-offset-2"
        onClick={() => setExpanded(!expanded)}
      >
        <FormattedMessage
          id="defenseFactory.scan.path.scopeCount"
          defaultMessage="{count, plural, one {# path} other {# paths}}"
          description="Toggle the list of folders or files included in a scheduled scan."
          values={{ count: paths.length }}
        />
      </button>
      {expanded && (
        <span
          id={id}
          role="list"
          aria-labelledby={`${id}-toggle`}
          tabIndex={0}
          className="border-token-border-default mt-1 block max-h-36 overflow-y-auto border-s ps-2 whitespace-pre-wrap wrap-anywhere"
        >
          {paths.map((path) => (
            <span role="listitem" className="block" key={path}>
              {formatRepositoryPath(path)}
            </span>
          ))}
        </span>
      )}
    </>
  );
}

export function RepositoryScopeLabel({
  paths,
  compact = false,
  wholeRepositoryLabel = compact ? "full" : "entire",
}: {
  paths?: readonly string[] | null;
  compact?: boolean;
  wholeRepositoryLabel?: "full" | "entire";
}) {
  if (paths === null) {
    return (
      <FormattedMessage
        id="defenseFactory.scan.path.invalidScope"
        defaultMessage="Invalid repository paths"
        description="A schedule has saved repository paths that cannot be read."
      />
    );
  }
  if (paths?.length && paths[0] !== ".") {
    if (compact && (paths.length > 1 || paths[0].length > 48)) {
      return <CompactPathList paths={paths} />;
    }
    const label = paths.map(formatRepositoryPath).join(", ");
    return (
      <span className="whitespace-pre-wrap" title={label}>
        {compact ? (
          label
        ) : (
          <FormattedMessage
            id="defenseFactory.scan.path.scope"
            defaultMessage="{count, plural, one {Path} other {Paths}}: {path}"
            description="The paths assessed by a repository scan."
            values={{ count: paths.length, path: label }}
          />
        )}
      </span>
    );
  }
  return wholeRepositoryLabel === "full" ? (
    <FormattedMessage
      id="defenseFactory.scan.scope.repository"
      defaultMessage="Full repository"
      description="Scan the entire selected repository."
    />
  ) : (
    <FormattedMessage
      id="defenseFactory.scan.path.entireRepository"
      defaultMessage="Entire repository"
      description="A scan that assesses the entire repository."
    />
  );
}
