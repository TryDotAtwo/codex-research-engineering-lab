import { DatePicker } from "@oai/ds/ui/date-picker";
import { Modal } from "@oai/ds/ui/modal";
import { useId, useState, type RefObject } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";

import {
  getOverviewApiRange,
  getOverviewPresetRange,
  isOverviewDateRangeTooLong,
  MAX_OVERVIEW_RANGE_DAYS,
  type OverviewDateRange,
} from "../overview-dates";
import { WorkbenchButton as Button } from "./controls";
import { TableFilterRadioGroup } from "./table-filter-menu";
import type {
  FindingsFilters,
  FindingsFiltersChange,
} from "./findings-filter-state";

const messages = defineMessages({
  label: {
    id: "codex.security.workbench.findings.discoveryDate.label",
    defaultMessage: "Discovery date",
    description:
      "Category in the Security Findings filter menu for choosing when findings were discovered.",
  },
  all: {
    id: "codex.security.workbench.findings.discoveryDate.all",
    defaultMessage: "All time",
    description:
      "Discovery date preset in the Security Findings filter menu. Removes both date bounds while keeping other filters.",
  },
  week: {
    id: "codex.security.workbench.findings.discoveryDate.week",
    defaultMessage: "Last 7 days",
    description:
      "Discovery date preset in the Security Findings filter menu. Includes today and the previous six UTC dates.",
  },
  month: {
    id: "codex.security.workbench.findings.discoveryDate.month",
    defaultMessage: "Last 30 days",
    description:
      "Discovery date preset in the Security Findings filter menu. Includes today and the previous 29 UTC dates.",
  },
  custom: {
    id: "codex.security.workbench.findings.discoveryDate.custom",
    defaultMessage: "Custom",
    description:
      "Discovery date option in the Security Findings filter menu. Opens a date-range editor, and labels a range that does not match a preset.",
  },
});

type Preset = "all" | "week" | "month" | "custom";

function selectedPreset(filters: FindingsFilters): Preset {
  if (!filters.discoveredFrom && !filters.discoveredBefore) return "all";
  for (const [preset, days] of [
    ["week", 7],
    ["month", 30],
  ] as const) {
    const range = getOverviewApiRange(getOverviewPresetRange(days));
    if (
      Date.parse(filters.discoveredFrom ?? "") === Date.parse(range.start_at) &&
      Date.parse(filters.discoveredBefore ?? "") === Date.parse(range.end_at)
    )
      return preset;
  }
  return "custom";
}

function dateOnly(value: string | null, fallback: string, exclusive = false) {
  const time = Date.parse(value ?? "");
  return Number.isFinite(time)
    ? new Date(time - (exclusive ? 1 : 0)).toISOString().slice(0, 10)
    : fallback;
}

// The calendar uses local dates. Keep the chosen digits when converting to the
// UTC dates used by the API, rather than shifting the date with the timezone.
function calendarDate(value: string, endOfDay = false) {
  return new Date(`${value}T${endOfDay ? "23:59:59.999" : "00:00:00"}`);
}

function calendarDateString(value: Date) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(
    2,
    "0",
  )}-${String(value.getDate()).padStart(2, "0")}`;
}

export function FindingsDiscoveryBounds({
  filters,
}: {
  filters: FindingsFilters;
}) {
  const intl = useIntl();
  function formatBoundary(value: string) {
    return Number.isFinite(Date.parse(value))
      ? intl.formatDate(value, {
          year: "numeric",
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
          timeZone: "UTC",
        })
      : value;
  }

  return (
    <>
      {filters.discoveredFrom && (
        <div>
          <FormattedMessage
            id="codex.security.workbench.findings.discoveryDate.from"
            defaultMessage="From {date} UTC"
            description="Inclusive lower bound of a custom discovery-date filter in Security Findings. {date} is the localized date and time."
            values={{ date: formatBoundary(filters.discoveredFrom) }}
          />
        </div>
      )}
      {filters.discoveredBefore && (
        <div>
          <FormattedMessage
            id="codex.security.workbench.findings.discoveryDate.before"
            defaultMessage="Before {date} UTC"
            description="Exclusive upper bound of a custom discovery-date filter in Security Findings. {date} is the localized date and time."
            values={{ date: formatBoundary(filters.discoveredBefore) }}
          />
        </div>
      )}
    </>
  );
}

export function useFindingsDiscoveryDate(
  filters: FindingsFilters,
  onFiltersChange: FindingsFiltersChange,
  triggerRef: RefObject<HTMLButtonElement | null>,
) {
  const intl = useIntl();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<OverviewDateRange>(() =>
    getOverviewPresetRange(30),
  );
  const preset = selectedPreset(filters);
  const today = new Date().toISOString().slice(0, 10);
  const reversed = draft.startDate > draft.endDate;
  const tooLong = isOverviewDateRangeTooLong(draft);
  const future = draft.endDate > today;
  const valid = !reversed && !tooLong && !future;

  function applyRange(range?: OverviewDateRange) {
    const query = range ? getOverviewApiRange(range) : undefined;
    onFiltersChange(
      {
        discoveredFrom: query?.start_at ?? null,
        discoveredBefore: query?.end_at ?? null,
      },
      !range,
    );
  }

  function openCustom() {
    const fallback = getOverviewPresetRange(30);
    setDraft({
      startDate: dateOnly(filters.discoveredFrom, fallback.startDate),
      endDate: dateOnly(filters.discoveredBefore, fallback.endDate, true),
    });
    setOpen(true);
  }

  const choices = (
    <TableFilterRadioGroup
      value={preset}
      onChange={(value) => {
        if (value === "all") applyRange();
        if (value === "week") applyRange(getOverviewPresetRange(7));
        if (value === "month") applyRange(getOverviewPresetRange(30));
      }}
      indicatorVariant="checkmark"
      closeOnSelect
      options={[
        ...(["all", "week", "month"] as const).map((value) => ({
          value,
          label: intl.formatMessage(messages[value]),
        })),
        {
          value: "custom",
          onSelect: openCustom,
          label: (
            <div className="min-w-0">
              {intl.formatMessage(messages.custom)}
              {preset === "custom" && (
                <div className="text-token-text-tertiary mt-1 max-w-64 whitespace-normal text-xs">
                  <FindingsDiscoveryBounds filters={filters} />
                </div>
              )}
            </div>
          ),
        },
      ]}
    />
  );

  const dialog = (
    <Modal open={open} onOpenChange={setOpen}>
      <Modal.Content
        portalClassName="df-modal-portal"
        maxWidth={440}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          triggerRef.current?.focus();
        }}
      >
        <Modal.Body>
          <Modal.Title>{intl.formatMessage(messages.label)}</Modal.Title>
          <Modal.Description>
            <FormattedMessage
              id="codex.security.workbench.findings.discoveryDate.help"
              defaultMessage="Choose up to {maxDays, number} days. Both dates are included, in UTC."
              description="Instructions in the custom discovery-date dialog in Security Findings. {maxDays} is the maximum range length."
              values={{ maxDays: MAX_OVERVIEW_RANGE_DAYS }}
            />
          </Modal.Description>
          <div className="mt-5 grid grid-cols-2 gap-3">
            {(["startDate", "endDate"] as const).map((field) => (
              <div key={field} className="flex min-w-0 flex-col gap-1.5">
                <label
                  id={`${id}-${field}-label`}
                  htmlFor={`${id}-${field}`}
                  className="text-token-text-secondary text-sm"
                >
                  {field === "startDate" ? (
                    <FormattedMessage
                      id="codex.security.workbench.findings.discoveryDate.startDate"
                      defaultMessage="Start date"
                      description="Label for the first included UTC date in the custom Security Findings discovery-date dialog."
                    />
                  ) : (
                    <FormattedMessage
                      id="codex.security.workbench.findings.discoveryDate.endDate"
                      defaultMessage="End date"
                      description="Label for the last included UTC date in the custom Security Findings discovery-date dialog."
                    />
                  )}
                </label>
                <DatePicker
                  id={`${id}-${field}`}
                  aria-labelledby={`${id}-${field}-label`}
                  valueType="date"
                  value={calendarDate(draft[field])}
                  max={calendarDate(today, true)}
                  locale={intl.locale}
                  pill={false}
                  block
                  triggerDateFormat="MMM d, yyyy"
                  triggerClassName="df-control"
                  triggerShowIcon={false}
                  onChange={(value) => {
                    if (value)
                      setDraft((current) => ({
                        ...current,
                        [field]: calendarDateString(value),
                      }));
                  }}
                />
              </div>
            ))}
          </div>
          {!valid && (
            <p role="alert" className="text-token-text-danger mt-3 text-sm">
              {reversed ? (
                <FormattedMessage
                  id="codex.security.workbench.findings.discoveryDate.reversed"
                  defaultMessage="End date must be on or after start date."
                  description="Validation error in the Security Findings discovery-date dialog when the start date is after the end date."
                />
              ) : tooLong ? (
                <FormattedMessage
                  id="codex.security.workbench.findings.discoveryDate.tooLong"
                  defaultMessage="Choose a range of {maxDays, number} days or fewer."
                  description="Validation error in the Security Findings discovery-date dialog when the chosen range exceeds {maxDays} days."
                  values={{ maxDays: MAX_OVERVIEW_RANGE_DAYS }}
                />
              ) : (
                <FormattedMessage
                  id="codex.security.workbench.findings.discoveryDate.future"
                  defaultMessage="End date must be today or earlier."
                  description="Validation error in the Security Findings discovery-date dialog when an incoming date range ends in the future."
                />
              )}
            </p>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button color="ghostSecondary" onClick={() => setOpen(false)}>
            <FormattedMessage
              id="codex.security.workbench.findings.discoveryDate.cancel"
              defaultMessage="Cancel"
              description="Dismisses the Security Findings discovery-date dialog without applying changes."
            />
          </Button>
          <Button
            color="primary"
            disabled={!valid}
            onClick={() => {
              applyRange(draft);
              setOpen(false);
            }}
          >
            <FormattedMessage
              id="codex.security.workbench.findings.discoveryDate.apply"
              defaultMessage="Apply"
              description="Applies the custom discovery-date range to Security Findings and closes the dialog."
            />
          </Button>
        </Modal.Footer>
      </Modal.Content>
    </Modal>
  );

  return {
    open,
    choices,
    dialog,
    label: intl.formatMessage(messages.label),
    valueLabel: intl.formatMessage(messages[preset]),
    count: preset === "all" ? 0 : 1,
  };
}
