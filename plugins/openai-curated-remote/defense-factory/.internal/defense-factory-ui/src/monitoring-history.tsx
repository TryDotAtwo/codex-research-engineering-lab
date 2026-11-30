import { Select } from "@oai/ds/ui/select";
import { FormattedMessage, useIntl } from "react-intl";

import { useCloud } from "./app-context";
import { getMonitoringHistoryDays } from "./monitoring-history-options";

export function MonitoringHistory({
  value,
  initialValue,
  disabled,
  onChange,
  allowEarliest = true,
}: {
  value: number | null;
  initialValue: number | null;
  disabled: boolean;
  onChange: (value: number | null) => void;
  allowEarliest?: boolean;
}) {
  const intl = useIntl();
  const { scanLimits } = useCloud();
  const days = getMonitoringHistoryDays(scanLimits, initialValue);
  const options = [
    ...(allowEarliest
      ? [
          {
            value: "earliest",
            label: intl.formatMessage({
              id: "defenseFactory.monitoring.history.option.earliest",
              defaultMessage: "Earliest",
              description:
                "Commit history dropdown option in monitoring settings that leaves the optional age cutoff unset.",
            }),
          },
        ]
      : []),
    ...days.map((count) => ({
      value: String(count),
      label:
        count > 0 && count % 30 === 0
          ? intl.formatMessage(
              {
                id: "defenseFactory.monitoring.history.option.months",
                defaultMessage:
                  "{count, plural, one {# month ago} other {# months ago}}",
                description:
                  "Commit history dropdown option in monitoring settings; count is the number of thirty-day periods to look back.",
              },
              { count: count / 30 },
            )
          : count > 0 && count % 7 === 0
            ? intl.formatMessage(
                {
                  id: "defenseFactory.monitoring.history.option.weeks",
                  defaultMessage:
                    "{count, plural, one {# week ago} other {# weeks ago}}",
                  description:
                    "Commit history dropdown option in monitoring settings; count is the number of weeks to look back.",
                },
                { count: count / 7 },
              )
            : intl.formatMessage(
                {
                  id: "defenseFactory.monitoring.history.option.days",
                  defaultMessage:
                    "{count, plural, one {# day ago} other {# days ago}}",
                  description:
                    "Commit history dropdown option in monitoring settings; count is the exact number of days to look back, including saved values outside the standard presets.",
                },
                { count },
              ),
    })),
  ];
  return (
    <div className="df-monitoring-field">
      <label id="monitoring-history-label" htmlFor="monitoring-history">
        <FormattedMessage
          id="defenseFactory.monitoring.history.label"
          defaultMessage="Scan commit history from"
          description="Label for the optional commit history cutoff dropdown in repository monitoring settings."
        />
      </label>
      <Select
        id="monitoring-history"
        aria-labelledby="monitoring-history-label"
        triggerClassName="df-control"
        pill={false}
        disabled={disabled}
        value={value == null ? "earliest" : String(value)}
        options={options}
        onChange={(option) =>
          onChange(option.value === "earliest" ? null : Number(option.value))
        }
      />
    </div>
  );
}
