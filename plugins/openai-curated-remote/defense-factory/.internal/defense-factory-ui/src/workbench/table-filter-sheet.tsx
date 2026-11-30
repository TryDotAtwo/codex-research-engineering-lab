import { ChevronLeft } from "@oai/ds/icons/chevron-left";
import { ChevronRight } from "@oai/ds/icons/chevron-right";
import { Button } from "@oai/ds/ui/button";
import { Modal } from "@oai/ds/ui/modal";
import {
  createContext,
  type ReactElement,
  type ReactNode,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { FormattedMessage, useIntl } from "react-intl";

export type TableFilterSection = {
  id: string;
  label: string;
  count: number;
  valueLabel?: string;
  choices: ReactNode;
};

export const FilterSheetSection = createContext<{
  label: string;
  close: () => void;
} | null>(null);

export function TableFilterSheet({
  trigger,
  sections,
  onClearFilters,
  onCloseAutoFocus,
}: {
  trigger: ReactElement;
  sections: TableFilterSection[];
  onClearFilters: () => void;
  onCloseAutoFocus?: (event: Event) => void;
}) {
  const intl = useIntl();
  const [open, setOpen] = useState(false);
  const [sectionId, setSectionId] = useState<string | null>(null);
  const active = sections.find((section) => section.id === sectionId);
  const backRef = useRef<HTMLButtonElement>(null);
  const returnId = useRef<string | null>(null);
  const returnButton = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    if (!open) return;
    (sectionId ? backRef : returnButton).current?.focus({ preventScroll: true });
  }, [open, sectionId]);

  function changeOpen(next: boolean) {
    if (next) {
      returnId.current = null;
      setSectionId(null);
    }
    setOpen(next);
  }

  return (
    <Modal open={open} onOpenChange={changeOpen}>
      <Modal.Trigger>{trigger}</Modal.Trigger>
      <Modal.Content
        portalClassName="df-modal-portal"
        onCloseAutoFocus={onCloseAutoFocus}
        aria-describedby={undefined}
      >
        <Modal.Header>
          <div className="flex min-w-0 items-center gap-1">
            {active && (
              <Button
                ref={backRef}
                aria-label={intl.formatMessage({
                  id: "codex.security.workbench.filters.back",
                  defaultMessage: "All filters",
                  description: "Back button from a filter category to all filter categories.",
                })}
                variant="ghost"
                color="primary"
                uniform
                className="min-h-11 min-w-11"
                onClick={() => setSectionId(null)}
              >
                <ChevronLeft aria-hidden className="icon rtl:rotate-180" />
              </Button>
            )}
            <Modal.Title className="truncate">
              {active?.label ?? (
                <FormattedMessage
                  id="codex.security.workbench.filters.button.label"
                  defaultMessage="Filters"
                  description="Short button label that opens Security table filters."
                />
              )}
            </Modal.Title>
          </div>
          <Modal.Close>
            <Button variant="ghost" color="primary" className="min-h-11 shrink-0">
              <FormattedMessage
                id="codex.security.workbench.filters.sheet.done"
                defaultMessage="Done"
                description="Dismiss the mobile filter sheet. Changes are already applied."
              />
            </Button>
          </Modal.Close>
        </Modal.Header>
        <Modal.Body key={active?.id ?? "categories"} className="py-2!">
          {active ? (
            <FilterSheetSection.Provider
              value={{ label: active.label, close: () => setOpen(false) }}
            >
              {active.choices}
            </FilterSheetSection.Provider>
          ) : (
            sections.map((section) => (
              <button
                key={section.id}
                ref={section.id === returnId.current ? returnButton : undefined}
                type="button"
                className="flex min-h-11 w-full items-center gap-3 text-start"
                onClick={() => {
                  returnId.current = section.id;
                  setSectionId(section.id);
                }}
              >
                <span className="min-w-0 flex-1">{section.label}</span>
                <span className="text-token-text-secondary text-sm">
                  {section.valueLabel ??
                    (section.count > 0 ? intl.formatNumber(section.count) : null)}
                </span>
                <ChevronRight
                  aria-hidden
                  className="icon-sm text-token-text-secondary rtl:rotate-180"
                />
              </button>
            ))
          )}
        </Modal.Body>
        {!active && (
          <Modal.Footer className="justify-start!">
            <Modal.Close>
              <Button
                variant="ghost"
                color="primary"
                className="min-h-11"
                onClick={onClearFilters}
              >
                <FormattedMessage
                  id="codex.security.workbench.findings.filters.clear"
                  defaultMessage="Clear filters"
                  description="Button that removes visible Security finding filters."
                />
              </Button>
            </Modal.Close>
          </Modal.Footer>
        )}
      </Modal.Content>
    </Modal>
  );
}
