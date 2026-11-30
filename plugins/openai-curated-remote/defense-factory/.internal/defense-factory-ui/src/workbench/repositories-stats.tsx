import { defineMessages, useIntl } from "react-intl";
import { WorkbenchSkeleton } from "./layout";
import {
  OverviewUnavailable,
  type OverviewRecovery,
} from "./overview-components";

const labels = defineMessages({
  summary: {
    id: "codexSecurity.repositories.stats.label",
    defaultMessage: "Repository coverage",
    description:
      "Accessible name for the workspace repository coverage statistics.",
  },
  prReview: {
    id: "codexSecurity.repositories.stats.prReviewCoverage",
    defaultMessage: "PR review coverage",
    description:
      "Label above the number of repositories with pull request security review enabled out of all repositories in the coverage summary.",
  },
  scans: {
    id: "codexSecurity.repositories.stats.recurringScanCoverage",
    defaultMessage: "Recurring scan coverage",
    description:
      "Label above the number of repositories with commit scanning enabled or a scheduled scan configured out of all repositories in the coverage summary.",
  },
  attention: {
    id: "codexSecurity.repositories.stats.needAttention",
    defaultMessage: "Need attention",
    description:
      "Label above the count of repositories with no PR review, commit scanning, or scheduled scans.",
  },
});

export function RepositoriesStats({
  summary,
  unavailable,
}: {
  summary:
    | {
        total: number;
        prReviews: number;
        recurringScans: number;
        needAttention: number;
      }
    | undefined;
  unavailable?: OverviewRecovery;
}) {
  const intl = useIntl();
  if (unavailable) {
    return (
      <div
        role="group"
        aria-label={intl.formatMessage(labels.summary)}
        className="rounded-lg border border-token-border-light"
      >
        <OverviewUnavailable recovery={unavailable} showLabel />
      </div>
    );
  }
  const coverage = (covered: number, total: number) =>
    intl.formatMessage(
      {
        id: "codexSecurity.repositories.stats.coverageRatio",
        defaultMessage: "{covered, number} / {total, number}",
        description:
          "Coverage count for either PR reviews or recurring scans. The first number counts repositories with this protection, and the second is the total number of repositories.",
      },
      { covered, total },
    );
  const stats = [
    {
      label: labels.prReview,
      value: summary && coverage(summary.prReviews, summary.total),
    },
    {
      label: labels.scans,
      value: summary && coverage(summary.recurringScans, summary.total),
    },
    {
      label: labels.attention,
      value: summary && intl.formatNumber(summary.needAttention),
    },
  ];
  return (
    <dl
      aria-label={intl.formatMessage(labels.summary)}
      aria-busy={summary === undefined}
      className="m-0 grid grid-cols-3 divide-x divide-token-border-light rounded-lg border border-token-border-light"
    >
      {stats.map(({ label, value }) => (
        <div
          className="min-w-0 p-3 max-sm:row-span-2 max-sm:grid max-sm:grid-rows-subgrid sm:p-4"
          key={label.id}
        >
          <dt className="min-h-8 text-[12px] leading-4 text-token-text-secondary sm:min-h-0 sm:text-[14px] sm:leading-5">
            {intl.formatMessage(label)}
          </dt>
          <dd className="m-0 mt-1 text-[18px] leading-7 font-semibold tabular-nums text-token-text-primary">
            {value === undefined ? (
              <span className="flex h-7 items-center">
                <WorkbenchSkeleton className="h-4 w-14" />
              </span>
            ) : (
              value
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
