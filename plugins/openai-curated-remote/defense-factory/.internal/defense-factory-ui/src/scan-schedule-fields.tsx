import { Select } from "@oai/ds/ui/select";
import { useId, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { WorkbenchInput } from "./workbench/controls";
import { WorkbenchIcon } from "./workbench/icons";
import { schedulePreset, type SchedulePreset } from "./scan-schedule";
import { ScanSetupFieldRow } from "./workbench/scan-setup-layout";
import { workbenchStyles } from "./workbench/styles";
import "./scan-schedule-fields.css";

const timezones = Intl.supportedValuesOf("timeZone");

export function ScanScheduleFields({
  cron,
  onCronChange,
  timezone,
  onTimezoneChange,
  disabled,
}: {
  cron: string;
  onCronChange: (value: string) => void;
  timezone: string;
  onTimezoneChange: (value: string) => void;
  disabled: boolean;
}) {
  const intl = useIntl();
  const cronId = useId();
  const timeId = useId();
  const [preset, setPreset] = useState(() => schedulePreset(cron));
  function changePreset(next: SchedulePreset) {
    setPreset(next);
    if (next.frequency === "custom") return;
    const [hour, minute] = next.time.split(":");
    const day =
      next.frequency === "daily"
        ? "*"
        : next.frequency === "weekdays"
          ? "1-5"
          : next.day;
    onCronChange(
      next.time ? `${Number(minute)} ${Number(hour)} * * ${day}` : "",
    );
  }
  const frequencyLabel = intl.formatMessage({
    id: "codexSecurity.workbench.scans.schedule.runScan.label",
    defaultMessage: "Run scan",
    description:
      "Frequency field in New Scan for recurring repository scans. Options are Daily, Weekdays, Weekly, and Custom cron.",
  });
  const timezoneLabel = intl.formatMessage({
    id: "codexSecurity.workbench.scans.schedule.timezone.label",
    defaultMessage: "Time zone",
    description:
      "Label for an IANA time zone identifier used to interpret the recurring scan cron expression in New Scan.",
  });
  const dayLabel = intl.formatMessage({
    id: "codexSecurity.workbench.scans.schedule.day.label",
    defaultMessage: "Day",
    description:
      "Day-of-week picker label in New Scan for a weekly repository scan schedule.",
  });
  return (
    <div className="df-schedule-cadence" data-frequency={preset.frequency}>
      <ScanSetupFieldRow
        label={frequencyLabel}
        value={
          <Select
            value={preset.frequency}
            onChange={(option) =>
              changePreset({ ...preset, frequency: option.value })
            }
            disabled={disabled}
            block
            pill={false}
            triggerClassName={workbenchStyles.selectControl}
            listWidth="auto"
            aria-label={frequencyLabel}
            options={[
              {
                value: "daily" as const,
                label: intl.formatMessage({
                  id: "codexSecurity.workbench.scans.schedule.frequency.option.daily",
                  defaultMessage: "Daily",
                  description:
                    "Repeat option in New Scan that schedules a repository scan every day at the chosen time.",
                }),
              },
              {
                value: "weekdays" as const,
                label: intl.formatMessage({
                  id: "codexSecurity.workbench.scans.schedule.frequency.option.weekdays",
                  defaultMessage: "Weekdays (Mon–Fri)",
                  description:
                    "Repeat option in New Scan that schedules repository scans Monday through Friday at the chosen time, regardless of local weekend conventions.",
                }),
              },
              {
                value: "weekly" as const,
                label: intl.formatMessage({
                  id: "codexSecurity.workbench.scans.schedule.frequency.option.weekly",
                  defaultMessage: "Weekly",
                  description:
                    "Repeat option in New Scan that schedules a repository scan on one chosen day each week.",
                }),
              },
              {
                value: "custom" as const,
                label: intl.formatMessage({
                  id: "codexSecurity.workbench.scans.schedule.frequency.option.custom",
                  defaultMessage: "Custom",
                  description:
                    "Repeat option in New Scan that reveals a raw cron expression for an advanced repository scan schedule.",
                }),
              },
            ]}
          />
        }
      />
      {preset.frequency === "weekly" && (
        <>
          <span className="df-schedule-join" aria-hidden="true">
            <FormattedMessage
              id="defenseFactory.schedule.weekdayPreposition"
              defaultMessage="on"
              description="Short connecting word before the weekday picker in a weekly scan schedule, as in Weekly on Monday at 9 AM."
            />
          </span>
          <ScanSetupFieldRow
            label={dayLabel}
            value={
              <Select
                value={preset.day}
                onChange={(option) =>
                  changePreset({ ...preset, day: option.value })
                }
                disabled={disabled}
                block
                pill={false}
                triggerClassName={workbenchStyles.selectControl}
                listWidth="auto"
                aria-label={dayLabel}
                options={[1, 2, 3, 4, 5, 6, 0].map((day) => ({
                  value: String(day),
                  // January 7, 2024 was a Sunday; cron uses Sunday = 0.
                  label: intl.formatDate(new Date(Date.UTC(2024, 0, 7 + day)), {
                    weekday: "long",
                    timeZone: "UTC",
                  }),
                }))}
              />
            }
          />
        </>
      )}
      {preset.frequency !== "custom" && (
        <span className="df-schedule-join" aria-hidden="true">
          <FormattedMessage
            id="defenseFactory.schedule.timePreposition"
            defaultMessage="at"
            description="Short connecting word before the time picker in a recurring scan schedule, as in Daily at 9 AM."
          />
        </span>
      )}
      {preset.frequency !== "custom" ? (
        <ScanSetupFieldRow
          label={
            <label htmlFor={timeId}>
              <FormattedMessage
                id="codexSecurity.workbench.scans.schedule.time.label"
                defaultMessage="Time"
                description="Time-of-day picker label in New Scan. Recurring repository scans run at this time in the selected time zone."
              />
            </label>
          }
          value={
            <WorkbenchInput
              id={timeId}
              type="time"
              value={preset.time}
              onChange={(event) =>
                changePreset({ ...preset, time: event.target.value })
              }
              disabled={disabled}
            />
          }
        />
      ) : (
        <ScanSetupFieldRow
          label={
            <label htmlFor={cronId}>
              <FormattedMessage
                id="codexSecurity.workbench.scans.schedule.cron.label"
                defaultMessage="Cron expression"
                description="Label for a five-field cron expression controlling recurring repository scans in New Scan. Cron syntax is not translated."
              />
            </label>
          }
          value={
            <WorkbenchInput
              id={cronId}
              value={cron}
              onChange={(event) => onCronChange(event.target.value)}
              disabled={disabled}
              className="font-mono"
            />
          }
          valueDescription={
            <p className="df-scan-field-description">
              <FormattedMessage
                id="codexSecurity.workbench.scans.schedule.cron.help"
                defaultMessage="Minute, hour, day of month, month, day of week. For example, 0 9 * * * runs daily at 09:00 in the selected time zone."
                description="Helper for the cron field in New Scan. Preserve the literal five-field cron example; it means daily at nine in the morning."
              />
            </p>
          }
        />
      )}
      <ScanSetupFieldRow
        label={timezoneLabel}
        value={
          <Select
            value={timezone}
            onChange={(option) => onTimezoneChange(option.value)}
            disabled={disabled}
            block
            pill={false}
            searchable
            triggerClassName={`${workbenchStyles.selectControl} [&>input]:w-0 [&>input]:min-w-0 [&>input]:flex-1`}
            endAdornment={<WorkbenchIcon name="chevronDown" />}
            aria-label={timezoneLabel}
            options={[...new Set(["UTC", timezone, ...timezones])].map(
              (zone) => ({ value: zone, label: zone }),
            )}
            searchPlaceholder={intl.formatMessage({
              id: "codexSecurity.workbench.scans.schedule.timezone.search.placeholder",
              defaultMessage: "Search time zones",
              description:
                "Search placeholder in the New Scan time zone dropdown. Users search IANA identifiers such as America/Los_Angeles or UTC.",
            })}
            searchEmptyMessage={
              <FormattedMessage
                id="codexSecurity.workbench.scans.schedule.timezone.search.empty"
                defaultMessage="No matching time zones"
                description="Empty search result in the New Scan time zone dropdown. The user can edit their search to find another IANA time zone."
              />
            }
          />
        }
      />
    </div>
  );
}
