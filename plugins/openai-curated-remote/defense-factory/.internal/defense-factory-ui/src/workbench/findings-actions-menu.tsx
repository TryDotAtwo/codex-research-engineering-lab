import { DotsHorizontal } from "@oai/ds/icons/dots-horizontal";
import { Menu } from "@oai/ds/ui/menu";
import { useRef, type ReactNode } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { useLocation, useNavigate } from "react-router";

import { WorkbenchButton } from "./controls";
import { WorkbenchIcon } from "./icons";

export function FindingsActionsMenu({
  reportImport = false,
  open,
  onOpenChange,
  loading,
  children,
}: {
  reportImport?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  loading?: boolean;
  children?: ReactNode;
}) {
  const intl = useIntl();
  const location = useLocation();
  const navigate = useNavigate();
  const trigger = useRef<HTMLButtonElement>(null);
  const pendingReportImport = useRef(false);

  return (
    <Menu
      forceOpen={open}
      onOpen={onOpenChange && (() => onOpenChange(true))}
      onClose={onOpenChange && (() => onOpenChange(false))}
    >
      <Menu.Trigger>
        <WorkbenchButton
          type="button"
          color="outlineSurface"
          size="toolbar"
          uniform
          loading={loading}
          className="df-toolbar-icon"
          ref={trigger}
          aria-label={intl.formatMessage({
            id: "codex.security.workbench.findings.actions.more.label",
            defaultMessage: "More finding actions",
            description: "Accessible label for the Findings actions menu.",
          })}
        >
          <DotsHorizontal className="icon-sm" aria-hidden />
        </WorkbenchButton>
      </Menu.Trigger>
      <Menu.Content
        align="end"
        minWidth={180}
        onCloseAutoFocus={(event) => {
          if (!pendingReportImport.current) return;
          pendingReportImport.current = false;
          event.preventDefault();
          // The drawer captures its return focus when it mounts.
          trigger.current?.focus({ preventScroll: true });
          void navigate("/imports/new", {
            state: { backgroundLocation: location },
          });
        }}
      >
        {reportImport && (
          <Menu.Item
            onSelect={() => {
              pendingReportImport.current = true;
            }}
          >
            <WorkbenchIcon name="import" />
            <FormattedMessage
              id="defenseFactory.reportImport.header"
              defaultMessage="Import"
              description="Open the private scanner report drawer from Findings."
            />
          </Menu.Item>
        )}
        {children}
      </Menu.Content>
    </Menu>
  );
}
