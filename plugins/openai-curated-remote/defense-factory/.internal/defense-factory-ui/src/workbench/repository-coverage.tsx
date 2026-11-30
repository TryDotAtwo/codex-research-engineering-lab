import clsx from "clsx";
import { useId } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { useLocation } from "react-router";
import { getOverviewRepositoryScopeSearch } from "./overview-filters";
import { AppLink } from "../link";
import { RefreshError } from "../ui";
import { ChevronRight } from "@oai/ds/icons/chevron-right";
import {
  OverviewUnavailable,
  type OverviewRecovery,
} from "./overview-components";
import { WorkbenchSkeleton } from "./layout";
import type { RepositoryCoverageItem } from "./repository-coverage-summary";

export type { RepositoryCoverageItem } from "./repository-coverage-summary";

export type OverviewCoverageRepository = Pick<
  RepositoryCoverageItem,
  "id" | "name" | "prReviewEnabled" | "commitScanEnabled"
> & { scheduledScanEnabled: boolean };

function hasRecurringScan(repository: OverviewCoverageRepository) {
  return repository.commitScanEnabled || repository.scheduledScanEnabled;
}

/** Only call with the complete selection, including repositories without protection. */
export function coverageForSelection(
  repositories: readonly OverviewCoverageRepository[],
) {
  const recurring = repositories.filter(hasRecurringScan);
  return {
    repositories,
    total: repositories.length,
    prReviews: repositories.filter((repo) => repo.prReviewEnabled).length,
    recurringScans: recurring.length,
    fullyCovered: recurring.filter((repo) => repo.prReviewEnabled).length,
  };
}

const prReviewFill =
  "bg-[linear-gradient(135deg,var(--coverage-green)_50%,var(--coverage-empty)_50%)]";
const recurringScanFill =
  "bg-[linear-gradient(135deg,var(--coverage-empty)_50%,var(--coverage-green)_50%)]";

export function RepositoryCoverage({
  coverage,
  unavailable,
}: {
  coverage: ReturnType<typeof coverageForSelection> | undefined;
  unavailable?: OverviewRecovery;
}) {
  const intl = useIntl();
  const headingId = useId();
  const location = useLocation();
  const percent = (count: number, total: number) =>
    intl.formatNumber(total ? count / total : 0, {
      style: "percent",
      maximumFractionDigits: 0,
    });
  return (
    <section
      className="flex min-w-0 flex-col gap-3 rounded-[12px] border border-token-border-light p-4 text-token-text-primary [--coverage-green:light-dark(#7bc38e,var(--green-600))] [--coverage-empty:light-dark(color-mix(in_srgb,var(--gray-100),var(--gray-150)),var(--gray-300))]"
      aria-labelledby={headingId}
      aria-busy={!coverage && !unavailable}
    >
      <div className="flex min-h-8 items-center justify-between gap-3">
        <div>
          <h2
            id={headingId}
            className="m-0 text-[16px] leading-6 font-semibold"
          >
            <FormattedMessage
              id="codexSecurity.overview.coverage.title"
              defaultMessage="Repository coverage"
              description="Heading of the repository coverage card at the bottom of the Security Cloud overview for security engineers. Candidates have an environment, a configured schedule, or PR Security Review enabled."
            />
          </h2>
          <p className="m-0 mt-0.5 text-[12px] leading-4 text-token-text-secondary">
            <FormattedMessage
              id="codexSecurity.overview.coverage.subtitle"
              defaultMessage="Repos used with Daybreak"
              description="Subtitle of the Repository coverage card at the bottom of Security Cloud overview for security engineers. Repos means repositories used with the Codex Security product, including those with an environment, a scheduled scan, or PR Security Review enabled."
            />
          </p>
        </div>
        <div className="flex items-center gap-2">
          {unavailable && coverage ? <RefreshError {...unavailable} /> : null}
          <AppLink
            to={{
              pathname: "/repositories",
              search: getOverviewRepositoryScopeSearch(location.search),
            }}
            className="inline-flex size-8 items-center justify-center rounded-[8px] text-token-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
            aria-label={intl.formatMessage({
              id: "codexSecurity.overview.coverage.repositories.label",
              defaultMessage: "View repositories",
              description:
                "Accessible label for the right-facing arrow in the Security Cloud overview repository coverage card. Opens the Repositories page.",
            })}
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </AppLink>
        </div>
      </div>
      {coverage ? (
        <>
          <p className="m-0 flex items-baseline gap-1.5 text-[12px] leading-4 text-token-text-secondary">
            <FormattedMessage
              id="codexSecurity.overview.protectedRepositories.summary.label"
              defaultMessage="<count>{covered, number}</count> of {total, number} fully covered"
              description="Summary in the Security Cloud overview repository coverage card. covered is the number of repositories with both PR Security Review enabled and recurring scanning (commit scanning or an enabled schedule) in the workspace; total is the count of repositories in the current repository selection, including uncovered repositories. Both may be zero. The count tag makes the covered count larger."
              values={{
                covered: coverage.fullyCovered,
                total: coverage.total,
                count: (chunks) => (
                  <span className="text-[24px] leading-8 text-token-text-primary">
                    {chunks}
                  </span>
                ),
              }}
            />
          </p>
          <div
            className={clsx(
              "flex flex-wrap",
              coverage.total < 5 ? "gap-2" : "gap-x-1 gap-y-3",
            )}
            data-named={coverage.total < 5}
          >
            {coverage.repositories.slice(0, 200).map((repo) => (
              <div
                className={
                  coverage.total < 5
                    ? "flex min-w-0 flex-[0_1_200px] items-center gap-3 rounded-[8px] border border-token-border-light p-3 [@media(max-width:600px)]:flex-[1_1_100%]"
                    : "contents"
                }
                key={repo.id}
                title={repo.name}
              >
                <span
                  className={clsx(
                    "size-4 rounded-[3px]",
                    coverage.total < 5 && "shrink-0",
                    repo.prReviewEnabled
                      ? hasRecurringScan(repo)
                        ? "bg-(--coverage-green)"
                        : prReviewFill
                      : hasRecurringScan(repo)
                        ? recurringScanFill
                        : "bg-(--coverage-empty)",
                  )}
                  data-coverage-cell=""
                  data-pr-review={repo.prReviewEnabled}
                  data-recurring={hasRecurringScan(repo)}
                  aria-hidden="true"
                />
                {coverage.total < 5 ? (
                  <span className="truncate text-[14px] leading-5">
                    {repo.name}
                  </span>
                ) : null}
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[12px] leading-4 text-token-text-secondary">
            <span className="inline-flex items-center gap-1">
              <span
                className={clsx("inline-block size-3", prReviewFill)}
                data-kind="pr-review"
                aria-hidden="true"
              />
              <FormattedMessage
                id="codexSecurity.overview.protectedRepositories.prReviews.label"
                defaultMessage="PR reviews {percent}"
                description="Legend under the Security Cloud overview repository coverage chart. percent is a localized percentage of candidate repositories with PR Security Review enabled, independent of commit scanning."
                values={{
                  percent: percent(coverage.prReviews, coverage.total),
                }}
              />
            </span>
            <span className="inline-flex items-center gap-1">
              <span
                className={clsx("inline-block size-3", recurringScanFill)}
                data-kind="recurring"
                aria-hidden="true"
              />
              <FormattedMessage
                id="codexSecurity.overview.protectedRepositories.recurringScans.label"
                defaultMessage="Recurring scans {percent}"
                description="Legend under the Security Cloud overview repository coverage chart. percent is a localized percentage of repositories with commit scanning or an enabled scan schedule in the workspace. A repository with both counts once."
                values={{
                  percent: percent(coverage.recurringScans, coverage.total),
                }}
              />
            </span>
          </div>
        </>
      ) : unavailable ? (
        <OverviewUnavailable recovery={unavailable} showLabel />
      ) : (
        <div className="flex flex-col gap-3">
          <WorkbenchSkeleton className="h-8 w-44" />
          <WorkbenchSkeleton className="h-4 w-full" />
          <WorkbenchSkeleton className="h-4 w-60 max-w-full" />
        </div>
      )}
    </section>
  );
}
