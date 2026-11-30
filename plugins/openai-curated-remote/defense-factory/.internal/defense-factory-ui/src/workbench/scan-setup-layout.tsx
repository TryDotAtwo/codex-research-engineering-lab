import { getFeatureExtension } from "@defense-factory/features";
import { Modal } from "@oai/ds/ui/modal";
import { RadioGroup } from "@oai/ds/ui/radio-group";
import { createContext, useContext, useState, type ReactNode } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { useLocation, useNavigate } from "react-router";
import { useCloud } from "../app-context";
import { RequestError, RequestRetry } from "../ui";
import { FirstUseSetupHeader } from "../first-use-setup";
import { ScanSetupAlert, ScanSetupAlerts } from "../scan-setup-alerts";

import { WorkbenchButton as Button } from "./controls";
import { WorkbenchIcon } from "./icons";
import { WorkbenchState } from "./layout";
import { scanTypeDescriptions } from "./scan-types";
import { scanBackgroundLocation } from "./scan-setup-navigation";

export type ScanOnboardingMode = boolean | "welcome";

const ScanDialogContext = createContext<{
  onClose: () => void;
  busy: boolean;
  onboarding: ScanOnboardingMode;
}>({
  onClose: () => {},
  busy: false,
  onboarding: false,
});

export function ScanSetupPage({
  children,
  busy = false,
  editSchedule = false,
  onboarding = false,
  onboardingStep = 1,
  onSkip,
  onDiscard,
}: {
  children: ReactNode;
  busy?: boolean;
  editSchedule?: boolean;
  onboarding?: ScanOnboardingMode;
  onboardingStep?: number;
  onSkip?: () => void;
  onDiscard?: () => void;
}) {
  const intl = useIntl();
  const cloud = useCloud();
  const location = useLocation();
  const navigate = useNavigate();
  const background = scanBackgroundLocation(
    location.pathname,
    location.state,
    getFeatureExtension(cloud).collectionForPath,
  );
  const [returnFocusTo] = useState(() => document.activeElement);
  const close = () => {
    if (busy) return;
    onDiscard?.();
    if (onboarding) {
      onSkip?.();
      return;
    }
    if (background) {
      void navigate(-1);
    } else {
      void navigate(editSchedule ? "/repositories" : "/scans", {
        replace: true,
      });
    }
  };

  if (onboarding)
    return (
      <ScanDialogContext.Provider value={{ onClose: close, busy, onboarding }}>
        <section
          className={
            onboarding === "welcome"
              ? "df-first-use-setup"
              : "mx-auto flex w-full max-w-3xl flex-col gap-6 px-6 py-12"
          }
        >
          {onboarding === "welcome" ? (
            <FirstUseSetupHeader
              key={onboardingStep === 1 ? "connect" : "configure"}
              greeting={
                <FormattedMessage
                  id="security.firstScan.scanGreeting"
                  defaultMessage="Run a repository scan"
                  description="First-use scan setup eyebrow."
                />
              }
              title={
                onboardingStep === 1 ? (
                  <FormattedMessage
                    id="security.firstScan.connectTitle"
                    defaultMessage="Connect GitHub"
                    description="First scan connection heading."
                  />
                ) : (
                  <FormattedMessage
                    id="security.firstScan.configureTitle"
                    defaultMessage="Configure your scan"
                    description="Heading for one-time repository scan setup."
                  />
                )
              }
              description={
                onboardingStep === 1 ? (
                  <FormattedMessage
                    id="security.firstScan.connectHelp"
                    defaultMessage="Connect a GitHub organization to choose a repository to scan."
                    description="Explains the GitHub authorization step before a first scan."
                  />
                ) : (
                  <FormattedMessage
                    id="security.firstScan.configureHelp"
                    defaultMessage="Choose a repository and scope for a one-time scan."
                    description="Introduce the guided manual scan form."
                  />
                )
              }
            />
          ) : (
            <>
              <div>
                <h1 className="heading-xl">
                  <FormattedMessage
                    id="security.onboarding.setup.title"
                    defaultMessage="Let’s set up your first scan"
                    description="First scan onboarding heading"
                  />
                </h1>
                <p className="mt-3 text-secondary">
                  <FormattedMessage
                    id="security.onboarding.setup.stepHelp"
                    defaultMessage="{step, select, 1 {Connect GitHub to choose a repository for your first scan.} 2 {Choose a repository to see its available scan settings.} other {Review your settings, then start the scan.}}"
                    description="Instructions for the active step of first-scan setup."
                    values={{ step: String(onboardingStep) }}
                  />
                </p>
              </div>
              <ol className="flex flex-wrap gap-x-6 gap-y-3 text-sm">
                {[
                  <FormattedMessage
                    key="connect"
                    id="security.onboarding.setup.connect"
                    defaultMessage="Connect GitHub"
                    description="First setup step"
                  />,
                  <FormattedMessage
                    key="repository"
                    id="security.onboarding.setup.repository"
                    defaultMessage="Choose repository"
                    description="Second setup step"
                  />,
                  <FormattedMessage
                    key="scan"
                    id="security.onboarding.setup.scan"
                    defaultMessage="Define scan"
                    description="Third setup step"
                  />,
                ].map((label, index) => (
                  <li
                    key={index}
                    aria-current={
                      onboardingStep === index + 1 ? "step" : undefined
                    }
                    className="flex items-center gap-2 text-secondary aria-[current=step]:text-default"
                  >
                    <span className="flex size-6 items-center justify-center rounded-full border border-default">
                      {index + 1}
                    </span>
                    {label}
                  </li>
                ))}
              </ol>
            </>
          )}
          {children}
        </section>
      </ScanDialogContext.Provider>
    );
  return (
    <ScanDialogContext.Provider value={{ onClose: close, busy, onboarding }}>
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
            if (
              background &&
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
                {editSchedule ? (
                  <FormattedMessage
                    id="codexSecurity.scans.editSchedule.title"
                    defaultMessage="Edit scan"
                    description="Drawer title when editing a scheduled repository scan."
                  />
                ) : (
                  <FormattedMessage
                    id="codexSecurity.workbench.scans.launch.title"
                    defaultMessage="New Scan"
                    description="Title of the drawer for configuring a new security scan."
                  />
                )}
              </Modal.Title>
              <Modal.Description>
                {editSchedule ? (
                  <FormattedMessage
                    id="codexSecurity.scans.editSchedule.description"
                    defaultMessage="Update this repository’s scheduled scan."
                    description="Description of the scheduled scan edit drawer."
                  />
                ) : (
                  <FormattedMessage
                    id="codexSecurity.workbench.scans.launch.description"
                    defaultMessage="Choose a repository and how Daybreak should scan it."
                    description="Introduction to the New Scan panel where users choose a repository and scan settings."
                  />
                )}
              </Modal.Description>
            </div>
            <Button
              color="ghost"
              size="iconCircle"
              disabled={busy}
              onClick={close}
              aria-label={intl.formatMessage({
                id: "codexSecurity.workbench.scans.launch.close",
                defaultMessage: "Close scan setup",
                description:
                  "Dismiss the new scan dialog without starting a scan.",
              })}
            >
              <WorkbenchIcon name="close" />
            </Button>
          </div>
          {children}
        </Modal.Content>
      </Modal>
    </ScanDialogContext.Provider>
  );
}

export function ScanSetupForm({
  children,
  footer,
  modelSettings,
}: {
  children: ReactNode;
  footer?: ReactNode;
  modelSettings?: ReactNode;
}) {
  const { onClose, busy, onboarding } = useContext(ScanDialogContext);
  const guided = onboarding === "welcome";
  const Body = onboarding ? "div" : Modal.Body;
  const Footer = onboarding ? "div" : Modal.Footer;
  const actions = (
    <>
      <Button color="outlineSurface" disabled={busy} onClick={onClose}>
        {guided ? (
          <FormattedMessage
            id="security.firstScan.back"
            defaultMessage="Back"
            description="Return to the first-use choices."
          />
        ) : onboarding ? (
          <FormattedMessage
            id="security.onboarding.setup.skip"
            defaultMessage="Set up later"
            description="Defer first-scan setup without starting a scan."
          />
        ) : (
          <FormattedMessage
            id="codexSecurity.workbench.scans.launch.cancel"
            defaultMessage="Cancel"
            description="Close the scan setup dialog without starting a scan."
          />
        )}
      </Button>
      {footer}
    </>
  );
  return (
    <ScanSetupAlerts enabled={!onboarding}>
      {(alerts) => (
        <div className={guided ? "df-scan-form df-first-use-form" : "df-scan-form"}>
          <Body className="df-scan-body">{children}</Body>
          {alerts}
          <Footer className="df-scan-footer">
            {modelSettings && (
              <div className="df-scan-footer-model">{modelSettings}</div>
            )}
            {onboarding ? (
              actions
            ) : (
              <div className="df-scan-footer-actions">{actions}</div>
            )}
          </Footer>
        </div>
      )}
    </ScanSetupAlerts>
  );
}

export function ScanSetupFieldRow({
  label,
  description,
  value,
  valueDescription,
  align,
}: {
  label: ReactNode;
  description?: ReactNode;
  value: ReactNode;
  valueDescription?: ReactNode;
  align?: "start";
}) {
  return (
    <div className="df-scan-field" data-align={align}>
      <div className="df-scan-field-label">
        {label}
        {description ? (
          <p className="df-scan-field-description">{description}</p>
        ) : null}
      </div>
      <div className="df-scan-field-value">{value}</div>
      {valueDescription ? (
        <div className="min-w-0 min-[601px]:col-start-2">
          {valueDescription}
        </div>
      ) : null}
    </div>
  );
}

export type ScanSetupScope = "diff" | "full-commit";

export function ScanSetupChoice({
  value,
  label,
  description,
  disabled = false,
}: {
  value: string;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <RadioGroup.Item value={value} disabled={disabled}>
      <span className="df-scan-scope-option">
        <span>{label}</span>
        {description && (
          <span className="df-scan-scope-description">{description}</span>
        )}
      </span>
    </RadioGroup.Item>
  );
}

export type ScanMethod = ScanSetupScope | "scheduled";

export function ScanMethodFields({
  method,
  monitoringSettings,
  schedulingEnabled,
  disabled,
  onChange,
}: {
  method: ScanMethod;
  monitoringSettings?: ReactNode;
  schedulingEnabled: boolean;
  disabled: boolean;
  onChange: (method: ScanMethod) => void;
}) {
  const intl = useIntl();
  const label = intl.formatMessage({
    id: "defenseFactory.scan.method.label",
    defaultMessage: "Scan method",
    description: "Label for choosing how to scan the repository in New Scan.",
  });
  return (
    <ScanSetupFieldRow
      align="start"
      label={label}
      value={
        <div className="df-scan-scope df-scan-methods puik-root">
          <RadioGroup<ScanMethod>
            value={method}
            onChange={onChange}
            disabled={disabled}
            direction="col"
            aria-label={label}
          >
            <ScanSetupChoice
              value="full-commit"
              label={
                <FormattedMessage
                  id="codexSecurity.workbench.scans.launch.repository"
                  defaultMessage="Repository scan"
                  description="Scope option in New Scan that analyzes the repository default branch, either immediately or on a schedule. The other option scans new commits continuously."
                />
              }
              description={intl.formatMessage(
                scanTypeDescriptions.repository_scan,
              )}
            />
            <ScanSetupChoice
              value="diff"
              label={
                <FormattedMessage
                  id="codexSecurity.workbench.scans.launch.continuous"
                  defaultMessage="Continuous monitoring"
                  description="Create continuous monitoring that scans new commits as they arrive."
                />
              }
              description={intl.formatMessage(scanTypeDescriptions.commit_scan)}
            />
            {monitoringSettings}
            {schedulingEnabled && (
              <ScanSetupChoice
                value="scheduled"
                label={
                  <FormattedMessage
                    id="defenseFactory.scan.method.scheduled"
                    defaultMessage="Scheduled scan"
                    description="Scan method that creates a recurring repository scan."
                  />
                }
                description={
                  <FormattedMessage
                    id="defenseFactory.scan.method.scheduledDescription"
                    defaultMessage="Set a schedule to run scans across your repository’s default branch"
                    description="Description of the scheduled scan method in New Scan."
                  />
                }
              />
            )}
          </RadioGroup>
        </div>
      }
    />
  );
}

export function ScanSetupNotice({
  children,
  action,
  loading = false,
}: {
  children?: ReactNode;
  action?: ReactNode;
  loading?: boolean;
}) {
  return (
    <div className="my-2">
      <WorkbenchState variant="inline" action={action} loading={loading}>
        {children}
      </WorkbenchState>
    </div>
  );
}

export function ScanSetupRetryNotice({
  children,
  onRetry,
  retrying = false,
  inline = false,
}: {
  children: ReactNode;
  onRetry: () => unknown;
  retrying?: boolean;
  inline?: boolean;
}) {
  const fallback = (
    <RequestError retry={onRetry} retrying={retrying}>
      {children}
    </RequestError>
  );
  return inline ? (
    fallback
  ) : (
    <ScanSetupAlert
      action={<RequestRetry retry={onRetry} retrying={retrying} />}
      fallback={fallback}
    >
      {children}
    </ScanSetupAlert>
  );
}
