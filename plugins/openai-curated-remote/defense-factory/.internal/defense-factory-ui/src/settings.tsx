import { FormattedMessage, useIntl } from "react-intl";
import { Navigate, Route, Routes, useLocation } from "react-router";

import { useCloud } from "./app-context";
import { canManageNotifications } from "./workspace-notifications/notification-data";
import { NotificationsPage } from "./workspace-notifications/notifications-page";
import { AppLink } from "./link";
import {
  canOpenReportImports,
  PrivateImportScope,
} from "./private-import-scope";
import { ReportIntegrations } from "./report-integrations";
import { SeverityRubric } from "./severity-rubric";
import { SecurityBillingNotice } from "./security-billing-notice";
import { workbenchStyles } from "./workbench/styles";

export function Settings() {
  const intl = useIntl();
  const location = useLocation();
  const cloud = useCloud();
  const notifications = canManageNotifications(cloud);
  const sections = [];
  if (cloud.prioritizationEnabled)
    sections.push({
      path: "/app-settings/severity",
      label: (
        <FormattedMessage
          id="defenseFactory.settings.severity"
          defaultMessage="Severity"
          description="Settings tab for workspace security finding severity guidance."
        />
      ),
    });
  if (notifications)
    sections.push({
      path: "/app-settings/notifications",
      label: (
        <FormattedMessage
          id="codexSecurity.notifications.title"
          defaultMessage="Notifications"
          description="Workspace notification settings heading."
        />
      ),
    });
  const integrations = canOpenReportImports(cloud);
  if (integrations)
    sections.push({
      path: "/app-settings/integrations",
      label: (
        <FormattedMessage
          id="defenseFactory.integrations.title"
          defaultMessage="Integrations"
        />
      ),
    });
  const defaultSection = sections[0];
  if (!defaultSection) {
    return (
      <Navigate
        replace
        to={{ pathname: "/overview", search: location.search }}
      />
    );
  }
  return (
    <div className="df-settings-page flex w-full min-w-0 flex-col gap-6 pb-6 md:pb-8">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <h1 className="heading-lg">
          <FormattedMessage
            id="defenseFactory.settings.title"
            defaultMessage="Settings"
            description="Heading for Codex Security workspace settings."
          />
        </h1>
        <SecurityBillingNotice key={cloud.accountId} />
      </header>
      <nav
        className={workbenchStyles.tabList}
        aria-label={intl.formatMessage({
          id: "defenseFactory.settings.sections",
          defaultMessage: "Settings sections",
          description: "Navigation between Codex Security settings pages.",
        })}
      >
        {sections.map(({ path, label }) => (
          <AppLink
            key={path}
            to={{ pathname: path, search: location.search }}
            className={workbenchStyles.navigationTab}
            aria-current={
              location.pathname.replace(/\/$/, "") === path ? "page" : undefined
            }
          >
            {label}
          </AppLink>
        ))}
      </nav>
      <Routes>
        {integrations && (
          <Route
            path="integrations"
            element={
              <PrivateImportScope>
                {(scope) => <ReportIntegrations scope={scope} />}
              </PrivateImportScope>
            }
          />
        )}
        {cloud.prioritizationEnabled && (
          <Route path="severity" element={<SeverityRubric />} />
        )}
        {notifications && (
          <Route path="notifications" element={<NotificationsPage />} />
        )}
        <Route
          path="*"
          element={
            <Navigate
              replace
              to={{
                pathname: defaultSection.path,
                search: location.search,
              }}
            />
          }
        />
      </Routes>
    </div>
  );
}
