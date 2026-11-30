import { Modal } from "@oai/ds/ui/modal";
import { useState, type ReactNode } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import {
  useLocation,
  useMatch,
  useNavigate,
  useNavigationType,
} from "react-router";

import { WorkbenchButton } from "./workbench/controls";
import { WorkbenchIcon } from "./workbench/icons";

export function ReportImportDialog({ children }: { children: ReactNode }) {
  const intl = useIntl();
  const navigate = useNavigate();
  const location = useLocation();
  const activity = useMatch("/imports/activity/:jobId?");
  const navigationType = useNavigationType();
  const [returnFocusTo] = useState(() => document.activeElement);
  const provider = new URLSearchParams(location.search).get("provider");
  const settingsAction =
    location.state?.backgroundLocation?.pathname ===
      "/app-settings/integrations" &&
    (provider === "snyk" || provider === "wiz" || provider === "endor")
      ? `scanner-settings-upload-${provider}`
      : null;
  const close = () => {
    if (navigationType === "PUSH" || location.state?.backgroundLocation) {
      void navigate(-1);
    } else {
      void navigate("/findings", { replace: true });
    }
  };

  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Modal.Content
        maxWidth={480}
        className="df-repository-modal df-scan-modal"
        portalClassName="df-modal-portal df-scan-portal"
        backdrop="fade"
        onCloseAutoFocus={(event) => {
          if (settingsAction) {
            event.preventDefault();
            requestAnimationFrame(() =>
              document
                .getElementById(settingsAction)
                ?.focus({ preventScroll: true }),
            );
            return;
          }
          if (
            returnFocusTo instanceof HTMLElement &&
            returnFocusTo.isConnected
          ) {
            event.preventDefault();
            returnFocusTo.focus({ preventScroll: true });
          }
        }}
      >
        <div className="df-scan-header">
          <div>
            <Modal.Title>
              {activity ? (
                <FormattedMessage
                  id="defenseFactory.activity.recentTitle"
                  defaultMessage="Recent imports"
                />
              ) : provider === "snyk" ||
                provider === "endor" ||
                provider === "wiz" ? (
                <FormattedMessage
                  id="defenseFactory.reportImport.scannerFile"
                  defaultMessage="{name} report file"
                  values={{
                    name: {
                      snyk: "Snyk Open Source",
                      endor: "Endor Labs",
                      wiz: "Wiz",
                    }[provider],
                  }}
                />
              ) : (
                <FormattedMessage
                  id="defenseFactory.reportImport.title"
                  defaultMessage="Import a report"
                  description="Upload scanner evidence into the private imported findings inbox."
                />
              )}
            </Modal.Title>
            <Modal.Description>
              {activity ? (
                <FormattedMessage
                  id="defenseFactory.activity.privateImports"
                  defaultMessage="The original reports and imported findings are private."
                />
              ) : (
                <FormattedMessage
                  id="defenseFactory.reportImport.private"
                  defaultMessage="The original report and imported findings are private. Review your choices before starting the import."
                  description="Distinguish saving private source evidence from assessment and sharing."
                />
              )}
            </Modal.Description>
          </div>
          <WorkbenchButton
            color="ghost"
            size="iconCircle"
            onClick={close}
            aria-label={intl.formatMessage({
              id: "defenseFactory.reportImport.close",
              defaultMessage: "Close import",
              description:
                "Return to Findings while keeping any accepted import job.",
            })}
          >
            <WorkbenchIcon name="close" />
          </WorkbenchButton>
        </div>
        <div className="df-scan-body">{children}</div>
      </Modal.Content>
    </Modal>
  );
}
