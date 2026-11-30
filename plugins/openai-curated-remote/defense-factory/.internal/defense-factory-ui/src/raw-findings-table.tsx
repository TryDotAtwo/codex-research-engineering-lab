import type { ReactNode } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { useLocation } from "react-router";

import type { DefenseFactoryResponse } from "./contract";
import { DateTime } from "./ui";
import { WorkbenchBadge } from "./workbench/controls";
import { FindingSeverityBadge } from "./workbench/finding-badges";
import { FindingSourceIcon } from "./workbench/finding-source-icon";
import { privateImportSource } from "./workbench/finding-source-types";
import {
  FindingsResultsTable,
  type FindingsColumnId,
} from "./workbench/findings-results-table";
import type { FindingsTableSelection } from "./workbench/findings-table";
import { WorkbenchTableContainer } from "./workbench/layout";
import { workbenchStyles } from "./workbench/styles";
import Table from "./workbench/table";

export type RawFindingSummary =
  DefenseFactoryResponse<"imported_findings_list">["data"][number];

export type RawFindingsExtension = {
  selection?: FindingsTableSelection<RawFindingSummary>;
  toolbarAction?: ReactNode;
  renderProgress?: (findingId: string) => ReactNode;
};


export function RawFindingsTable({
  findings,
  extension,
}: {
  findings: readonly RawFindingSummary[];
  extension?: RawFindingsExtension;
}) {
  const intl = useIntl();
  const location = useLocation();
  const selection = extension?.selection;
  return (
    <WorkbenchTableContainer className="df-findings-table" fullWidth>
      <FindingsResultsTable
        columns={["severity", "finding", "detected"]}
        selectable={Boolean(selection)}
        dateLabel={{
          id: "defenseFactory.inbox.updated",
          defaultMessage: "Updated",
          description:
            "Date column for the latest change reported by a private imported scanner finding.",
        }}
      >
        {({ renderCells }) => (
          <>
            {findings.map((finding) => {
              const title = finding.title;
              const source = privateImportSource(finding.source.provider);
              const linkProps = {
                to: {
                  pathname: `/imports/${encodeURIComponent(finding.id)}`,
                  search: location.search,
                  hash: location.hash,
                },
              };
              const fieldValues: Record<FindingsColumnId, ReactNode> = {
                selection: selection?.renderCheckbox(finding, title),
                severity: (
                  <Table.RowTextLink {...linkProps}>
                    {finding.reported_severity ? (
                      <FindingSeverityBadge
                        severity={finding.reported_severity}
                      />
                    ) : (
                      <WorkbenchBadge>
                        <FormattedMessage
                          id="defenseFactory.inbox.unknownSeverity"
                          defaultMessage="Unknown severity"
                          description="The scanner did not provide a recognized severity; do not infer one."
                        />
                      </WorkbenchBadge>
                    )}
                  </Table.RowTextLink>
                ),
                finding: (
                  <div className="df-findings-title-cell">
                    <Table.RowLink
                      {...linkProps}
                      className={`${workbenchStyles.tableLink} df-findings-title font-medium`}
                      aria-label={intl.formatMessage(
                        {
                          id: "defenseFactory.inbox.openFinding",
                          defaultMessage: "Open raw finding: {title}",
                          description:
                            "Accessible label for a private imported scanner finding row.",
                        },
                        { title },
                      )}
                    >
                      {title}
                    </Table.RowLink>
                    <div className="df-findings-row-source">
                      <FindingSourceIcon sources={[source]} />
                      <Table.RowTextLink {...linkProps}>
                        {source.name}
                      </Table.RowTextLink>
                    </div>
                    {extension?.renderProgress?.(finding.id)}
                  </div>
                ),
                owner: null,
                sources: null,
                status: null,
                fix: null,
                detected: (
                  <Table.RowTextLink {...linkProps}>
                    <span className={workbenchStyles.tableSecondaryValue}>
                      <DateTime
                        value={new Date(
                          finding.updated_at * 1000,
                        ).toISOString()}
                      />
                    </span>
                  </Table.RowTextLink>
                ),
              };
              return (
                <Table.Row
                  key={finding.id}
                  className={
                    selection?.selectedFindingIds.has(finding.id)
                      ? "group df-findings-row df-findings-row-selected"
                      : "group df-findings-row"
                  }
                >
                  {renderCells(fieldValues)}
                </Table.Row>
              );
            })}
          </>
        )}
      </FindingsResultsTable>
    </WorkbenchTableContainer>
  );
}
