import { ChevronLeft } from "@oai/ds/icons/chevron-left";
import { Filter as FilterIcon } from "@oai/ds/icons/filter";
import { Checkbox } from "@oai/ds/ui/checkbox";
import { Menu } from "@oai/ds/ui/menu";
import { RadioGroup } from "@oai/ds/ui/radio-group";
import { Direction, DropdownMenu } from "radix-ui";
import {
  Fragment,
  type ReactNode,
  type Ref,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { useMediaQuery } from "../hooks/use-media-query";
import { WorkbenchButton as Button } from "./controls";
import { WorkbenchIcon } from "./icons";
import {
  FilterSheetSection,
  TableFilterSheet,
  type TableFilterSection,
} from "./table-filter-sheet";

const countBadgeClassName =
  "bg-[var(--alpha-10)] text-token-text-primary inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-[5px] px-1 text-xs font-medium tabular-nums";

export function TableFilterChoice({
  checked,
  children,
  onCheckedChange,
}: {
  checked: boolean | "indeterminate";
  children: ReactNode;
  onCheckedChange: (checked: boolean) => void;
}) {
  // Preselected options render at rest; only an explicit choice animates its mark.
  const [hasInteracted, setHasInteracted] = useState(false);
  const sheet = useContext(FilterSheetSection);
  if (sheet) {
    return (
      <Checkbox
        checked={checked}
        onCheckedChange={onCheckedChange}
        label={children}
        className="w-full items-center!"
        labelClassName="flex min-h-11 flex-1 items-center"
      />
    );
  }
  return (
    <DropdownMenu.CheckboxItem
      className="df-table-filter-checkbox"
      checked={checked}
      onCheckedChange={(nextChecked) => {
        setHasInteracted(true);
        onCheckedChange(nextChecked);
      }}
      onSelect={(event: Event) => event.preventDefault()}
    >
      {/* The menu item owns focus and selection; the web checkbox supplies its visual. */}
      <span aria-hidden inert>
        <Checkbox
          checked={checked}
          className={
            hasInteracted ? undefined : "df-table-filter-checkbox-initial"
          }
        />
      </span>
      {children}
    </DropdownMenu.CheckboxItem>
  );
}

export function TableFilterRadioGroup<Value extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  indicatorVariant,
  closeOnSelect = false,
  closeSheetOnSelect = false,
}: {
  value: Value;
  options: Array<{ value: Value; label: ReactNode; onSelect?: () => void }>;
  onChange: (value: Value) => void;
  ariaLabel?: string;
  indicatorVariant?: "checkmark";
  closeOnSelect?: boolean;
  closeSheetOnSelect?: boolean;
}) {
  const sheet = useContext(FilterSheetSection);
  if (sheet) {
    return (
      <>
        <RadioGroup
          value={value}
          onChange={(nextValue) => {
            onChange(nextValue);
            if (closeSheetOnSelect) sheet.close();
          }}
          aria-label={ariaLabel ?? sheet.label}
          variant="list"
        >
          {options
            .filter((option) => !option.onSelect)
            .map((option) => (
              <RadioGroup.Item
                key={option.value}
                value={option.value}
                className="min-h-11"
              >
                {option.label}
              </RadioGroup.Item>
            ))}
        </RadioGroup>
        {options
          .filter((option) => option.onSelect)
          .map((option) => (
            <button
              key={option.value}
              type="button"
              aria-current={option.value === value ? true : undefined}
              aria-haspopup="dialog"
              className="border-token-border flex min-h-11 w-full items-center border-t text-start"
              onClick={() => {
                sheet.close();
                option.onSelect?.();
              }}
            >
              {option.label}
            </button>
          ))}
      </>
    );
  }
  return (
    <Menu.RadioGroup value={value} onChange={onChange} aria-label={ariaLabel}>
      {options.map((option) => (
        <Fragment key={option.value}>
          {option.onSelect && <Menu.Separator />}
          <Menu.RadioItem
            value={option.value}
            indicatorVariant={indicatorVariant}
            onSelect={(event) => {
              if (!closeOnSelect) event.preventDefault();
              option.onSelect?.();
            }}
          >
            {option.label}
          </Menu.RadioItem>
        </Fragment>
      ))}
    </Menu.RadioGroup>
  );
}

export function TableFilterSelectAll({
  selectedCount,
  optionCount,
  onCheckedChange,
}: {
  selectedCount: number;
  optionCount: number;
  onCheckedChange: (checked: boolean) => void;
}) {
  const sheet = useContext(FilterSheetSection);
  return (
    <>
      {sheet ? <hr className="border-token-border my-1" /> : <Menu.Separator />}
      <TableFilterChoice
        checked={
          selectedCount === optionCount
            ? true
            : selectedCount > 0
              ? "indeterminate"
              : false
        }
        onCheckedChange={onCheckedChange}
      >
        <FormattedMessage
          id="codex.security.workbench.findings.filters.selectAll.label"
          defaultMessage="Select all"
          description="Checkbox that selects or clears every option in the current filter category."
        />
      </TableFilterChoice>
    </>
  );
}

export function TableFilterMenu({
  ariaLabel,
  mobileSheet = false,
  flat = false,
  activeFilterCount,
  sections,
  onClearFilters,
  triggerRef,
  onCloseAutoFocus,
}: {
  ariaLabel: string;
  mobileSheet?: boolean;
  flat?: boolean;
  activeFilterCount: number;
  sections: TableFilterSection[];
  onClearFilters: () => void;
  triggerRef?: Ref<HTMLButtonElement>;
  onCloseAutoFocus?: (event: Event) => void;
}) {
  const intl = useIntl();
  // On narrow screens drill into one category so long repository lists never
  // push the other categories or Clear filters out of reach.
  const useSubmenus = useMediaQuery("(min-width: 640px)");
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);
  const mobileMenuRef = useRef<HTMLDivElement>(null);
  const activeSection = sections.find(({ id }) => id === activeSectionId);

  useLayoutEffect(() => {
    if (menuOpen && !useSubmenus) {
      mobileMenuRef.current
        ?.querySelector<HTMLElement>('[role="menuitem"]')
        ?.focus({ preventScroll: true });
    }
  }, [activeSectionId, menuOpen, useSubmenus]);

  const trigger = (
    <Button
      ref={triggerRef}
      type="button"
      color="outlineSurface"
      size="toolbar"
      aria-label={ariaLabel}
      className="df-toolbar-filter"
    >
      <FilterIcon className="icon-sm" aria-hidden />
      <span className="df-toolbar-filter-label">
        <FormattedMessage
          id="codex.security.workbench.filters.button.label"
          defaultMessage="Filters"
          description="Short button label that opens Security table filters."
        />
      </span>
      {activeFilterCount > 0 ? (
        <span
          aria-hidden
          className={`df-toolbar-filter-count ${countBadgeClassName}`}
        >
          {intl.formatNumber(activeFilterCount)}
        </span>
      ) : null}
    </Button>
  );
  if (mobileSheet && !useSubmenus) {
    return (
      <TableFilterSheet
        trigger={trigger}
        sections={sections}
        onClearFilters={onClearFilters}
        onCloseAutoFocus={onCloseAutoFocus}
      />
    );
  }

  return (
    <Direction.Provider dir={flat ? "ltr" : "rtl"}>
      <Menu
        onOpen={() => setMenuOpen(true)}
        onClose={() => {
          setMenuOpen(false);
          setActiveSectionId(null);
        }}
      >
        <Menu.Trigger>{trigger}</Menu.Trigger>
        <Menu.Content
          onCloseAutoFocus={onCloseAutoFocus}
          align={flat ? "end" : "start"}
          minWidth={240}
          className={
            flat || useSubmenus
              ? "df-table-filter-menu"
              : "df-table-filter-menu df-table-filter-menu-mobile"
          }
        >
          {flat ? (
            sections.map(({ id, choices }) => (
              <Fragment key={id}>{choices}</Fragment>
            ))
          ) : useSubmenus ? (
            sections.map((section) => (
              <Menu.Sub key={section.id}>
                <Menu.SubTrigger className="df-table-filter-subtrigger">
                  <span className="df-table-filter-subtrigger-label">
                    <span className="min-w-0 flex-1 truncate">
                      {section.label}
                    </span>
                    {section.valueLabel ? (
                      <span className="text-token-text-tertiary shrink-0 text-xs">
                        {section.valueLabel}
                      </span>
                    ) : section.count > 0 ? (
                      <span className={countBadgeClassName}>
                        {section.count}
                      </span>
                    ) : null}
                  </span>
                </Menu.SubTrigger>
                <Menu.SubContent minWidth={220} maxHeight={400} sideOffset={12}>
                  <div className="df-table-filter-options" dir="ltr">
                    {section.choices}
                  </div>
                </Menu.SubContent>
              </Menu.Sub>
            ))
          ) : (
            <div
              ref={mobileMenuRef}
              className="df-table-filter-mobile-section"
              dir="ltr"
            >
              {activeSection ? (
                <>
                  <Menu.Item
                    className="df-table-filter-category"
                    onSelect={(event) => {
                      event.preventDefault();
                      setActiveSectionId(null);
                    }}
                  >
                    <ChevronLeft className="icon-sm" aria-hidden />
                    <FormattedMessage
                      id="codex.security.workbench.filters.back"
                      defaultMessage="All filters"
                      description="Back button from a filter category to all filter categories."
                    />
                  </Menu.Item>
                  <Menu.Separator />
                  <div className="text-token-text-secondary px-3 py-2 text-sm font-medium">
                    {activeSection.label}
                  </div>
                  <div className="df-table-filter-mobile-options">
                    {activeSection.choices}
                  </div>
                </>
              ) : (
                sections.map((section) => (
                  <Menu.Item
                    key={section.id}
                    className="df-table-filter-category"
                    onSelect={(event) => {
                      event.preventDefault();
                      setActiveSectionId(section.id);
                    }}
                  >
                    <ChevronLeft className="icon-sm" aria-hidden />
                    <span className="min-w-0 flex-1 truncate">
                      {section.label}
                    </span>
                    {section.valueLabel ? (
                      <span className="text-token-text-tertiary shrink-0 text-xs">
                        {section.valueLabel}
                      </span>
                    ) : section.count > 0 ? (
                      <span className={countBadgeClassName}>
                        {section.count}
                      </span>
                    ) : null}
                  </Menu.Item>
                ))
              )}
            </div>
          )}
          <Menu.Separator />
          <Menu.Item onSelect={onClearFilters}>
            <WorkbenchIcon name="undo" />
            <FormattedMessage
              id="codex.security.workbench.findings.filters.clear"
              defaultMessage="Clear filters"
              description="Button that removes visible Security finding filters."
            />
          </Menu.Item>
        </Menu.Content>
      </Menu>
    </Direction.Provider>
  );
}
