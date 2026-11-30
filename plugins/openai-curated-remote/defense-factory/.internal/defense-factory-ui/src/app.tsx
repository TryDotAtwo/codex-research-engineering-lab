import { getFeatureExtension } from "@defense-factory/features";
import {
  CanonicalFindingPage,
  RawFindingPage,
} from "./canonical-finding-detail";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useContext, useEffect, useRef, type ReactNode } from "react";
import { FormattedMessage } from "react-intl";
import {
  MemoryRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
  matchPath,
  useLocation,
  useMatch,
  useNavigate,
  useNavigationType,
} from "react-router";

import {
  NavigationErrorContext,
  WelcomeContext,
  useCloud,
} from "./app-context";
import { Settings } from "./settings";
import { BillingOptIn } from "./billing-opt-in";
import {
  LegacyPlanBanner,
  LegacyPlanDetails,
  useBillingPlanAccess,
} from "./billing-plan-access";
import {
  copyText,
  navigate as navigateHost,
  securityClient,
  subscribeToHostContext,
  subscribeToNewScan,
  updatePageChatContext,
} from "./client";
import type { DefenseFactoryBootstrap } from "./contract";
import { GithubConnectionSettings } from "./github-connection-settings";
import { Findings } from "./findings";
import { FixDetailPage } from "./fix-detail";
import { Fixes } from "./fixes";
import { ReportImport, ReportImportContent } from "./report-import";
import { ReportImportDialog } from "./report-import-dialog";
import { RepositoryImportActivity } from "./repository-import-activity";
import { ReportImportActivity } from "./report-import-activity";
import { ImportFindings } from "./import-findings";
import { ImportedFindingsInbox } from "./imported-findings-inbox";
import { ProposedUIContext } from "./validation-preview/preview-context";
import "./validation-preview/proposal.css";
import { PreviewBanner } from "./preview-banner";
import { SecurityBootstrap } from "./security-bootstrap";
import { Onboarding } from "./onboarding";
import { canOpenReportImports } from "./private-import-access";
import { PhpSecurityBanner } from "./php-security-banner";
import { Overview } from "./overview";
import { Repositories } from "./repositories";
import { ArchivedFindings, ScanConfiguration } from "./route-aliases";
import { scanListQueries } from "./scan-list-queries";
import { Scans } from "./scans";
import { Usage } from "./usage";
import { ActionError, RequestRetry } from "./ui";
import { WorkbenchButton as Button, WorkbenchLink } from "./workbench/controls";
import { WorkbenchNavigation } from "./workbench/navigation";
import { scanBackgroundLocation } from "./workbench/scan-setup-navigation";
import { useWorkbenchScrollRestoration } from "./workbench/scroll-restoration";

const ROOT = "/codex/cloud/security";

// Optional presentation override for isolated route previews. Normal sessions use
// the live Usage adapter; access and feature gates remain owned by the app.
type UsageRoutePreview = { usagePage?: ReactNode };

export function App({ usagePage }: UsageRoutePreview = {}) {
  return (
    <SecurityBootstrap className="flex min-h-screen items-center justify-center p-8">
      {(cloud, retry) => (
        <>
          <PreviewBanner preview={cloud.preview} />
          <ProposedUIContext.Provider
            value={
              cloud.access === "allowed" &&
              cloud.identity?.workflowsEnabled === true &&
              cloud.validationPreviewEnabled === true
            }
          >
            <Workspace retrySetup={retry} usagePage={usagePage} />
          </ProposedUIContext.Provider>
        </>
      )}
    </SecurityBootstrap>
  );
}

function Workspace({
  retrySetup,
  usagePage,
}: { retrySetup: () => void } & UsageRoutePreview) {
  const cloud = useCloud();
  // Warm access without blocking the page, including after connection setup
  // refetches bootstrap for a newly connected user.
  useQuery({
    ...scanListQueries(securityClient, cloud).repositories(),
    refetchOnWindowFocus: false,
    enabled:
      cloud.access === "allowed" &&
      cloud.identity?.workflowsEnabled === true &&
      cloud.githubConnected === true,
  });
  const { access } = useBillingPlanAccess();
  if (access === "unsupported") {
    return (
      <div className="mx-auto flex min-h-full max-w-2xl flex-col justify-center gap-4 p-8">
        <LegacyPlanDetails />
        <RequestRetry retry={retrySetup} />
      </div>
    );
  }
  if (cloud.access !== "allowed" || !cloud.identity?.workflowsEnabled)
    return (
      <WorkspaceAccess key={cloud.accountId} cloud={cloud} retry={retrySetup} />
    );
  const initial = pluginPath(cloud.initialPath);
  return (
    <MemoryRouter
      key={JSON.stringify([
        cloud.accountId,
        cloud.identity?.workspaceId,
        cloud.identity?.userId,
      ])}
      initialEntries={[initial]}
    >
      <Workbench usagePage={usagePage} />
    </MemoryRouter>
  );
}

function WorkspaceAccess({
  cloud,
  retry,
}: {
  cloud: DefenseFactoryBootstrap;
  retry: () => unknown;
}) {
  const settingsUrl = new URL("/admin/permissions", cloud.webOrigin);
  settingsUrl.searchParams.set("account_id", cloud.accountId);
  const {
    mutate: copy,
    error: copyError,
    isPending: copying,
    isSuccess: copied,
  } = useMutation({
    mutationFn: () => copyText(settingsUrl.href),
  });
  const requiresSecurityAccess =
    cloud.requiresSecurityAccess && cloud.identity?.workflowsEnabled;
  const requiresCodexCloud =
    cloud.requiresCodexCloud && cloud.identity?.workflowsEnabled;
  const requiresSettings = requiresSecurityAccess || requiresCodexCloud;
  const settings =
    requiresSecurityAccess && requiresCodexCloud ? (
      <FormattedMessage
        id="defenseFactory.plugin.cloudAndSecurity"
        defaultMessage="Codex Cloud and Codex Security"
        description="The two workspace settings needed to open Codex Security"
      />
    ) : requiresSecurityAccess ? (
      "Codex Security"
    ) : (
      "Codex Cloud"
    );
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="heading-lg max-w-lg">
        {requiresSettings ? (
          cloud.isWorkspaceAdmin === false ? (
            <FormattedMessage
              id="defenseFactory.plugin.askAdminEnableSettings"
              defaultMessage="Ask your admin to enable {settings}"
              description="Names the disabled Codex settings a member needs their admin to enable"
              values={{ settings }}
            />
          ) : (
            <FormattedMessage
              id="defenseFactory.plugin.enableSettings"
              defaultMessage="Enable {settings} for your workspace"
              description="Names the disabled Codex settings required to open Security"
              values={{ settings }}
            />
          )
        ) : (
          <FormattedMessage
            id="defenseFactory.plugin.unavailable"
            defaultMessage="Daybreak is not available in this workspace"
            description="The current workspace cannot access Security workflows"
          />
        )}
      </h1>
      {requiresSettings && (
        <p className="max-w-lg text-secondary">
          {cloud.isWorkspaceAdmin ? (
            <FormattedMessage
              id="defenseFactory.plugin.enableSettingsDescription"
              defaultMessage="You can enable {settings} in workspace settings."
              description="Where workspace admins can enable the required Codex settings"
              values={{ settings }}
            />
          ) : (
            <FormattedMessage
              id="defenseFactory.plugin.askAdminEnableSettingsDescription"
              defaultMessage="A workspace admin can enable your access to {settings} in workspace settings."
              description="Who can enable the required Codex settings"
              values={{ settings }}
            />
          )}
        </p>
      )}
      {requiresSettings &&
        (cloud.isWorkspaceAdmin ? (
          <WorkbenchLink href={settingsUrl.href}>
            <FormattedMessage
              id="defenseFactory.plugin.openSettings"
              defaultMessage="Open settings"
              description="Open the workspace permission settings"
            />
          </WorkbenchLink>
        ) : (
          <ActionError
            error={copyError}
            message={
              <FormattedMessage
                id="defenseFactory.plugin.copySettingsError"
                defaultMessage="Couldn’t copy the link. Try again."
                description="Copying the workspace settings link failed"
              />
            }
          >
            <Button onClick={() => copy()} loading={copying} disabled={copying}>
              {copied ? (
                <FormattedMessage
                  id="defenseFactory.plugin.settingsLinkCopied"
                  defaultMessage="Copied"
                  description="The workspace settings link was copied"
                />
              ) : (
                <FormattedMessage
                  id="defenseFactory.plugin.copySettingsLink"
                  defaultMessage="Copy link"
                  description="Copy a settings link to share with a workspace admin"
                />
              )}
            </Button>
          </ActionError>
        ))}
      <RequestRetry retry={retry} />
    </div>
  );
}

function GithubConnectionSetup({ compact }: { compact: boolean }) {
  return (
    <div
      className={
        compact
          ? "flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-sm text-token-text-secondary"
          : "flex min-h-full flex-col items-center justify-center gap-4 p-8"
      }
    >
      {compact ? (
        <p>
          <FormattedMessage
            id="defenseFactory.scans.connectGithubHint"
            defaultMessage="Connect GitHub to see repository scans."
          />
        </p>
      ) : (
        <>
          <h1 className="heading-lg text-center">
            <FormattedMessage
              id="defenseFactory.plugin.githubSetupTitle"
              defaultMessage="Connect GitHub to get started"
              description="Setup required before loading Codex Security Cloud repository data"
            />
          </h1>
          <p className="max-w-lg text-center text-secondary">
            <FormattedMessage
              id="defenseFactory.plugin.githubSetupDescription"
              defaultMessage="Connect GitHub in this workspace to view GitHub repositories and their scan results. A connection in another workspace won't apply here."
              description="Explain why Codex Security Cloud cannot load repository data"
            />
          </p>
        </>
      )}
      <GithubConnectionSettings compact={compact} />
    </div>
  );
}

let pageChatContextRevision = 0;
let lastPageChatContextWrite = Promise.resolve();

function queuePageChatContext(text: string | null): void {
  const revision = ++pageChatContextRevision;
  // The host replaces one context across routes, including Workbench remounts.
  lastPageChatContextWrite = lastPageChatContextWrite
    .then(async () => {
      if (revision === pageChatContextRevision)
        await updatePageChatContext(text);
    })
    .catch(() => {});
}

function Workbench({ usagePage }: UsageRoutePreview) {
  const cloud = useCloud();
  const location = useLocation();
  // The read-only card route refers to the same fix for the finding tools.
  const fixChatPage = location.pathname.replace(
    /^(\/fixes\/acf_[0-9a-f]{32})\/review\/?$/,
    "$1",
  );
  const fixChatPath =
    cloud.findingChatEnabled &&
    /^\/(?:findings|canonical-findings|fixes)\/acf_[0-9a-f]{32}\/?$/.test(
      fixChatPage,
    ) &&
    !new URLSearchParams(location.search).has("membership_id")
      ? fixChatPage + location.search
      : null;
  useEffect(() => {
    if (fixChatPath === null) return;
    const context =
      "Call the saved change a fix in replies. The API returns it in the patch field. " +
      "When discussing this page’s fix, including whether it exists, its status, or requested edits, call defense_factory_finding_fix_get with " +
      JSON.stringify({ page_path: fixChatPath }) +
      ". Use tool search if needed. Answer from the returned patch and recorded checks. " +
      "A successful read with a null patch means no fix has been saved yet. " +
      "When the user requests a first fix, call defense_factory_finding_fix with this page_path and action=propose. " +
      "For a question about the current fix, if latest_patch_id names a newer revision than patch.id, read that revision before answering. " +
      "Show each finding’s saved fix once per conversation with defense_factory_finding_fix_show, using the same page_path and patch.id as patch_id, even while queued. Answer follow-ups in text unless the user asks to see the card again. If the tool is unavailable, answer in text. " +
      "Fix preparation runs in the background and can take more than ten minutes. For a queued or running fix, reply with just its current state, such as “Your fix is being prepared.” The live card tracks progress. Leave timing and troubleshooting out of routine updates. End the turn unless the user asks you to keep checking. " +
      "If the latest fix failed, offer to try again with a new revision. Follow regenerate_instructions when the user asks to retry or accepts the offer. If those instructions are unavailable, point them to Regenerate on the fix page. " +
      "For requested edits, follow edit_instructions only if the tool returns them. Otherwise explain that editing is unavailable.";
    queuePageChatContext(context);
    return () => queuePageChatContext(null);
  }, [fixChatPath]);
  const backgroundLocation = scanBackgroundLocation(
    location.pathname,
    location.state,
    getFeatureExtension(cloud).collectionForPath,
  );
  const welcomeBackground =
    backgroundLocation && matchPath("/welcome", backgroundLocation.pathname)
      ? backgroundLocation
      : undefined;
  const scanBackground =
    backgroundLocation ??
    (location.pathname === "/scans/new" &&
    !new URLSearchParams(location.search).get("edit_schedule")
      ? "/scans"
      : location.pathname === "/imports/new"
        ? "/findings"
        : null);
  const contentRef = useWorkbenchScrollRestoration(
    backgroundLocation ?? location,
  );
  const navigate = useNavigate();
  const navigationType = useNavigationType();
  const {
    mutate: syncNavigation,
    mutateAsync: retryNavigation,
    reset: resetNavigation,
    error: navigationError,
    isPending: navigationPending,
  } = useMutation({ mutationFn: navigateHost });
  const syncedPath = useRef(`${location.pathname}${location.search}`);
  const visitedRouteState = useRef(new Map<string, unknown>());
  useEffect(() => {
    // Browser Back/Forward arrives as a host URL activation, not a MemoryRouter
    // POP. Keep visited routes' state within this workspace so those activations
    // can restore collection return context. A new workspace or reload starts empty.
    if (backgroundLocation) return;
    const path = `${location.pathname}${location.search}`;
    const states = visitedRouteState.current;
    states.delete(path);
    states.set(path, location.state);
    if (states.size > 100) {
      const oldest = states.keys().next().value;
      if (oldest !== undefined) states.delete(oldest);
    }
  }, [backgroundLocation, location]);
  useEffect(
    () =>
      subscribeToNewScan((path) => {
        // A second click must keep the current form and its return destination.
        if (location.pathname === "/scans/new") return;
        void navigate(path, { state: { backgroundLocation: location } });
      }),
    [location, navigate],
  );
  useEffect(
    () =>
      subscribeToHostContext((context) => {
        const deepLink = context?.["openai/deepLink"];
        if (
          !deepLink ||
          typeof deepLink !== "object" ||
          !("url" in deepLink) ||
          typeof deepLink.url !== "string"
        )
          return;
        const path = pluginPath(deepLink.url);
        if (path !== syncedPath.current) {
          if (
            path.split("?")[0] === "/scans/new" &&
            location.pathname === "/scans/new"
          )
            return;
          syncedPath.current = path;
          // Older hosts open New Scan as a deep link instead of a local action.
          if (
            path.split("?")[0] === "/scans/new" &&
            location.pathname !== "/scans/new"
          ) {
            void navigate(path, { state: { backgroundLocation: location } });
          } else {
            void navigate(path, {
              replace: true,
              state: visitedRouteState.current.get(path),
            });
          }
        }
      }),
    [location, navigate],
  );
  useEffect(() => {
    // Opening a drawer inside Security keeps the host on the page underneath.
    if (
      backgroundLocation ||
      (location.pathname === "/imports/new" && navigationType === "PUSH")
    )
      return;
    const path = `${location.pathname}${location.search}`;
    resetNavigation();
    if (path === syncedPath.current) return;
    const previousPath = syncedPath.current;
    // Host activations already own their history entry; local route redirects
    // should not add a second entry through the self-deep-link protocol. User
    // filter changes must push so their query parameters reach the host URL.
    if (
      navigationType === "REPLACE" &&
      previousPath.split("?")[0] !== "/scans/new"
    )
      return;
    syncedPath.current = path;
    syncNavigation(path);
  }, [
    backgroundLocation,
    location.pathname,
    location.search,
    navigationType,
    resetNavigation,
    syncNavigation,
  ]);
  return (
    <NavigationErrorContext.Provider
      value={{
        error: navigationError,
        retry: () => {
          const destination = backgroundLocation ?? location;
          return retryNavigation(
            `${destination.pathname}${destination.search}`,
          );
        },
        retrying: navigationPending,
      }}
    >
      <div className="flex min-h-full flex-col bg-surface text-default">
        {/* Keep sticky headers below menus portaled into the document body. */}
        <main
          ref={contentRef}
          className="df-workbench-shell isolate flex w-full min-w-0 flex-1 flex-col gap-6"
        >
          <Onboarding welcomeBackground={welcomeBackground}>
            <Routes location={scanBackground ?? location}>
              <Route
                path="/welcome"
                element={
                  welcomeBackground ? null : <Navigate replace to="/overview" />
                }
              />
              <Route
                path="*"
                element={
                  <WorkbenchContent
                    focusOverviewHeading={
                      navigationType === "PUSH" &&
                      location.pathname === "/overview" &&
                      location.state?.focusOverviewHeading === true
                    }
                    usagePage={usagePage}
                  />
                }
              />
            </Routes>
          </Onboarding>
          {scanBackground && (
            <Routes>
              <Route path="/scans/new" element={<Scans />} />
              <Route
                element={
                  <ReportImportDialog>
                    <Outlet />
                  </ReportImportDialog>
                }
              >
                <Route path="/imports/new" element={<ReportImportContent />} />
                <Route
                  path="/imports/activity/:jobId?"
                  element={<ImportActivityPage inDialog />}
                />
              </Route>
            </Routes>
          )}
        </main>
      </div>
    </NavigationErrorContext.Provider>
  );
}

function ImportActivityPage({ inDialog = false }: { inDialog?: boolean }) {
  const location = useLocation();
  const importActivity = useMatch("/imports/activity/:jobId?");
  const importOrigin = location.state?.importOrigin;
  const scansReturnSearch =
    typeof location.state?.scansReturnSearch === "string"
      ? location.state.scansReturnSearch
      : undefined;
  const recentReturn =
    importActivity?.params.jobId && location.state?.fromRecentImports === true;
  return (
    <>
      {!inDialog &&
        !recentReturn &&
        importOrigin !== "settings" &&
        importOrigin !== "findings" && (
          <WorkbenchLink
            color="ghostSecondary"
            to={{
              pathname: "/scans",
              search: scansReturnSearch,
            }}
          >
            <FormattedMessage
              id="defenseFactory.importActivity.returnToScans"
              defaultMessage="Back to Scans"
              description="Return from a private import to the scan history and its selected filters."
            />
          </WorkbenchLink>
        )}
      {(recentReturn ||
        (!inDialog &&
          (importOrigin === "settings" || importOrigin === "findings"))) && (
        <WorkbenchLink
          color="ghostSecondary"
          to={
            recentReturn
              ? "/imports/activity"
              : importOrigin === "settings"
                ? "/app-settings/integrations"
                : "/findings"
          }
          replace={inDialog}
          state={
            recentReturn
              ? {
                  importOrigin,
                  scansReturnSearch,
                  backgroundLocation: location.state?.backgroundLocation,
                }
              : undefined
          }
        >
          {recentReturn ? (
            <FormattedMessage
              id="defenseFactory.activity.backToRecent"
              defaultMessage="Back to recent imports"
            />
          ) : importOrigin === "settings" ? (
            <FormattedMessage
              id="defenseFactory.activity.backToSettings"
              defaultMessage="Back to Settings"
            />
          ) : (
            <FormattedMessage
              id="defenseFactory.inbox.backToFindings"
              defaultMessage="Back to findings"
            />
          )}
        </WorkbenchLink>
      )}
      <ReportImportActivity
        jobId={importActivity?.params.jobId}
        recent={!importActivity?.params.jobId}
        inDialog={inDialog}
      />
    </>
  );
}

function WorkbenchContent({
  focusOverviewHeading,
  usagePage,
}: {
  focusOverviewHeading: boolean;
} & UsageRoutePreview) {
  const scansList = !!useMatch("/scans");
  const settingsMatch = useMatch("/app-settings/*");
  const privateInbox = useMatch({ path: "/imports/:id?", end: true });
  const importActivity = useMatch("/imports/activity/:jobId?");
  const repositoryActivity = useMatch(
    "/imports/activity/repository/:requestId",
  );
  const cloud = useCloud();
  const features = getFeatureExtension(cloud);
  const location = useLocation();
  const welcome = useContext(WelcomeContext);
  const showContinueSetup =
    welcome?.kind === "setup" &&
    location.pathname === "/overview" &&
    !location.search;

  const privateScans = scansList && canOpenReportImports(cloud);
  return (
    <>
      <WorkbenchNavigation
        syncNativeSidebar
        sidebarOnly={cloud.githubConnected === false && showContinueSetup}
      />
      <LegacyPlanBanner />
      <PhpSecurityBanner />
      {cloud.githubConnected === false &&
      !privateInbox &&
      !importActivity &&
      !repositoryActivity &&
      !showContinueSetup &&
      location.pathname !== "/billing-opt-in" &&
      location.pathname !== "/prioritization" &&
      !settingsMatch &&
      !features.skipsGithubSetup(location.pathname) ? (
        <>
          {privateScans && <Scans />}
          <GithubConnectionSetup
            compact={
              privateScans &&
              (cloud.onboarding?.status === "dismissed" ||
                cloud.onboarding?.status === "completed")
            }
          />
        </>
      ) : (
        <Routes>
          <Route
            path="/prioritization"
            element={
              <Navigate
                replace
                to={{
                  pathname: "/app-settings/severity",
                  search: location.search,
                }}
              />
            }
          />
          <Route path="/app-settings/*" element={<Settings />} />
          <Route path="/billing-opt-in" element={<BillingOptIn />} />
          <Route
            path="/overview"
            element={
              cloud.overviewEnabled ? (
                <Overview
                  focusHeading={focusOverviewHeading}
                  showContinueSetup={showContinueSetup}
                />
              ) : (
                <Navigate replace to="/findings" />
              )
            }
          />
          <Route
            path="/canonical-findings/:id"
            element={<CanonicalFindingPage />}
          />
          <Route path="/findings/raw/:id" element={<RawFindingPage />} />
          <Route path="/finding-sources/:id" element={<RawFindingPage />} />
          <Route path="/findings/:id?" element={<Findings />} />
          <Route path="/fixes/:id" element={<FixDetailPage />} />
          <Route
            path="/fixes/:id/review"
            element={<FixDetailPage startPreparation={false} />}
          />
          <Route
            path="/fixes"
            element={
              cloud.remediationEnabled === true ? (
                <Fixes />
              ) : (
                <Navigate replace to="/findings" />
              )
            }
          />
          <Route path="/import" element={<ImportFindings />} />
          <Route
            path="/imports/activity/repository/:requestId"
            element={<RepositoryImportActivity />}
          />
          <Route
            path="/imports/activity/:jobId?"
            element={<ImportActivityPage />}
          />
          <Route path="/imports/new" element={<ReportImport />} />
          <Route
            path="/imports/:id?"
            element={<ImportedFindingsInbox hasFindingsTabs />}
          />
          <Route path="/repositories" element={<Repositories />} />
          <Route path="/repositories/:id" element={<Repositories />} />
          {features.routes}
          <Route
            path="/repositories/:repositoryId/import"
            element={<ImportFindings />}
          />
          <Route path="/scans" element={<Scans />} />
          <Route
            path="/usage"
            element={
              cloud.usageHistoryEnabled === true ? (
                (usagePage ?? <Usage />)
              ) : (
                <Navigate replace to="/findings" />
              )
            }
          />
          <Route path="/scans/new" element={<Scans />} />
          <Route path="/runs/:id" element={<Scans />} />
          <Route path="/scans/:id" element={<ScanConfiguration />} />
          <Route
            path="/repositories/:repositoryId/:section/:id?"
            element={<Repositories />}
          />
          <Route path="/archives" element={<ArchivedFindings />} />
          <Route path="*" element={<Navigate replace to="/overview" />} />
        </Routes>
      )}
    </>
  );
}

function pluginPath(path: string) {
  const relative = path.startsWith(ROOT) ? path.slice(ROOT.length) : path;
  return relative.startsWith("/") && relative !== "/" ? relative : "/overview";
}
