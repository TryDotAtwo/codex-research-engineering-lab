import { useRepositorySelection } from "../use-repository-selection";
import { writeRepositorySelection } from "../repository-selection";
import { getFeatureExtension } from "@defense-factory/features";
import { useQuery } from "@tanstack/react-query";
import {
  useContext,
  useEffect,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { useLocation, useMatch } from "react-router";

import { WelcomeContext, useCloud } from "../app-context";
import { canOpenReportImports } from "../private-import-access";
import { useBillingOptIn } from "../billing-opt-in";
import {
  NewScanLink,
  useBillingPlanAccess,
  useNativeSidebarNewScanAvailable,
} from "../billing-plan-access";
import {
  getNativeSidebarActive,
  getNativeSidebarUsesDockLayout,
  getNewScanInExpandedSidebar,
  subscribeToNativeSidebar,
  updateNativeSidebar,
  securityClient,
} from "../client";
import { useFixesSidebarBadge } from "../fixes-query";
import { useMediaQuery } from "../hooks/use-media-query";
import { AppLink } from "../link";
import { canManageNotifications } from "../workspace-notifications/notification-data";
import { legacyBillingGraceExpired } from "../security-billing-model";
import { SecurityBillingNotice } from "../security-billing-notice";
import { NavigationFeedback, repositoryLabel } from "../ui";
import {
  collectionSearch,
  collectionRepositorySearch,
  repositoryCollections,
} from "./collection-navigation";
import { WorkbenchBreadcrumbs } from "./breadcrumbs";
import { WorkbenchBadge, WorkbenchLink } from "./controls";
import { FindingsActionsMenu } from "./findings-actions-menu";
import { WorkbenchIcon } from "./icons";
import { RepositoryScopeControl } from "./repository-scope-control";
import { scanMessages } from "./scans-messages";
import { formatShortRunId } from "./scans-model";
import { sidebarFindingsCountQuery } from "./sidebar-counts";
import { workbenchStyles } from "./styles";

type Breadcrumb = {
  label: string;
  to?: { pathname: string; search?: string; hash?: string };
  title?: string;
};

function repositoryName(repositoryId: string, search: string) {
  const repositoryUrl = new URLSearchParams(search).get("repo");
  return repositoryUrl ? repositoryLabel(repositoryUrl) : repositoryId;
}

export function WorkbenchNavigation({
  actions,
  hasFindingsActions = false,
  initiallyCollapsed = false,
  syncNativeSidebar = false,
  sidebarOnly = false,
}: {
  actions?: ReactNode;
  hasFindingsActions?: boolean;
  initiallyCollapsed?: boolean;
  syncNativeSidebar?: boolean;
  sidebarOnly?: boolean;
}) {
  const isPhone = useMediaQuery("(max-width: 639px)");
  const sectionsRef = useRef<HTMLElement>(null);
  const welcomeAvailable = useContext(WelcomeContext)?.kind === "setup";
  const sidebarNewScanAvailable = useNativeSidebarNewScanAvailable();
  const newScanInExpandedSidebar = useSyncExternalStore(
    subscribeToNativeSidebar,
    getNewScanInExpandedSidebar,
    () => false,
  );
  const nativeSidebarUsesDockLayout = useSyncExternalStore(
    subscribeToNativeSidebar,
    getNativeSidebarUsesDockLayout,
    () => false,
  );
  const nativeSidebarActive = useSyncExternalStore(
    subscribeToNativeSidebar,
    getNativeSidebarActive,
    () => false,
  );
  const intl = useIntl();
  const cloud = useCloud();
  const { canStartScan } = useBillingPlanAccess();
  const features = getFeatureExtension(cloud);
  const remediationEnabled = cloud.remediationEnabled === true;
  const billing = useBillingOptIn();
  const location = useLocation();
  const repositoryMatch = useMatch({
    path: "/repositories/:repositoryId",
    end: false,
  });
  const segments = location.pathname.split("/").filter(Boolean);
  const isWelcome =
    location.pathname === "/welcome" && cloud.overviewEnabled === true;
  const isFindingsList = segments[0] === "findings" && segments.length === 1;
  const isOverviewOrScans =
    segments.length === 1 &&
    (segments[0] === "overview" || segments[0] === "scans");
  const importOrigin = location.state?.importOrigin;
  const importCollection =
    segments[1] !== "activity" || importOrigin === "findings"
      ? "findings"
      : importOrigin === "settings"
        ? "settings"
        : "scans";
  const collection =
    (isWelcome ? "welcome" : features.collectionForPath(location.pathname)) ??
    (segments[0] === "imports"
      ? importCollection
      : location.pathname === "/usage"
        ? "usage"
        : location.pathname === "/app-settings" ||
            location.pathname.startsWith("/app-settings/") ||
            location.pathname === "/prioritization"
          ? "settings"
          : location.pathname === "/billing-opt-in"
            ? "billing-opt-in"
            : location.pathname.startsWith("/overview")
              ? "overview"
              : location.pathname.startsWith("/repositories")
                ? "repositories"
                : location.pathname.startsWith("/scans") ||
                    location.pathname.startsWith("/runs")
                  ? "scans"
                  : remediationEnabled && location.pathname.startsWith("/fixes")
                    ? "fixes"
                    : "findings");
  const findingId = [
    "findings",
    "canonical-findings",
    "finding-sources",
  ].includes(segments[0] ?? "")
    ? segments[1]
    : undefined;
  const showRepositoryScope =
    cloud.githubConnected !== false &&
    segments.length === 1 &&
    repositoryCollections.includes(segments[0]!);
  const mobileCollectionNavigation = isPhone && showRepositoryScope;
  const mobileGlobalNavigation =
    isPhone &&
    !nativeSidebarActive &&
    !showRepositoryScope &&
    ((segments.length === 1 &&
      (repositoryCollections.includes(segments[0]!) ||
        features.navigation.some(({ id }) => id === collection))) ||
      segments[0] === "app-settings" ||
      location.pathname === "/billing-opt-in");
  const mobileHeaderNavigation =
    mobileCollectionNavigation || mobileGlobalNavigation;
  const repositoryId = repositoryMatch?.params.repositoryId;
  const repositorySection = repositoryId ? segments[2] : undefined;
  const repositoryItemId = repositoryId ? segments[3] : undefined;
  const isRepositoryCollection =
    segments[0] === "repositories" && !repositoryId;
  const isNewScan = location.pathname === "/scans/new";
  const runId = segments[0] === "runs" ? segments[1] : undefined;
  const isDetail = Boolean(
    findingId || repositoryId || isRepositoryCollection || isNewScan || runId,
  );
  const sharedCollectionSearch = collectionSearch(location.search);
  const sharedScope = useRepositorySelection(
    collectionRepositorySearch(location),
  );
  const breadcrumbs: Breadcrumb[] = [];

  if (isRepositoryCollection) {
    breadcrumbs.push({
      label: intl.formatMessage({
        id: "codex.security.workbench.navigation.repositories.label",
        defaultMessage: "Manage repositories",
        description:
          "Current-page breadcrumb label for repository monitoring management and recovery.",
      }),
    });
  } else if (findingId) {
    breadcrumbs.push(
      {
        label: intl.formatMessage({
          id: "codex.security.workbench.navigation.findings.label",
          defaultMessage: "Findings",
          description:
            "Navigation label for the searchable Security findings collection.",
        }),
        to: {
          pathname: "/findings",
          search: location.search,
          hash: location.hash,
        },
      },
      {
        label: intl.formatMessage({
          id: "codex.security.workbench.navigation.finding_detail.label",
          defaultMessage: "Finding",
          description:
            "Current-page breadcrumb label for a Security finding detail.",
        }),
      },
    );
  } else if (repositoryId) {
    const repositoryPath = `/repositories/${encodeURIComponent(repositoryId)}`;
    breadcrumbs.push({
      label: intl.formatMessage({
        id: "codex.security.workbench.navigation.repositories.label",
        defaultMessage: "Manage repositories",
        description:
          "Navigation label for repository monitoring management and recovery.",
      }),
      to: { pathname: "/repositories", search: sharedCollectionSearch },
    });
    breadcrumbs.push({
      label: repositoryName(repositoryId, location.search),
      title: repositoryId,
      to:
        repositorySection || repositoryItemId
          ? { pathname: repositoryPath, search: location.search }
          : undefined,
    });
    if (repositorySection) {
      breadcrumbs.push({
        label:
          repositorySection === "scans"
            ? intl.formatMessage({
                id: "codex.security.workbench.navigation.scans.label",
                defaultMessage: "Scans",
                description: "Navigation label for Security scan history.",
              })
            : intl.formatMessage({
                id: "codex.security.workbench.navigation.findings.label",
                defaultMessage: "Findings",
                description:
                  "Navigation label for the searchable Security findings collection.",
              }),
        to: repositoryItemId
          ? {
              pathname: `${repositoryPath}/${repositorySection}`,
              search: location.search,
            }
          : undefined,
      });
    }
    if (repositoryItemId) {
      breadcrumbs.push({
        label:
          repositorySection === "scans"
            ? intl.formatMessage(scanMessages.scanId, {
                id: formatShortRunId(repositoryItemId),
              })
            : intl.formatMessage({
                id: "codex.security.workbench.navigation.finding_detail.label",
                defaultMessage: "Finding",
                description:
                  "Current-page breadcrumb label for a Security finding detail.",
              }),
        title: repositoryItemId,
      });
    }
  } else if (isNewScan || runId) {
    breadcrumbs.push({
      label: intl.formatMessage({
        id: "codex.security.workbench.navigation.scans.label",
        defaultMessage: "Scans",
        description: "Navigation label for Security scan history.",
      }),
      to: { pathname: "/scans", search: sharedCollectionSearch },
    });
    breadcrumbs.push({
      label: isNewScan
        ? intl.formatMessage({
            id: "codex.security.workbench.navigation.new_scan.label",
            defaultMessage: "New scan",
            description:
              "Current-page breadcrumb label for Security scan setup.",
          })
        : intl.formatMessage(scanMessages.scanId, {
            id: formatShortRunId(runId!),
          }),
      title: runId,
    });
  }

  function collectionLocation(next: string) {
    if (next === "welcome") return { pathname: "/welcome", search: "" };
    // Re-selecting the current collection must not clear its filters or page.
    // Detail routes still navigate back to the collection when its tab is used.
    const pathname = next === "settings" ? "/app-settings" : `/${next}`;
    if (location.pathname === pathname) return location;
    const params = new URLSearchParams(sharedCollectionSearch);
    if (repositoryCollections.includes(next)) {
      const selection =
        showRepositoryScope &&
        !sharedScope.error &&
        sharedScope.selected.every((repo) => repo.id)
          ? writeRepositorySelection("", sharedScope.selected)
          : collectionRepositorySearch(location);
      for (const [key, value] of new URLSearchParams(selection))
        params.set(key, value);
    }
    const search = params.toString();
    return {
      pathname,
      search: search ? `?${search}` : "",
    };
  }

  function scanSetupLocation() {
    const params = new URLSearchParams(sharedCollectionSearch);
    const singleSelection =
      !sharedScope.error && sharedScope.selected.length === 1
        ? sharedScope.selected[0]
        : undefined;
    const repositoryUrl = singleSelection?.url;
    const selectedRepositoryId = singleSelection?.id ?? repositoryId;
    if (
      selectedRepositoryId &&
      !selectedRepositoryId.includes(",") &&
      !repositoryUrl?.includes(",")
    ) {
      params.set("repo_id", selectedRepositoryId);
      if (repositoryUrl) params.set("repo", repositoryUrl);
    }
    const search = params.toString();
    return {
      pathname: "/scans/new",
      search: search ? `?${search}` : "",
    };
  }

  const showBreadcrumbs =
    isDetail &&
    !findingId &&
    !isRepositoryCollection &&
    !(repositorySection === "findings" && repositoryItemId);
  const options: Array<{
    id: string;
    label: string;
    placement?: "main" | "bottom";
  }> = [
    ...(welcomeAvailable
      ? [
          {
            id: "welcome",
            label: intl.formatMessage({
              id: "security.firstScan.headerWelcome",
              defaultMessage: "Welcome",
              description: "First-use workspace title.",
            }),
          },
        ]
      : []),
    ...(cloud.overviewEnabled
      ? [
          {
            id: "overview" as const,
            label: intl.formatMessage({
              id: "codexSecurity.navigation.overview.label",
              defaultMessage: "Overview",
              description:
                "Navigation tab for the workspace Security overview.",
            }),
          },
        ]
      : []),
    ...(remediationEnabled
      ? [
          {
            id: "fixes",
            label: intl.formatMessage({
              id: "codex.security.fixes.title",
              defaultMessage: "Fixes",
              description: "Workspace collection of generated security fixes.",
            }),
          },
        ]
      : []),
    {
      id: "findings",
      label: intl.formatMessage({
        id: "codex.security.workbench.navigation.findings.label",
        defaultMessage: "Findings",
        description: "Navigation tab for Security findings.",
      }),
    },
    {
      id: "repositories",
      label: intl.formatMessage({
        id: "defenseFactory.navigation.repositories",
        defaultMessage: "Repositories",
        description: "Navigation tab for configured repositories.",
      }),
    },
    {
      id: "scans",
      label: intl.formatMessage({
        id: "codex.security.workbench.navigation.scans.label",
        defaultMessage: "Scans",
        description: "Navigation tab for Security scan history.",
      }),
    },
    ...features.navigation.map(({ id, message }) => ({
      id,
      label: intl.formatMessage(message),
    })),
    ...(cloud.usageHistoryEnabled === true
      ? [
          {
            id: "usage",
            label: intl.formatMessage({
              id: "codexSecurity.navigation.usage",
              defaultMessage: "Usage",
              description:
                "Navigation tab for historical Security scan usage and cost.",
            }),
          },
        ]
      : []),
  ];
  if (
    cloud.prioritizationEnabled === true ||
    canManageNotifications(cloud) ||
    canOpenReportImports(cloud)
  )
    options.push({
      id: "settings",
      placement: "bottom",
      label: intl.formatMessage({
        id: "defenseFactory.settings.navigation",
        defaultMessage: "Settings",
        description: "Navigation entry for Codex Security workspace settings.",
      }),
    });
  if (
    billing.isAvailable &&
    billing.data?.can_update === true &&
    billing.data.status !== "not_required" &&
    !legacyBillingGraceExpired(billing.data)
  ) {
    options.push({
      id: "billing-opt-in",
      label: intl.formatMessage({
        id: "defenseFactory.billingOptIn.title",
        defaultMessage: "Billing opt-in",
        description:
          "Title of the billing consent page for legacy continuous monitoring in Security Cloud.",
      }),
    });
  }
  const canSyncSidebar = syncNativeSidebar && cloud.githubConnected !== false;
  const countsEnabled = canSyncSidebar && nativeSidebarActive;
  // Resolve the complete selection before reading counts; an unresolved scope
  // must never fall back to workspace totals, including on detail return paths.
  const countRepoIds =
    !sharedScope.error && sharedScope.selected.every((repo) => repo.id)
      ? sharedScope.selected.map((repo) => repo.id!)
      : undefined;
  const findingsRepositories =
    cloud.canonicalFindingsEnabled === true
      ? countRepoIds
      : !sharedScope.error && sharedScope.selected.every((repo) => repo.url)
        ? sharedScope.selected.map((repo) => repo.url!)
        : undefined;
  const { data: openFindings, error: countError } = useQuery({
    ...sidebarFindingsCountQuery(securityClient, cloud, findingsRepositories),
    enabled: countsEnabled && findingsRepositories !== undefined,
  });
  const findingsCount =
    countsEnabled && findingsRepositories !== undefined && !countError
      ? openFindings
      : undefined;
  const fixesBadge = useFixesSidebarBadge(
    securityClient,
    cloud,
    countsEnabled && remediationEnabled && countRepoIds !== undefined,
    canSyncSidebar &&
      remediationEnabled &&
      collection === "fixes" &&
      countRepoIds !== undefined,
    countRepoIds,
  );
  const scanTarget = scanSetupLocation();
  const newScanLabel = intl.formatMessage({
    id: "defenseFactory.navigation.sidebarNewScan",
    defaultMessage: "New scan",
    description: "Action that opens scan setup without starting a scan.",
  });
  const sidebar: Parameters<typeof updateNativeSidebar>[0] = {
    ...(initiallyCollapsed && { initiallyCollapsed: true }),
    newScan: {
      label: newScanLabel,
      path: `${scanTarget.pathname}${scanTarget.search}`,
      disabled: !canStartScan,
    },
    items: options.map(({ id, label, placement }) => {
      const target = collectionLocation(id);
      return {
        id,
        label,
        path: `${target.pathname}${target.search ?? ""}`,
        active: collection === id,
        placement,
        count: id === "findings" ? findingsCount : undefined,
        countLabel:
          id === "findings" && findingsCount != null
            ? intl.formatMessage(
                {
                  id: "defenseFactory.navigation.openFindingsCount",
                  defaultMessage:
                    "{count, number} open {count, plural, one {finding} other {findings}}",
                  description:
                    "Accessible label and tooltip for the sidebar count of open findings in the selected repositories, independent of table filters.",
                },
                { count: findingsCount },
              )
            : undefined,
        ...(id === "fixes" &&
          fixesBadge && {
            ...fixesBadge,
            countLabel: intl.formatMessage(
              {
                id: "defenseFactory.navigation.exactFixesCount",
                defaultMessage:
                  "{count, plural, one {# fix} other {# fixes}}{unread, select, true {, new fixes available} other {}}",
                description:
                  "Sidebar count of visible fixes, including whether there are new fixes since visiting this section on this device.",
              },
              {
                count: fixesBadge.count,
                unread: String(fixesBadge.unread === true),
              },
            ),
          }),
        attention:
          id === "billing-opt-in" &&
          billing.data?.can_update &&
          billing.data.status == null
            ? intl.formatMessage({
                id: "defenseFactory.billingOptIn.actionRequired",
                defaultMessage: "Action required",
                description:
                  "Badge on the billing consent tab while the account has not answered.",
              })
            : undefined,
      };
    }),
  };
  // The root owns registration even on detail routes. Page headers only consume
  // availability, so multiple WorkbenchNavigation instances never compete.
  useEffect(() => {
    if (syncNativeSidebar) void updateNativeSidebar(sidebar);
  }, [syncNativeSidebar, sidebar]);
  useEffect(() => {
    if (!syncNativeSidebar) return;
    return () => {
      void updateNativeSidebar(null);
    };
  }, [syncNativeSidebar]);

  const sectionOptionIds = options.map(({ id }) => id).join(",");
  useEffect(() => {
    const sections = sectionsRef.current;
    const active = sections?.querySelector<HTMLElement>(
      '[aria-current="page"]',
    );
    if (!isPhone || nativeSidebarActive || !sections || !active) return;
    const container = sections.getBoundingClientRect();
    const bounds = active.getBoundingClientRect();
    // Change only this row's horizontal position, including negative RTL offsets.
    // Returning to a collection must not move the page away from its saved scroll.
    if (bounds.left < container.left)
      sections.scrollLeft += bounds.left - container.left;
    else if (bounds.right > container.right)
      sections.scrollLeft += bounds.right - container.right;
  }, [collection, isPhone, nativeSidebarActive, sectionOptionIds]);

  if (sidebarOnly || (isWelcome && nativeSidebarActive)) return null;
  // The Fixes list owns its header. Fix details still need tabs without a native sidebar.
  if (
    syncNativeSidebar &&
    ((collection === "fixes" && (!segments[1] || nativeSidebarActive)) ||
      (collection === "settings" && nativeSidebarActive))
  )
    return null;

  // Collection pages that own their data supply their refresh controls.
  // Scan setup retains the existing focused back-navigation flow.
  if (
    cloud.githubConnected !== false &&
    (isNewScan ||
      findingId ||
      repositoryId ||
      runId ||
      (syncNativeSidebar &&
        (collection === "overview" ||
          collection === "usage" ||
          (showRepositoryScope &&
            (collection === "findings" ||
              collection === "repositories" ||
              collection === "scans")))))
  ) {
    return null;
  }
  const repositoryScopeControl = showRepositoryScope ? (
    <RepositoryScopeControl
      variant={nativeSidebarActive ? "breadcrumb" : "toolbar"}
      showSelectionSummary={!isPhone && collection !== "findings"}
    />
  ) : null;
  const embeddedRepositoryScope = !nativeSidebarActive &&
    repositoryScopeControl && (
      <div className="df-navigation-repository-scope min-w-0 max-w-full">
        {repositoryScopeControl}
      </div>
    );
  const primarySections = [
    "welcome",
    "overview",
    "fixes",
    "findings",
    "scans",
    ...features.navigation.map(({ id }) => id),
  ];
  const sectionOptions = isPhone
    ? [
        ...primarySections.flatMap((id) =>
          options.filter((option) => option.id === id),
        ),
        ...options.filter((option) => !primarySections.includes(option.id)),
      ]
    : options;
  const mobileWorkspaceLabel = mobileGlobalNavigation
    ? cloud.workspaceName?.trim() ||
      intl.formatMessage(
        cloud.identity && cloud.identity.workspaceId == null
          ? {
              id: "codexSecurity.import.account.personal",
              defaultMessage: "Personal account",
            }
          : {
              id: "defenseFactory.billing.freeCredits.workspace.fallback",
              defaultMessage: "your workspace",
            },
      )
    : undefined;
  const nativeScanHeader = isOverviewOrScans && nativeSidebarActive;
  // A dock narrows the iframe as it opens. Keep its outgoing pill in desktop form.
  const compactScanAction =
    isPhone && !(nativeScanHeader && nativeSidebarUsesDockLayout);
  const newScanAction = !isWelcome &&
    collection !== "billing-opt-in" &&
    collection !== "settings" &&
    (isOverviewOrScans ||
      mobileCollectionNavigation ||
      (collection !== "fixes" && !sidebarNewScanAvailable)) && (
      <NewScanLink
        to={scanTarget}
        state={{ backgroundLocation: location }}
        color={
          compactScanAction ||
          (cloud.securityReviewRolloutEnabled === true &&
            collection === "repositories")
            ? "outlineSurface"
            : "primary"
        }
        size={compactScanAction ? "compact" : "toolbar"}
        className={
          compactScanAction
            ? "df-mobile-scan-action"
            : isOverviewOrScans
              ? "rounded-full!"
              : undefined
        }
      >
        <WorkbenchIcon
          name={
            compactScanAction
              ? "plusLarge"
              : isOverviewOrScans
                ? "newScan"
                : "play"
          }
        />
        <span className={compactScanAction ? "sr-only" : undefined}>
          {isOverviewOrScans ? (
            newScanLabel
          ) : (
            <FormattedMessage
              id="defenseFactory.navigation.newScan"
              defaultMessage="New Scan"
              description="Button label in Codex Security Cloud that opens the New Scan configuration drawer without starting a scan."
            />
          )}
        </span>
      </NewScanLink>
    );
  const scanActions = (
    <>
      {location.pathname === "/scans" && canOpenReportImports(cloud) && (
        <WorkbenchLink
          className={`df-scans-import ${compactScanAction ? "df-mobile-scan-action" : "rounded-full!"}`}
          color="outlineSurface"
          size={compactScanAction ? "compact" : "toolbar"}
          to="/imports/new"
          state={{ backgroundLocation: location }}
        >
          <WorkbenchIcon name="import" />
          <span className={compactScanAction ? "sr-only" : undefined}>
            <FormattedMessage
              id="defenseFactory.scans.import"
              defaultMessage="Import"
              description="Open the private report import drawer from Scans."
            />
          </span>
        </WorkbenchLink>
      )}
      {nativeScanHeader ? (
        <span
          className="df-scan-header-action"
          inert={newScanInExpandedSidebar}
          aria-hidden={newScanInExpandedSidebar || undefined}
        >
          <span>{newScanAction}</span>
        </span>
      ) : (
        newScanAction
      )}
      {isPhone &&
        isFindingsList &&
        !hasFindingsActions &&
        canOpenReportImports(cloud) && <FindingsActionsMenu reportImport />}
    </>
  );
  const repositoryBreadcrumb = repositoryScopeControl != null && (
    <WorkbenchBreadcrumbs
      items={[
        { label: repositoryScopeControl },
        { label: options.find(({ id }) => id === collection)?.label },
      ]}
    />
  );
  const navigationActions = (
    <div
      className={`ml-auto flex max-w-full flex-wrap items-center justify-end gap-2${
        !nativeSidebarActive ? " df-embedded-navigation-actions" : ""
      }${mobileHeaderNavigation ? " df-mobile-navigation-actions" : ""}`}
    >
      {isWelcome && !nativeSidebarActive && (
        <WorkbenchLink
          color="ghostSecondary"
          to="/overview"
          state={{ focusOverviewHeading: true }}
        >
          <FormattedMessage
            id="security.onboarding.goToOverview"
            defaultMessage="Go to overview"
            description="Leave the Welcome setup flow and open the Security dashboard."
          />
        </WorkbenchLink>
      )}
      {!isWelcome && collection !== "settings" && (
        <SecurityBillingNotice
          key={cloud.accountId}
          hideFreeCredits={isPhone}
        />
      )}
      {!isPhone && isFindingsList && canOpenReportImports(cloud) && (
        <WorkbenchLink
          color="outlineSurface"
          to="/imports/new"
          state={{ backgroundLocation: location }}
        >
          <FormattedMessage
            id="defenseFactory.reportImport.header"
            defaultMessage="Import"
            description="Open the private scanner report drawer from Findings."
          />
        </WorkbenchLink>
      )}
      {collection !== "repositories" && actions}
      {!isPhone && embeddedRepositoryScope}
      {!nativeScanHeader && !mobileHeaderNavigation && scanActions}
      {collection === "repositories" && actions}
    </div>
  );
  if (nativeScanHeader) {
    return (
      <header
        className={`df-native-scan-header${mobileCollectionNavigation ? " df-mobile-navigation-scope" : ""}`}
      >
        {repositoryBreadcrumb}
        {navigationActions}
        {scanActions}
      </header>
    );
  }
  return (
    <header className="flex min-w-0 flex-col gap-4">
      {mobileHeaderNavigation && (
        <div className="df-mobile-navigation-scope">
          {mobileCollectionNavigation ? (
            nativeSidebarActive ? (
              repositoryBreadcrumb
            ) : (
              embeddedRepositoryScope
            )
          ) : (
            <p
              className="min-w-0 flex-1 truncate text-base font-medium text-primary"
              title={mobileWorkspaceLabel}
            >
              {mobileWorkspaceLabel}
            </p>
          )}
          {scanActions}
        </div>
      )}
      {(!mobileCollectionNavigation || !nativeSidebarActive) && (
        <div className="flex min-h-8 flex-wrap items-center justify-between gap-4">
          {!nativeSidebarActive && (
            <nav
              ref={sectionsRef}
              className={`${workbenchStyles.tabList} df-section-navigation flex-wrap`}
              aria-label={intl.formatMessage({
                id: "codex.security.workbench.navigation.collections.aria_label",
                defaultMessage: "Daybreak sections",
                description:
                  "Accessible label for the primary Security workspace navigation.",
              })}
            >
              {sectionOptions.map(({ id, label }) => (
                <NavigationFeedback key={id} active={collection === id}>
                  <AppLink
                    to={collectionLocation(id)}
                    className={workbenchStyles.navigationTab}
                    aria-current={collection === id ? "page" : undefined}
                  >
                    {id === "fixes" && (
                      <span className="mr-2 hidden sm:inline-flex">
                        <WorkbenchIcon name="code" />
                      </span>
                    )}
                    {label}
                    {id === "billing-opt-in" &&
                      billing.data?.can_update &&
                      billing.data.status == null && (
                        <WorkbenchBadge variant="warning" className="ml-2">
                          <FormattedMessage
                            id="defenseFactory.billingOptIn.actionRequired"
                            defaultMessage="Action required"
                            description="Badge on the billing consent tab while the account has not answered."
                          />
                        </WorkbenchBadge>
                      )}
                  </AppLink>
                </NavigationFeedback>
              ))}
            </nav>
          )}
          {nativeSidebarActive && repositoryBreadcrumb}
          {!mobileHeaderNavigation && navigationActions}
        </div>
      )}
      {mobileHeaderNavigation && navigationActions}
      {showBreadcrumbs ? (
        <nav
          aria-label={intl.formatMessage({
            id: "codex.security.workbench.navigation.breadcrumb.aria_label",
            defaultMessage: "Daybreak page navigation",
            description: "Accessible label for Security page breadcrumbs.",
          })}
          className="flex flex-wrap items-center text-[12px] text-token-text-secondary"
        >
          {breadcrumbs.map((breadcrumb, index) => (
            <span
              key={`${breadcrumb.label}-${index}`}
              title={breadcrumb.title}
              aria-current={
                index === breadcrumbs.length - 1 ? "page" : undefined
              }
            >
              {index > 0 ? (
                <span aria-hidden className="px-2 text-tertiary">
                  /
                </span>
              ) : null}
              {breadcrumb.to ? (
                <AppLink
                  to={breadcrumb.to}
                  state={location.state}
                  className="hover:underline"
                >
                  {breadcrumb.label}
                </AppLink>
              ) : (
                <span>{breadcrumb.label}</span>
              )}
            </span>
          ))}
        </nav>
      ) : null}
    </header>
  );
}
