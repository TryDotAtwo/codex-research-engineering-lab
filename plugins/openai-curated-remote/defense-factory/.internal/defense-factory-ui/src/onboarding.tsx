import { Modal } from "@oai/ds/ui/modal";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { FormattedMessage } from "react-intl";
import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  type Location,
} from "react-router";

import { WelcomeContext, useCloud, type WelcomeState } from "./app-context";
import { LegacyPlanBanner, useBillingPlanAccess } from "./billing-plan-access";
import type { ReviewRepository } from "./bulk-security-review-model";
import { securityClient } from "./client";
import { useSaveOnboarding } from "./save-onboarding";
import {
  FirstScanJourney,
  FirstUseReviewConfirmation,
  type FirstUseAction,
} from "./first-scan-journey";
import {
  LEGACY_ONBOARDING_DESKTOP_MEDIA,
  WELCOME_DESKTOP_MEDIA,
} from "./first-use-layout";
import {
  canSetUpFirstUseReviews,
  hasCachedEnabledReviews,
  useRecordEnabledReviews,
} from "./first-use-review-setup";
import { FirstUseReviews } from "./first-use-reviews";
import { useMediaQuery } from "./hooks/use-media-query";
import { canOpenReportImports } from "./private-import-scope";
import { ScanLaunch } from "./scan-launch";
import { hasVisibleScanRun, onboardingDiscoveryKey } from "./scan-list-queries";
import { RequestError } from "./ui";
import { WorkbenchButton as Button } from "./workbench/controls";
import { WorkbenchState } from "./workbench/layout";
import { WorkbenchDaybreakIcon } from "./workbench/icons";
import { WorkbenchNavigation } from "./workbench/navigation";
import { OPEN_FINDING_STATUSES } from "./workbench/findings-utils";

const findingsLocation = {
  pathname: "/findings",
  search: `?${new URLSearchParams({ status: OPEN_FINDING_STATUSES.join(",") })}`,
};

type OnboardingProps = {
  children: ReactNode;
  welcomeBackground?: Location;
};

export function Onboarding({
  children,
  welcomeBackground,
}: OnboardingProps) {
  const cloud = useCloud();
  const { canStartScan } = useBillingPlanAccess();
  const isDesktop = useMediaQuery(
    cloud.overviewEnabled === true
      ? WELCOME_DESKTOP_MEDIA
      : LEGACY_ONBOARDING_DESKTOP_MEDIA,
  );
  // Keep the first-scan form mounted through resize and GitHub reconnection.
  const [firstScanLayout] = useState(() => {
    if (cloud.onboarding?.status !== "unseen" || cloud.githubConnected !== false)
      return null;
    return isDesktop ? "desktop" : "compact";
  });
  if (firstScanLayout === "compact") {
    return (
      <LegacyOnboarding enabled={canStartScan}>{children}</LegacyOnboarding>
    );
  }
  // Keep the route mounted when a host side pane changes the available space.
  // Only onboarding behavior depends on the viewport, not the page wrapper.
  return (
    <DesktopOnboarding
      enabled={firstScanLayout === "desktop" || isDesktop}
      welcomeBackground={welcomeBackground}
    >
      {children}
    </DesktopOnboarding>
  );
}

export function ContinueSetup() {
  const cloud = useCloud();
  const { canStartScan } = useBillingPlanAccess();
  const canSetUpReviews = canSetUpFirstUseReviews(cloud);
  const navigate = useNavigate();
  return (
    <div className="df-first-scan-continue">
      <span>
        {!canStartScan && !canSetUpReviews ? (
          <FormattedMessage
            id="security.firstScan.tools"
            defaultMessage="Connect your tools"
            description="Open integrations in Security settings."
          />
        ) : !canStartScan ? (
          <FormattedMessage
            id="security.firstScan.reviews"
            defaultMessage="Set up PR reviews"
            description="Start configuring automatic pull request reviews."
          />
        ) : canSetUpReviews ? (
          <FormattedMessage
            id="security.firstScan.continueChoices"
            defaultMessage="Run your first scan on existing code or turn on reviews for new pull requests."
            description="Actions available when resuming setup from Overview."
          />
        ) : (
          <FormattedMessage
            id="security.firstScan.continueScan"
            defaultMessage="Run your first repository scan."
            description="Resume setup as a member who can launch a scan."
          />
        )}
      </span>
      <Button
        color="outlineSurface"
        radius="full"
        onClick={() => void navigate("/welcome")}
      >
        <FormattedMessage
          id="security.onboarding.continueSetup"
          defaultMessage="Continue setup"
          description="Open the dedicated first-use page from Security Overview."
        />
        <span aria-hidden="true">→</span>
      </Button>
    </div>
  );
}

export function DesktopOnboarding({
  children,
  welcomeBackground,
  enabled = true,
}: OnboardingProps & { enabled?: boolean }) {
  const cloud = useCloud();
  const location = useLocation();
  const { canStartScan } = useBillingPlanAccess();
  return cloud.overviewEnabled === true ? (
    // A locally opened scan drawer keeps its originating Welcome screen mounted,
    // including its form draft and native sidebar selection.
    <Routes location={welcomeBackground ?? location}>
      <Route
        path="*"
        element={
          <OverviewOnboarding
            behindScanDrawer={!!welcomeBackground}
            canUseSetup={
              canStartScan ||
              canSetUpFirstUseReviews(cloud) ||
              canOpenReportImports(cloud)
            }
            enabled={enabled}
          >
            {children}
          </OverviewOnboarding>
        }
      />
    </Routes>
  ) : (
    <LegacyOnboarding enabled={enabled && canStartScan}>
      {children}
    </LegacyOnboarding>
  );
}

function OverviewOnboarding({
  children,
  behindScanDrawer,
  canUseSetup,
  enabled,
}: {
  children: ReactNode;
  behindScanDrawer: boolean;
  canUseSetup: boolean;
  enabled: boolean;
}) {
  const cloud = useCloud();
  const cache = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  const atOverview =
    (location.pathname === "/" || location.pathname === "/overview") &&
    !location.search;
  const atWelcome = location.pathname === "/welcome" && !location.search;
  const [firstEntry, setFirstEntry] = useState<string | null>(location.key);
  // A launch may finish after the host left this page, even after Back returns
  // to the same history entry. Only the visit that submitted may open its result.
  const visit = useRef(0);
  const finishSkip = useRef<(() => void) | null>(null);
  useLayoutEffect(
    () => () => {
      visit.current += 1;
      finishSkip.current?.();
      finishSkip.current = null;
    },
    [atWelcome],
  );
  const [draft, setDraft] = useState<{
    action: FirstUseAction;
    visit: number;
  } | null>(null);
  const [result, setResult] = useState<
    | { kind: "scan"; runId: string; offerReviews: boolean }
    | { kind: "reviews"; repositories: ReviewRepository[] }
    | null
  >(null);
  const [reviewCount, setReviewCount] = useState(0);
  const recordReviews = useRecordEnabledReviews();
  const saveOnboarding = useSaveOnboarding();
  const preference = enabled ? cloud.onboarding : undefined;
  const checkSetup =
    !!preference &&
    preference.status !== "completed" &&
    (canUseSetup || (atOverview && preference.status === "unseen"));
  const bootstrapScans =
    preference?.status === "unseen" ? preference.hasScans : undefined;
  const scanDiscovery = useScanDiscovery(
    checkSetup && cloud.githubConnected === true && bootstrapScans !== false,
    "welcome",
  );
  const discovery = scanDiscovery.data;
  // New accepted runs update this query immediately, even if bootstrap still says empty.
  const discoveredScans =
    discovery?.status === "ready" ? discovery.has_scans : null;
  const historyReady =
    !scanDiscovery.isFetching &&
    !scanDiscovery.isError &&
    (!discovery || discovery.status === "ready");
  const hasScans = historyReady && discoveredScans === true;
  const knownEmpty =
    historyReady &&
    !hasScans &&
    ((cloud.githubConnected === false && bootstrapScans !== true) ||
      bootstrapScans === false ||
      discoveredScans === false);
  const confirmedReviews =
    checkSetup &&
    (atOverview || atWelcome) &&
    hasCachedEnabledReviews(cache, cloud);
  const unavailable =
    !preference ||
    cloud.githubConnected == null ||
    discovery?.status === "disabled";
  const eligible =
    canUseSetup && checkSetup && !unavailable && knownEmpty && !confirmedReviews;
  const reviewsActivated = useRef(false);
  const pending =
    checkSetup &&
    !hasScans &&
    !knownEmpty &&
    cloud.githubConnected === true &&
    !scanDiscovery.isError &&
    (scanDiscovery.isPending ||
      scanDiscovery.isFetching ||
      discovery?.status === "loading");
  const entryStorageKey =
    "csc:first-welcome:" +
    JSON.stringify([
      cloud.accountId,
      cloud.identity?.workspaceId,
      cloud.identity?.userId,
    ]);
  const [seenEntry, setSeenEntry] = useState(() => {
    try {
      return sessionStorage.getItem(entryStorageKey) === "1";
    } catch {
      return false;
    }
  });
  const activationConfirmed =
    preference?.status === "completed" || hasScans || confirmedReviews;
  const openOnArrival =
    atOverview &&
    location.key === firstEntry &&
    !seenEntry &&
    preference?.status === "unseen" &&
    cloud.githubConnected === false &&
    eligible;
  useEffect(() => {
    if (firstEntry !== null && location.key !== firstEntry) setFirstEntry(null);
    if (!atWelcome) {
      setDraft(null);
      setResult(null);
    }
    if (enabled && atWelcome && !seenEntry) {
      setSeenEntry(true);
      try {
        sessionStorage.setItem(entryStorageKey, "1");
      } catch {
        // The in-memory entry guard still protects intentional navigation in this visit.
      }
    }
  }, [enabled, atWelcome, entryStorageKey, firstEntry, location.key, seenEntry]);
  // This is a new destination: the native host needs a history entry for Welcome,
  // and Back should return to the dashboard the user can now deliberately visit.
  if (openOnArrival)
    return <Navigate to="/welcome" state={{ firstWelcomeArrival: true }} />;
  if (!enabled || !atWelcome) {
    let welcome: WelcomeState = null;
    if (eligible) {
      welcome = { kind: "setup" };
    } else if (
      atOverview &&
      !unavailable &&
      preference?.status === "unseen" &&
      (hasScans || confirmedReviews)
    ) {
      welcome = {
        kind: "workspace",
        hasScans,
        hasEnabledReviews: confirmedReviews,
      };
    }
    return (
      <WelcomeContext.Provider value={welcome}>
        {children}
      </WelcomeContext.Provider>
    );
  }
  // The accepted run owns this visit's destination, including when its creation
  // has already retired Welcome. Push the result so the native host also opens it.
  if (result?.kind === "scan") {
    return behindScanDrawer ? null : (
      <Navigate
        to={`/runs/${encodeURIComponent(result.runId)}`}
        state={
          result.offerReviews
            ? { offerPrReviewsForRun: result.runId }
            : undefined
        }
      />
    );
  }
  // Allow an explicitly opened form to finish if its own successful write
  // retires onboarding. Other visits still return to Overview after activation.
  const finishingReviews =
    draft?.action === "reviews" && reviewsActivated.current;
  if (
    !behindScanDrawer &&
    !result &&
    (!canUseSetup ||
      unavailable ||
      (activationConfirmed && !finishingReviews) ||
      (!draft && !knownEmpty && !pending))
  ) {
    return <Navigate to="/overview" replace />;
  }
  const checkingSetup = !result && pending && !draft;
  function select(action: FirstUseAction) {
    setDraft({ action, visit: visit.current });
  }
  function skipForNow() {
    saveOnboarding("dismissed");
    const overview = () =>
      void navigate("/overview", { state: { focusOverviewHeading: true } });
    if (
      !document.startViewTransition ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      overview();
      return;
    }
    const from = visit.current;
    document.startViewTransition(() => {
      if (visit.current !== from || finishSkip.current) return;
      // MemoryRouter commits asynchronously. Snapshot Overview once it replaces Welcome.
      return new Promise<void>((resolve) => {
        finishSkip.current = resolve;
        overview();
      });
    });
  }
  return (
    <WelcomeContext.Provider
      value={eligible || draft || result ? { kind: "setup" } : null}
    >
      <WorkbenchNavigation
        syncNativeSidebar
        initiallyCollapsed={
          location.state?.firstWelcomeArrival === true && !result
        }
      />
      <LegacyPlanBanner />
      {checkingSetup ? (
        <WorkbenchState loading variant="inline">
          <FormattedMessage
            id="security.onboarding.checkSetup"
            defaultMessage="Checking setup…"
            description="Loading authorized account setup status on the first-use page."
          />
        </WorkbenchState>
      ) : (
        <FirstScanJourney
          stage={draft ? "setup" : result ? "receipt" : "choices"}
          reviewSelectionCount={
            draft?.action === "reviews"
              ? reviewCount
              : !draft && result
                ? result.repositories.length
                : 0
          }
          onSelect={select}
          onBack={() => setDraft(null)}
          onDefer={skipForNow}
        >
          {(back) =>
            draft?.action === "scan" ? (
              <ScanLaunch
                onboarding="welcome"
                initialRepositoryId={
                  result?.repositories.length === 1
                    ? result.repositories[0].id
                    : undefined
                }
                onAccepted={(runId) => {
                  if (draft.visit === visit.current) {
                    setResult({
                      kind: "scan",
                      runId,
                      offerReviews: result?.kind !== "reviews" && !confirmedReviews,
                    });
                  }
                }}
                onSkip={back}
              />
            ) : draft?.action === "reviews" ? (
              <FirstUseReviews
                onSelectionCountChange={setReviewCount}
                onBack={back}
                onActivated={() => {
                  reviewsActivated.current = true;
                  recordReviews();
                }}
                onComplete={(repositories) => {
                  if (draft.visit === visit.current) {
                    setResult({ kind: "reviews", repositories });
                    setDraft(null);
                  }
                }}
              />
            ) : result ? (
              <FirstUseReviewConfirmation
                repositories={result.repositories.map((repo) => repo.name)}
                onStartScan={() => select("scan")}
                onViewOverview={() =>
                  void navigate("/overview", {
                    state: { focusOverviewHeading: true },
                  })
                }
              />
            ) : null
          }
        </FirstScanJourney>
      )}
    </WelcomeContext.Provider>
  );
}

function useScanDiscovery(enabled: boolean, mode?: "welcome") {
  const cloud = useCloud();
  const retryDiscovery = useRef(false);
  const discoveryPolling = useRef({ attempts: 0, interval: 2_000 });
  const scanDiscovery = useQuery({
    queryKey: onboardingDiscoveryKey(cloud, mode),
    queryFn: async (context) => {
      // Each call returns status immediately. Repository enumeration and the
      // authorized history reads continue in Aardvark beyond this MCP request.
      if (retryDiscovery.current) discoveryPolling.current.attempts = 0;
      const welcomeSignal = mode === "welcome" ? context.signal : undefined;
      const discovery = await securityClient.request({
        operation: "onboarding_discovery",
        parameters: { query: { retry: retryDiscovery.current } },
      });
      retryDiscovery.current = false;
      if (discovery.status === "loading") {
        // Back off 2/4/8/15 seconds, with jitter so waiting tabs do not poll together.
        const delay = Math.min(
          2_000 * 2 ** Math.min(discoveryPolling.current.attempts++, 3),
          15_000,
        );
        discoveryPolling.current.interval = delay * (0.8 + Math.random() * 0.2);
      } else {
        discoveryPolling.current.attempts = 0;
      }
      if (welcomeSignal && discovery.status === "ready" && discovery.has_scans) {
        return {
          ...discovery,
          has_scans: await hasVisibleScanRun(
            securityClient,
            context.client,
            cloud,
            welcomeSignal,
          ),
        };
      }
      return discovery;
    },
    refetchInterval: (query) =>
      query.state.data?.status === "loading" && !query.state.error
        ? discoveryPolling.current.interval
        : false,
    // Reuse the authorized history result across Overview and Findings redirects.
    staleTime: 60_000,
    enabled,
  });
  return { ...scanDiscovery, retryDiscovery };
}

function LegacyOnboarding({
  children,
  enabled = true,
}: {
  children: ReactNode;
  enabled?: boolean;
}) {
  const cloud = useCloud();
  const location = useLocation();
  const navigate = useNavigate();
  // Direct links remain usable even before the introduction has been dismissed.
  const [entry] = useState(() =>
    !location.search &&
    ["/", "/overview", "/findings"].includes(location.pathname)
      ? location.pathname
      : null,
  );
  const atEntry = location.pathname === entry && !location.search;
  const [initialized, setInitialized] = useState(false);
  const [flow, setFlow] = useState<"setup" | "welcome" | null>(null);
  const scanDiscovery = useScanDiscovery(
    enabled &&
      atEntry &&
      !initialized &&
      cloud.onboarding?.status === "unseen" &&
      cloud.onboarding.hasScans == null &&
      cloud.githubConnected !== false,
  );
  const discoveryDisabled = scanDiscovery.data?.status === "disabled";
  const hasScans =
    cloud.onboarding?.status === "unseen"
      ? (cloud.onboarding.hasScans ??
        (scanDiscovery.data?.status === "ready"
          ? scanDiscovery.data.has_scans
          : null) ??
        null)
      : null;
  // Keep the landing page unmounted until its onboarding decision is ready, so
  // discovery cannot replace a page the user has already started interacting with.
  const awaitingDiscovery =
    enabled &&
    atEntry &&
    !initialized &&
    !discoveryDisabled &&
    hasScans !== true &&
    cloud.onboarding?.status === "unseen" &&
    cloud.githubConnected !== false;
  useEffect(() => {
    if (!enabled || initialized || !atEntry || cloud.onboarding == null) return;
    if (cloud.onboarding.status === "unseen") {
      if (cloud.githubConnected === false) {
        setFlow("setup");
      } else if (!discoveryDisabled) {
        if (hasScans === null) return;
        setFlow(hasScans ? "welcome" : "setup");
      }
    }
    setInitialized(true);
  }, [
    enabled,
    cloud.onboarding,
    cloud.githubConnected,
    atEntry,
    initialized,
    hasScans,
    discoveryDisabled,
  ]);
  useEffect(() => {
    if (
      (!initialized && !atEntry) ||
      !["/", "/overview", "/findings"].includes(location.pathname)
    ) {
      // Host navigation, including filters, wins over a delayed discovery result.
      // After initialization, allow the landing page's normal route redirects.
      setInitialized(true);
      setFlow(null);
    }
  }, [atEntry, initialized, location.pathname]);

  // Remembering dismissal is best-effort; a failed save must not interrupt the
  // destination page after the user dismisses onboarding or starts a scan.
  const saveOnboarding = useSaveOnboarding();
  const dismiss = () => {
    setInitialized(true);
    setFlow(null);
    saveOnboarding("dismissed");
    void navigate(findingsLocation, { replace: true });
  };

  return (
    <>
      {awaitingDiscovery ? (
        <div className="flex min-h-64 flex-1 flex-col items-center justify-center gap-4 p-8">
          {(scanDiscovery.isError || scanDiscovery.data?.status === "failed") &&
          !scanDiscovery.isFetching ? (
            <RequestError
              retry={() => {
                scanDiscovery.retryDiscovery.current = true;
                return scanDiscovery.refetch();
              }}
            >
              <FormattedMessage
                id="security.onboarding.discovery.error"
                defaultMessage="GitHub repositories couldn’t be loaded."
                description="Repository discovery failed before choosing the onboarding flow"
              />
            </RequestError>
          ) : (
            <WorkbenchState loading variant="inline">
              <FormattedMessage
                id="security.onboarding.discovery.loading"
                defaultMessage="Loading GitHub repositories…"
                description="Repository discovery is running after the Security plugin has loaded"
              />
            </WorkbenchState>
          )}
        </div>
      ) : enabled && flow === "setup" ? (
        <ScanLaunch
          onboarding
          onStarted={() => {
            // Keep setup mounted until navigation commits, so the old landing
            // route cannot redirect over the new scan route.
            setInitialized(true);
            saveOnboarding("completed");
          }}
          onSkip={dismiss}
        />
      ) : (
        <div
          className="flex min-h-0 flex-1 flex-col gap-[inherit]"
          inert={enabled && flow === "welcome"}
        >
          {children}
        </div>
      )}
      <Modal
        open={enabled && flow === "welcome"}
        onOpenChange={(open) => {
          if (!open) dismiss();
        }}
      >
        <Modal.Content portalClassName="df-modal-portal" maxWidth={480}>
          <Modal.Body>
            <div className="mb-4 flex items-center gap-1.5 text-sm font-semibold">
              <WorkbenchDaybreakIcon />
              Daybreak
            </div>
            <Modal.Title>
              <FormattedMessage
                id="security.onboarding.daybreak.welcome"
                defaultMessage="Secure your code for the frontier"
                description="Plugin welcome dialog title"
              />
            </Modal.Title>
            <Modal.Description>
              <FormattedMessage
                id="security.onboarding.daybreak.welcome.body"
                defaultMessage="Find, validate, and fix vulnerabilities with Daybreak, so you can ship more secure code."
                description="Plugin welcome dialog description"
              />
            </Modal.Description>
          </Modal.Body>
          <Modal.Footer>
            <Button onClick={dismiss}>
              <FormattedMessage
                id="security.onboarding.viewFindings"
                defaultMessage="View findings"
                description="Dismiss welcome and open Findings"
              />
            </Button>
          </Modal.Footer>
        </Modal.Content>
      </Modal>
    </>
  );
}
