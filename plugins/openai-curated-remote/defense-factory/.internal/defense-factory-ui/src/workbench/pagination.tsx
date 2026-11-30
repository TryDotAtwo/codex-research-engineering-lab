import { Button } from "@oai/ds/ui/button";
import { Select } from "@oai/ds/ui/select";
import { useId } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { ALLOWED_PAGE_SIZES } from "./findings-pagination";
import { WorkbenchIcon } from "./icons";

export function WorkbenchPageSizeSelect({
  limit,
  onChange,
}: {
  limit: number;
  onChange: (value: string) => void;
}) {
  const intl = useIntl();
  const id = useId();
  const labelId = `${id}-label`;
  return (
    <>
      <label
        id={labelId}
        htmlFor={id}
        className="df-findings-page-size-label whitespace-nowrap"
      >
        <FormattedMessage
          id="codexSecurity.workbench.findings.table.pagination.page_size"
          defaultMessage="Rows per page"
          description="Short label beside the page-size selector beneath a Codex Security results table. Controls how many rows the server returns per page."
        />
      </label>
      <Select
        id={id}
        aria-labelledby={labelId}
        triggerClassName="df-control df-findings-page-size"
        listMinWidth={100}
        value={String(limit)}
        onChange={({ value }) => onChange(value)}
        options={Array.from(ALLOWED_PAGE_SIZES, (size) => ({
          label: intl.formatNumber(size),
          value: String(size),
        }))}
      />
    </>
  );
}

// Layout adapted from chatgpt/web/src/Pagination.tsx.
// Uses shared design-system buttons for focus treatment and omits the page
// number because cursor history does not establish an absolute page index.
export function WorkbenchPagination({
  busy,
  canGoPrevious,
  canGoNext,
  previousLabel,
  nextLabel,
  onPrevious,
  onNext,
}: {
  busy: boolean;
  canGoPrevious: boolean;
  canGoNext: boolean;
  previousLabel: string;
  nextLabel: string;
  onPrevious: () => void;
  onNext: () => void;
}) {
  return (
    <div
      aria-busy={busy}
      className="df-pagination border-token-border-medium inline-flex items-center rounded-full border text-sm text-token-text-primary"
    >
      <Button
        style={busy ? { cursor: "wait" } : undefined}
        type="button"
        color="primary"
        variant="ghost"
        size="lg"
        iconSize="sm"
        uniform
        pill
        squircle={false}
        aria-label={previousLabel}
        title={previousLabel}
        disabled={busy || !canGoPrevious}
        onClick={onPrevious}
      >
        <WorkbenchIcon name="back" />
      </Button>
      <Button
        style={busy ? { cursor: "wait" } : undefined}
        type="button"
        color="primary"
        variant="ghost"
        size="lg"
        iconSize="sm"
        uniform
        pill
        squircle={false}
        aria-label={nextLabel}
        title={nextLabel}
        disabled={busy || !canGoNext}
        onClick={onNext}
      >
        <WorkbenchIcon name="forward" />
      </Button>
    </div>
  );
}
