import type { ReactNode } from "react";
import { FormattedMessage } from "react-intl";

type Occurrence = { id: string; name: string };
function wizRowSummary(title: string) {
  // Aardvark’s wiz_occurrences puts the finding, package and asset first in the display title.
  const [finding, component, asset] = title.split(" · ");
  if (!finding || !component || !asset) return;
  const image = (asset.split("/").at(-1) || asset).replace(
    /(@?sha256:[a-f0-9]{12})[a-f0-9]{52}$/i,
    "$1",
  );
  return { component, context: `${image} · ${finding}` };
}

export function scannerOccurrenceLabels(
  findings: readonly Occurrence[],
  wiz: boolean,
) {
  // Count the labels before filtering so matching packages on different paths stay distinguishable.
  const counts = new Map<string, number>();
  const rows = findings.map(({ id, name }) => {
    const summary = wiz ? wizRowSummary(name) : undefined;
    const key = summary && JSON.stringify([summary.component, summary.context]);
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
    return { id, name, summary, key };
  });
  return rows.map(({ key, ...row }) => ({
    ...row,
    ambiguous: !!key && counts.get(key)! > 1,
  }));
}

export function ScannerOccurrenceRow({
  row,
  children,
}: {
  row: ReturnType<typeof scannerOccurrenceLabels>[number];
  children?: ReactNode;
}) {
  const { summary } = row;
  const RowLabel = children ? "label" : "div";
  return (
    <div className="relative w-full min-w-0 [overflow-wrap:anywhere]">
      <RowLabel
        className={`flex min-w-0 items-start gap-2 py-2 ${summary ? "pe-16" : ""}`}
      >
        {children}
        {summary ? (
          <span className="min-w-0">
            <span className="block font-medium">{summary.component}</span>
            <span className="block text-xs text-secondary">
              {summary.context}
            </span>
          </span>
        ) : (
          <span>{row.name}</span>
        )}
      </RowLabel>
      {summary && (
        <details open={row.ambiguous} className="text-xs">
          <summary className="absolute end-0 top-0 cursor-pointer px-1 py-2 text-secondary">
            <FormattedMessage
              id="defenseFactory.scanner.occurrenceDetails"
              defaultMessage="Details"
            />
            <span className="sr-only"> {row.name}</span>
          </summary>
          <p className="mb-2 ps-6">{row.name}</p>
        </details>
      )}
    </div>
  );
}
