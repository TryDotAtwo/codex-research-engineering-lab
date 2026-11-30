import type { ReactNode } from "react";
import { defineMessage, type MessageDescriptor } from "react-intl";
import { findingFields, type FindingSortField } from "./findings-fields";
import { workbenchStyles } from "./styles";
import {
  WorkbenchResponsiveTable,
  type WorkbenchTableField,
} from "./responsive-table";

// Severity leads on wide screens; the finding title anchors compact rows.
const defaultColumns = [
  "severity",
  "finding",
  "owner",
  "sources",
  "status",
  "detected",
] as const;
export type FindingsDataColumnId = (typeof defaultColumns)[number];
export type FindingsColumnId = FindingsDataColumnId | "selection" | "fix";

export function FindingsResultsTable({
  selectable = false,
  showFix = false,
  activeSortField,
  sortDirection,
  onSort,
  mobileHeader = true,
  children,
  compact = false,
  dateLabel,
  columns = defaultColumns,
}: {
  selectable?: boolean;
  showFix?: boolean;
  activeSortField?: FindingSortField;
  sortDirection?: "asc" | "desc";
  onSort?: (field: FindingSortField) => void;
  compact?: boolean;
  mobileHeader?: boolean;
  dateLabel?: MessageDescriptor;
  columns?: readonly FindingsDataColumnId[];
  children: (layout: {
    columnCount: number;
    renderCells: (values: Record<FindingsColumnId, ReactNode>) => ReactNode;
  }) => ReactNode;
}) {
  const fields: WorkbenchTableField<FindingsColumnId, FindingSortField>[] =
    columns.map((id) => {
      const field = findingFields.find((item) => item.id === id)!;
      return {
        id,
        label: id === "detected" && dateLabel ? dateLabel : field.label,
        sort: field.sort,
        columnClassName: `df-findings-column-${id}`,
        headerClassName: "px-4 py-3",
        cellClassName: `df-findings-cell ${workbenchStyles.tableCell}`,
        // Scan details omit the wide date column, but compact rows retain it.
        hideOnWide: compact && id === "detected",
      };
    });
  if (showFix) {
    fields.push({
      id: "fix",
      label: defineMessage({
        id: "codexSecurity.workbench.findings.table.column.fix",
        defaultMessage: "Fix",
        description: "Action to open the fix for a finding.",
      }),
      hiddenLabel: true,
      sort: null,
      columnClassName: "df-findings-column-fix",
      cellClassName: `df-findings-cell ${workbenchStyles.tableCell}`,
      headerClassName: "px-4 py-3",
    });
  }
  if (selectable) {
    fields.unshift({
      id: "selection",
      label: defineMessage({
        id: "defenseFactory.bulkFix.selectionColumn",
        defaultMessage: "Select findings",
        description: "Accessible heading for the finding selection checkboxes.",
      }),
      hiddenLabel: true,
      sort: null,
      alwaysVisible: true,
      columnClassName: "df-findings-column-selection",
      cellClassName: `df-findings-cell ${workbenchStyles.tableCell}`,
      headerClassName: "px-4 py-3",
    });
  }
  return (
    <WorkbenchResponsiveTable
      fields={fields}
      primaryField="finding"
      minWidth={768}
      mobileCards
      mobileHeader={mobileHeader}
      mobileLeadingField="severity"
      activeSortField={activeSortField}
      sortDirection={sortDirection}
      onSort={onSort}
    >
      {children}
    </WorkbenchResponsiveTable>
  );
}
