import { Book } from "@oai/ds/icons/book";
import { Popover } from "@oai/ds/ui/popover";
import { Tooltip } from "@oai/ds/ui/tooltip";
import { useRef, useState, type ReactNode } from "react";
import { useIntl } from "react-intl";
import { formatRepositoryPath, RepositoryScopeLabel } from "../repository-path";
import { workbenchStyles } from "./styles";

export function ScanPathCounter({ paths }: { paths: readonly string[] }) {
  const intl = useIntl();
  if (!paths.length || paths[0] === ".") {
    return (
      <span className={workbenchStyles.scanValue}>
        <Book className="icon-sm" aria-hidden />
        <RepositoryScopeLabel paths={paths} compact />
      </span>
    );
  }
  const count = intl.formatMessage(
    {
      id: "codexSecurity.workbench.scans.pathCount",
      defaultMessage: "{count, plural, one {# path} other {# paths}}",
      description:
        "Number of selected repository paths in a scan-history row. Opens the full path list.",
    },
    { count: paths.length },
  );
  return (
    <PathListPreview
      paths={paths.map(formatRepositoryPath)}
      label={count}
      className={workbenchStyles.scanValue}
    >
      <Book className="icon-sm" aria-hidden />
      {count}
    </PathListPreview>
  );
}

export function PathListPreview({
  paths,
  label,
  className,
  children,
}: {
  paths: readonly string[];
  label: string;
  className: string;
  children: ReactNode;
}) {
  const [pinned, setPinned] = useState(false);
  const restoringFocus = useRef(false);
  const details = (
    <ul
      aria-label={label}
      tabIndex={0}
      className="max-h-64 space-y-2 overflow-y-auto overscroll-contain text-left font-mono text-xs whitespace-pre-wrap wrap-anywhere select-text"
    >
      {paths.map((path, index) => (
        <li key={index}>{path}</li>
      ))}
    </ul>
  );
  return (
    <Popover open={pinned} onOpenChange={setPinned}>
      <Popover.Trigger>
        <Tooltip
          content={details}
          forceOpen={pinned ? false : undefined}
          interactive
          maxWidth={420}
          side="bottom"
          align="start"
        >
          <button
            type="button"
            aria-label={label}
            onFocus={(event) => {
              if (restoringFocus.current) event.preventDefault();
            }}
            className={`${className} shrink-0 cursor-pointer rounded-sm whitespace-nowrap underline-offset-2 hover:text-token-text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-ring)]`}
          >
            {children}
          </button>
        </Tooltip>
      </Popover.Trigger>
      <Popover.Content
        aria-label={label}
        align="start"
        minWidth={240}
        width={420}
        onCloseAutoFocus={() => {
          // Returning focus after dismissal should not reopen the hover preview.
          restoringFocus.current = true;
          queueMicrotask(() => {
            restoringFocus.current = false;
          });
        }}
      >
        <div className="space-y-2 p-3 text-token-text-primary">
          <p className="text-sm font-medium">{label}</p>
          {details}
        </div>
      </Popover.Content>
    </Popover>
  );
}
