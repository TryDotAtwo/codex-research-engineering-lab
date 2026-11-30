import clsx from "clsx";
import { Menu } from "@oai/ds/ui/menu";
import type { ReactNode } from "react";
import { FormattedMessage, type MessageDescriptor } from "react-intl";

import { useMediaQuery } from "../hooks/use-media-query";
import { PageTableSortHeaderButton } from "./sort-header";
import { WorkbenchButton } from "./controls";
import Table from "./table";

export type WorkbenchTableField<
  FieldId extends string,
  SortField extends string,
> = {
  id: FieldId;
  label: MessageDescriptor;
  sort: SortField | null;
  sortLabel?: MessageDescriptor;
  columnClassName?: string;
  headerClassName: string;
  cellClassName: string;
  hiddenLabel?: boolean;
  alwaysVisible?: boolean;
  hideOnWide?: boolean;
  stackedFullWidth?: boolean;
  showStackedLabel?: boolean;
};

export function WorkbenchTableSortMenu<
  FieldId extends string,
  SortField extends string,
>({
  fields,
  activeSortField,
  sortDirection,
  onSort,
}: {
  fields: readonly WorkbenchTableField<FieldId, SortField>[];
  activeSortField?: SortField;
  sortDirection: "asc" | "desc";
  onSort: (field: SortField) => void;
}) {
  return (
    <Menu>
      <Menu.Trigger>
        <WorkbenchButton color="outlineSurface" size="toolbar">
          <FormattedMessage
            id="codexSecurity.workbench.table.sort"
            defaultMessage="Sort"
            description="Opens sorting options above a mobile collection of Security cards."
          />
        </WorkbenchButton>
      </Menu.Trigger>
      <Menu.Content align="end">
        {fields
          .filter((item) => item.sort)
          .map((item) => (
            <Menu.Item key={item.id} onSelect={() => onSort(item.sort!)}>
              <FormattedMessage {...(item.sortLabel ?? item.label)} />
              {activeSortField === item.sort ? (
                <>
                  <span className="ms-auto" aria-hidden>
                    {sortDirection === "asc" ? "↑" : "↓"}
                  </span>
                  <span className="sr-only">
                    <FormattedMessage
                      id="codexSecurity.workbench.table.sortDirection"
                      defaultMessage="{direction, select, asc {Ascending} other {Descending}}"
                      description="Current direction of the selected sort option in a mobile Security collection."
                      values={{ direction: sortDirection }}
                    />
                  </span>
                </>
              ) : null}
            </Menu.Item>
          ))}
      </Menu.Content>
    </Menu>
  );
}

// Compact rows keep their primary field and action columns visible. Other
// values stack beneath the primary field with accessible labels.
export const WorkbenchResponsiveTable = <
  FieldId extends string,
  SortField extends string,
>({
  fields,
  activeSortField,
  sortDirection = "desc",
  onSort,
  minWidth = 1024,
  primaryField = fields[0]?.id,
  mobileCards = false,
  mobileHeader = true,
  mobilePrimaryField = primaryField,
  mobileLeadingField,
  fixed,
  children,
}: {
  fields: readonly WorkbenchTableField<FieldId, SortField>[];
  activeSortField?: SortField;
  sortDirection?: "asc" | "desc";
  onSort?: (field: SortField) => void;
  minWidth?: number;
  primaryField?: FieldId;
  mobileCards?: boolean;
  mobileHeader?: boolean;
  mobilePrimaryField?: FieldId;
  mobileLeadingField?: FieldId;
  fixed?: boolean;
  children: (layout: {
    columnCount: number;
    renderCells: (values: Record<FieldId, ReactNode>) => ReactNode;
  }) => ReactNode;
}) => {
  "use forget";
  const isWide = useMediaQuery(`(min-width: ${minWidth}px)`);
  const isPhone = useMediaQuery("(max-width: 639px)");
  const showCards = mobileCards && isPhone;
  const hideCardHeader = showCards && !mobileHeader;
  const primary = showCards ? mobilePrimaryField : primaryField;
  const visibleFields = fields.filter((field) =>
    showCards
      ? field.id === primary
      : isWide
        ? !field.hideOnWide
        : field.id === primary || field.alwaysVisible,
  );
  const stackedFields = fields.filter(
    (field) =>
      field.id !== primary &&
      (showCards ? field.id !== mobileLeadingField : !field.alwaysVisible),
  );
  const leadingField = showCards
    ? fields.find((field) => field.id === mobileLeadingField)
    : undefined;

  const renderSortControl = (
    field: WorkbenchTableField<FieldId, SortField>,
  ) => {
    const sort = field.sort;
    if (!sort || !onSort) return null;
    return (
      <PageTableSortHeaderButton
        key={field.id}
        active={activeSortField === sort}
        direction={sortDirection}
        onClick={() => onSort(sort)}
        className="whitespace-nowrap"
      >
        <span aria-hidden={field.sortLabel ? true : undefined}>
          <FormattedMessage {...field.label} />
        </span>
        {field.sortLabel ? (
          <span className="sr-only">
            <FormattedMessage {...field.sortLabel} />
          </span>
        ) : null}
      </PageTableSortHeaderButton>
    );
  };

  const renderCells = (values: Record<FieldId, ReactNode>) =>
    visibleFields.map((field) => (
      <Table.Cell
        key={field.id}
        className={field.columnClassName}
        divClassName={
          showCards
            ? "df-mobile-card-content"
            : isWide || field.id !== primary
              ? field.cellClassName
              : "flex min-w-0 flex-col items-start gap-2 py-4"
        }
      >
        {leadingField ? (
          <dl>
            <dt className="sr-only">
              <FormattedMessage {...leadingField.label} />
            </dt>
            <dd>{values[leadingField.id]}</dd>
          </dl>
        ) : null}
        {values[field.id]}
        {(!isWide || showCards) &&
        field.id === primary &&
        stackedFields.length > 0 ? (
          <dl className="flex w-full flex-wrap items-center gap-x-3 gap-y-2 text-[12px] leading-4">
            {stackedFields.map((item) => (
              <div
                key={item.id}
                data-field={item.id}
                className={
                  item.stackedFullWidth
                    ? "flex w-full min-w-0 items-center gap-2"
                    : "flex min-w-0 items-center gap-2"
                }
              >
                <dt
                  className={
                    item.showStackedLabel
                      ? "text-xs text-token-text-secondary"
                      : "sr-only"
                  }
                >
                  <FormattedMessage {...item.label} />
                </dt>
                <dd className="min-w-0">{values[item.id]}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </Table.Cell>
    ));

  // An overflow wrapper would trap sticky headers instead of following page scroll.
  return (
    <Table.Root
      fixed={fixed ?? !isWide}
      className={showCards ? "df-mobile-cards" : undefined}
    >
      <Table.Header className={hideCardHeader ? "sr-only" : undefined}>
        {visibleFields.map((field) => {
          const isCompactPrimary = !isWide && field.id === primary;
          const sort = field.sort;
          const label = (
            <span className={field.hiddenLabel ? "sr-only" : undefined}>
              <FormattedMessage {...field.label} />
            </span>
          );
          if (hideCardHeader) {
            return <Table.HeaderCell key={field.id}>{label}</Table.HeaderCell>;
          }
          return (
            <Table.HeaderCell
              key={field.id}
              className={clsx(
                field.columnClassName,
                isCompactPrimary
                  ? clsx("py-3 ps-4", !showCards && "pe-4!")
                  : field.headerClassName,
              )}
              ariaSort={
                !showCards && sort
                  ? activeSortField === sort
                    ? sortDirection === "asc"
                      ? "ascending"
                      : "descending"
                    : "none"
                  : undefined
              }
            >
              {showCards && onSort ? (
                <div className="flex items-center justify-between gap-3">
                  {label}
                  <WorkbenchTableSortMenu
                    fields={fields}
                    activeSortField={activeSortField}
                    sortDirection={sortDirection}
                    onSort={onSort}
                  />
                </div>
              ) : isCompactPrimary && onSort ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  {label}
                  <div className="flex flex-wrap items-center gap-3">
                    {fields.map(renderSortControl)}
                  </div>
                </div>
              ) : field.sort && onSort ? (
                renderSortControl(field)
              ) : (
                label
              )}
            </Table.HeaderCell>
          );
        })}
      </Table.Header>
      <Table.Body>
        {children({ columnCount: visibleFields.length, renderCells })}
      </Table.Body>
    </Table.Root>
  );
};
