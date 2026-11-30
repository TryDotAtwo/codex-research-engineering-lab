// Keep the operations workspace visually consistent without changing the
// presentation of older Aardvark or shared/core surfaces.
export const workbenchStyles = {
  tabList: "flex min-w-0 gap-0.5 overflow-x-auto",
  navigationTab:
    "text-token-text-tertiary hover:bg-token-bg-tertiary aria-[current=page]:bg-token-bg-tertiary aria-[current=page]:text-(--color-text-primary) inline-flex h-9 shrink-0 items-center rounded-full px-[calc(var(--control-gutter-sm)*var(--control-gutter-pill-scaling))] text-sm leading-none font-normal whitespace-nowrap focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--color-ring)",
  collectionPage: "df-collection-page",
  detailPage: "flex w-full flex-col gap-8 pb-12",
  sectionTitle: "text-token-text-primary text-sm font-medium",
  description: "text-token-text-secondary text-sm",
  card: "border-token-border-light bg-token-bg-primary rounded-2xl border",
  table: "df-collection-table",
  scanValue: "inline-flex min-w-0 max-w-full items-center gap-1 wrap-anywhere",
  tableRow: "h-[60px]",
  tableCell: "flex min-h-[68px] min-w-0 items-center py-2.5",
  control: "df-control max-w-full",
  selectControl:
    "df-control interactive-button-secondary interactive-outline-secondary border-token-border-medium bg-token-bg-primary min-w-0 max-w-full gap-2 px-3 [&>span:first-child]:truncate [&>span:last-child]:shrink-0",
  link: "text-token-text-accent underline-offset-2 hover:underline",
  tableLink: "text-token-text-primary underline-offset-2 hover:underline",
  tableSecondaryValue: "text-token-text-secondary whitespace-nowrap",
  tableIdentifierValue:
    "text-token-text-secondary font-mono text-xs tracking-tight",
  metadataLabel: "text-token-text-secondary text-xs leading-4",
  metadataValue: "text-token-text-primary text-sm",
  metadataGrid: "grid gap-x-8 gap-y-5 sm:grid-cols-2",
};

// Panel selectors share the navigation tabs' appearance while the DS keeps
// keyboard selection and disabled-option behavior.
export const workbenchTabProps = {
  size: "lg",
  gutterSize: "sm",
  variant: "ghost",
  pill: true,
  className:
    "w-fit max-w-full shrink-0 text-sm font-normal [--segmented-control-gutter:0px]",
} as const;
