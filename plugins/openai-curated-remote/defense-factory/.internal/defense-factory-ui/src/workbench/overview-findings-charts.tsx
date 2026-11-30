import type { ComponentProps } from "react";

import { OverviewFindingsActivity } from "./overview-findings-activity";
import { OverviewSeverityChart } from "./overview-severity-chart";
import type { OverviewRecovery } from "./overview-components";

export function OverviewFindingsCharts({
  findings,
  daily,
  repositories,
  canonical = false,
  findingsError,
  trendError,
  fixedActivity,
}: {
  findings: ComponentProps<typeof OverviewSeverityChart>["findings"];
  daily: ComponentProps<typeof OverviewFindingsActivity>["daily"];
  repositories: string[];
  canonical?: boolean;
  findingsError?: OverviewRecovery;
  trendError?: OverviewRecovery;
  fixedActivity?: ComponentProps<
    typeof OverviewFindingsActivity
  >["fixedActivity"];
}) {
  return (
    <div className="df-overview-findings-charts">
      <div className="df-overview-findings-charts-grid border border-token-border-light">
        <OverviewSeverityChart
          findings={findings}
          repositories={repositories}
          canonical={canonical}
          unavailable={findingsError}
        />
        <div className="df-overview-findings-trend border-token-border-light">
          <OverviewFindingsActivity
            daily={daily}
            unavailable={trendError}
            fixedActivity={fixedActivity}
          />
        </div>
      </div>
    </div>
  );
}
