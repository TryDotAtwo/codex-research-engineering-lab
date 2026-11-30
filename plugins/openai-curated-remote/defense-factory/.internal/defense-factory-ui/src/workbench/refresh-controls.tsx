import { useIntl } from "react-intl";

import { WorkbenchButton } from "./controls";
import { WorkbenchIcon } from "./icons";

export function WorkbenchRefreshControls({
  className,
  showRefresh,
  isRefreshing,
  onRefresh,
}: {
  className?: string;
  showRefresh: boolean;
  isRefreshing: boolean;
  onRefresh: () => void;
}) {
  const intl = useIntl();
  if (!showRefresh) return null;
  return (
    <WorkbenchButton
      className={className}
      color="ghostSecondary"
      size="iconCircleSm"
      loading={isRefreshing}
      aria-busy={isRefreshing}
      aria-label={intl.formatMessage({
        id: "defenseFactory.workbench.refresh",
        defaultMessage: "Refresh",
        description:
          "Refresh the current Security data without changing filters or pagination.",
      })}
      onClick={onRefresh}
    >
      <WorkbenchIcon name="refresh" />
    </WorkbenchButton>
  );
}
