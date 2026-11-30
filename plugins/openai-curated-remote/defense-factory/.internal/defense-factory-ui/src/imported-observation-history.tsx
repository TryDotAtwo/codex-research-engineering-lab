import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { useSearchParams } from "react-router";

import type { DefenseFactoryResponse } from "./contract";
import {
  ImportedScannerSource,
  importedLocationLabel,
} from "./workbench/private-imported-finding-detail";
import { FindingSeverityBadge } from "./workbench/finding-badges";
import { WorkbenchResponsiveTable } from "./workbench/responsive-table";
import Table from "./workbench/table";
import "./canonical-finding-sources.css";
import { DateTime } from "./ui";
import { WorkbenchButton } from "./workbench/controls";
import { WorkbenchState, WorkbenchTableFooter } from "./workbench/layout";
import { WorkbenchPagination } from "./workbench/pagination";

const historyLabels = defineMessages({
  source: {
    id: "defenseFactory.finding.design.observedBy",
    defaultMessage: "Observed by",
    description: "The scanner that reported this finding.",
  },
  saved: {
    id: "defenseFactory.inbox.observationSavedLabel",
    defaultMessage: "Saved",
    description: "When this version of the private source evidence was saved.",
  },
  severity: {
    id: "defenseFactory.inbox.severityLabel",
    defaultMessage: "Reported severity",
    description: "Severity claimed by the scanner, not a Codex assessment.",
  },
  location: {
    id: "defenseFactory.observations.location",
    defaultMessage: "Location",
    description: "Original source location and revision.",
  },
});
const historyFields = (
  ["source", "saved", "severity", "location"] as const
).map((id) => ({
  id,
  label: historyLabels[id],
  sort: null,
  headerClassName: "",
  cellClassName: "",
  showStackedLabel: true,
  stackedFullWidth: id === "location",
}));

export function ImportedObservationHistory({
  history,
  observation,
  latest,
  provider,
  canGoPrevious,
  onPrevious,
  onNext,
}: {
  history: DefenseFactoryResponse<"imported_observations_list">;
  observation: DefenseFactoryResponse<"imported_observations_get">;
  latest: DefenseFactoryResponse<"imported_observations_get">;
  provider: DefenseFactoryResponse<"imported_findings_get">["source"]["provider"];
  canGoPrevious: boolean;
  onPrevious: () => void;
  onNext: () => void;
}) {
  const intl = useIntl();
  const [search] = useSearchParams();
  return (
    <section className="space-y-3" aria-labelledby="evidence-history-title">
      <h2
        id="evidence-history-title"
        className="text-xs font-normal uppercase text-secondary"
      >
        <FormattedMessage
          id="defenseFactory.observationHistory.observationsTitle"
          defaultMessage="Observations"
          description="Saved versions of a private imported finding."
        />
      </h2>
      {history.data.length === 0 ? (
        <WorkbenchState variant="inline">
          <FormattedMessage
            id="defenseFactory.observationHistory.emptyPage"
            defaultMessage="No versions on this page"
            description="This page of private observation history has no entries."
          />
        </WorkbenchState>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-default">
          <WorkbenchResponsiveTable
            fields={historyFields}
            minWidth={640}
            fixed
            mobileCards
            mobileHeader={false}
          >
            {({ renderCells }) =>
              history.data.map((item) => {
                const target = new URLSearchParams(search);
                target.set("observation", item.id);
                const selected = item.id === observation.id;
                // History summaries carry no evidence. Use only a matching owner-read version.
                const evidence = selected
                  ? observation.evidence
                  : item.id === latest.id
                    ? latest.evidence
                    : undefined;
                const location = evidence?.locations?.[0];
                return (
                  <Table.Row
                    key={item.id}
                    className={selected ? "bg-secondary-soft" : undefined}
                  >
                    {renderCells({
                      source: (
                        <div>
                          <Table.RowLink
                            to={{ search: `?${target.toString()}` }}
                            aria-current={selected ? "true" : undefined}
                            className="font-medium"
                          >
                            <FormattedMessage
                              id="defenseFactory.observationHistory.version"
                              defaultMessage="Version {version}"
                              description="Open an exact saved version of private source evidence."
                              values={{ version: item.version }}
                            />
                          </Table.RowLink>
                          <p className="text-xs text-secondary">
                            <ImportedScannerSource provider={provider} />
                          </p>
                        </div>
                      ),
                      saved: (
                        <DateTime
                          value={new Date(item.created_at * 1000).toISOString()}
                        />
                      ),
                      severity: evidence?.severity ? (
                        <FindingSeverityBadge
                          severity={evidence.severity}
                          density="compact"
                        />
                      ) : (
                        "—"
                      ),
                      location: (
                        <div className="min-w-0 [overflow-wrap:anywhere]">
                          {location ? (
                            <span
                              data-only-selected-location={
                                (selected && evidence?.locations?.length === 1) || undefined
                              }
                            >
                              {importedLocationLabel(location)}
                            </span>
                          ) : evidence ? (
                            "—"
                          ) : (
                            <span className="text-xs text-secondary">
                              <FormattedMessage
                                id="defenseFactory.observationHistory.openVersion"
                                defaultMessage="Open version for details"
                                description="The history row identifies the version. Its location is available only after reading its evidence."
                              />
                            </span>
                          )}
                          {evidence?.code_revision && (
                            <p
                              className="text-xs text-secondary"
                              title={evidence.code_revision}
                            >
                              {evidence.code_revision.slice(0, 7)}
                            </p>
                          )}
                        </div>
                      ),
                    })}
                  </Table.Row>
                );
              })
            }
          </WorkbenchResponsiveTable>
        </div>
      )}
      {(canGoPrevious || history.has_more) && (
        <WorkbenchTableFooter
          summary={
            <FormattedMessage
              id="defenseFactory.observationHistory.pageCount"
              defaultMessage="{count, plural, one {# version on this page} other {# versions on this page}}"
              description="Number of saved evidence versions on the current history page."
              values={{ count: history.data.length }}
            />
          }
        >
          <WorkbenchPagination
            busy={false}
            canGoPrevious={canGoPrevious}
            canGoNext={history.has_more && history.next !== null}
            previousLabel={intl.formatMessage({
              id: "defenseFactory.observationHistory.previous",
              defaultMessage: "Previous versions",
              description:
                "Return to the previous page of private evidence versions.",
            })}
            nextLabel={intl.formatMessage({
              id: "defenseFactory.observationHistory.next",
              defaultMessage: "Next versions",
              description: "Read the next page of private evidence versions.",
            })}
            onPrevious={onPrevious}
            onNext={onNext}
          />
        </WorkbenchTableFooter>
      )}
    </section>
  );
}

export function ImportedObservationError({
  unavailable,
  retry,
}: {
  unavailable: boolean;
  retry: () => void;
}) {
  return (
    <WorkbenchState
      tone={unavailable ? "neutral" : "danger"}
      title={
        unavailable ? (
          <FormattedMessage
            id="defenseFactory.observationHistory.unavailable"
            defaultMessage="Saved evidence unavailable"
            description="An observation or its history is missing or inaccessible without revealing whether it exists."
          />
        ) : (
          <FormattedMessage
            id="defenseFactory.observationHistory.error"
            defaultMessage="Couldn’t load saved evidence"
            description="History or an exact observation could not be read; retained evidence is hidden."
          />
        )
      }
      action={
        <WorkbenchButton onClick={retry}>
          <FormattedMessage
            id="defenseFactory.observationHistory.retry"
            defaultMessage="Try again"
            description="Reauthorize the finding and selected observation, and restart history pagination."
          />
        </WorkbenchButton>
      }
    >
      {unavailable && (
        <FormattedMessage
          id="defenseFactory.observationHistory.unavailableDescription"
          defaultMessage="This evidence may no longer exist, or you may not have access to it."
          description="Neutral explanation for missing or inaccessible private observation history or detail."
        />
      )}
    </WorkbenchState>
  );
}
