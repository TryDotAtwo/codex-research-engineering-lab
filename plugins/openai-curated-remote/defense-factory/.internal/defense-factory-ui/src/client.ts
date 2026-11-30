import {
  App,
  applyDocumentTheme,
  applyHostFonts,
  applyHostStyleVariables,
} from "@modelcontextprotocol/ext-apps";
import type { ScannerSelectionRequest } from "./scanner-selection-request";
import type {
  DefenseFactoryBridge,
  ScannerSetupRequest,
  EndorConnectionIntent,
  ScannerImportIntent,
  ScannerImportResult,
} from "./native-imports";
import { AppLogger } from "@oai/first-party-plugin-bridge/logging";
import { createFirstPartyPluginBridge } from "@oai/first-party-plugin-bridge/plugin";
import { focusManager } from "@tanstack/react-query";
import { z } from "zod";

import { securityEventForVersion } from "./analytics-transport";
import type {
  DefenseFactoryBackendBootstrap,
  DefenseFactoryBootstrap,
  DefenseFactoryClient,
  DefenseFactoryFile,
  DefenseFactoryOperation,
  DefenseFactoryProductEvent,
  DefenseFactoryRequest,
  DefenseFactoryResponse,
} from "./contract";
import { normalizeHostLocale } from "./host-locale";
import {
  isFindingFixReviewSurface,
  receiveFindingFixReview,
  resetFindingFixReview,
  type FixCardSelection,
} from "./finding-fix-review-surface";
import {
  requestErrorCode,
  requestErrorStatus,
  requestFailed,
  requestErrorFromException,
  requestFundingErrorMessage,
  requestScanLaunchFailure,
  type ScanLaunchFailure,
} from "./request-error";

declare const DEFENSE_FACTORY_VERSION: string;
const app = new App(
  { name: "Daybreak", version: DEFENSE_FACTORY_VERSION },
  { availableDisplayModes: ["inline", "fullscreen"] },
  { autoResize: isFindingFixReviewSurface(), strict: true },
);
const logger = new AppLogger(app, "security-cloud");
type HostContext = ReturnType<App["getHostContext"]>;

// The MCP app contract and the shared stylesheet name these roles differently.
const hostColorTokens = {
  "--color-text": "--color-text-primary",
  "--color-text-emphasis": "--color-text-primary",
  "--color-surface": "--color-background-primary",
  "--color-ring": "--color-ring-primary",
} as const;

const contextListeners = new Set<(context: HostContext) => void>();
let connection: Promise<void> | undefined;
let defenseFactoryBridge: ReturnType<
  typeof createFirstPartyPluginBridge<DefenseFactoryBridge>
>;

function applyContext(context: HostContext): void {
  // A retained guest can still have a visible document after its host switches chats.
  // Clear the override when visible so older hosts and background tabs use document visibility.
  focusManager.setFocused(
    context?.["openai/surfaceVisible"] === false ? false : undefined,
  );
  if (context?.theme != null) applyDocumentTheme(context.theme);
  const variables = context?.styles?.variables;
  if (variables != null) applyHostStyleVariables(variables);
  for (const [token, hostToken] of Object.entries(hostColorTokens)) {
    document.documentElement.style.setProperty(
      token,
      variables?.[hostToken] ?? "",
    );
  }
  if (context?.styles?.css?.fonts != null) {
    applyHostFonts(context.styles.css.fonts);
  }
  // Fullscreen hosts can overlay navigation and the composer on the app.
  // Reapply every edge when the host changes its layout or display mode.
  if (context?.safeAreaInsets) {
    for (const edge of ["top", "right", "bottom", "left"] as const) {
      document.documentElement.style.setProperty(
        `--df-safe-area-inset-${edge}`,
        `${context.safeAreaInsets[edge]}px`,
      );
    }
  }
  contextListeners.forEach((listener) => listener(context));
}

app.onhostcontextchanged = () => applyContext(app.getHostContext());
if (isFindingFixReviewSurface()) {
  app.ontoolinput = () => resetFindingFixReview();
  app.ontoolcancelled = () => resetFindingFixReview(true);
  app.ontoolresult = receiveFindingFixReview;
}

function connect(): Promise<void> {
  connection ??= app
    .connect()
    .then(() => {
      defenseFactoryBridge =
        createFirstPartyPluginBridge<DefenseFactoryBridge>(app);
      defenseFactoryBridge?.onRpcBroken(() => {
        nativeSidebarRevision += 1;
        nativeSidebarKey = undefined;
        nativeSidebarActive = false;
        nativeSidebarNewScanAvailable = false;
        newScanInExpandedSidebar = false;
        nativeSidebarUsesDockLayout = false;
        for (const listener of nativeSidebarListeners) listener();
      });
      const context = app.getHostContext();
      applyContext(context);
      if (
        !isFindingFixReviewSurface() &&
        context?.displayMode !== "fullscreen" &&
        context?.availableDisplayModes?.includes("fullscreen")
      ) {
        // Request once so closing fullscreen does not immediately reopen it.
        // A declined display request must not interrupt the app connection.
        void app
          .requestDisplayMode({ mode: "fullscreen" })
          .catch((error: unknown) => {
            console.warn(
              "Daybreak could not open fullscreen.",
              error,
            );
          });
      }
    })
    .catch(async (error: unknown) => {
      // App.connect starts closing a failed handshake. Wait for transport
      // cleanup before allowing the UI's explicit Try again action to reconnect.
      try {
        await app.close();
      } finally {
        connection = undefined;
        defenseFactoryBridge = undefined;
      }
      throw error;
    });
  return connection;
}

const toolErrorCategory = z.enum([
  "cancelled",
  "unknown",
  "invalid_argument",
  "deadline_exceeded",
  "not_found",
  "already_exists",
  "permission_denied",
  "resource_exhausted",
  "failed_precondition",
  "aborted",
  "out_of_range",
  "unimplemented",
  "internal",
  "unavailable",
  "data_loss",
  "unauthenticated",
]);

export class DefenseFactoryRequestError extends Error {
  readonly code?: string;
  readonly status?: number;
  retryAt?: number;
  // Customer-facing reservation error, including the server's required amount.
  readonly fundingMessage?: string;
  readonly retryable?: boolean;
  readonly scanLaunchFailure?: ScanLaunchFailure;
  readonly category?: z.infer<typeof toolErrorCategory>;

  constructor(
    message: string,
    code?: string,
    status?: number,
    fundingMessage?: string,
    scanLaunchFailure?: ScanLaunchFailure,
    category?: z.infer<typeof toolErrorCategory>,
    retryable?: boolean,
  ) {
    super(message);
    this.name = "DefenseFactoryRequestError";
    this.code = code;
    this.status = status;
    this.fundingMessage = fundingMessage;
    this.scanLaunchFailure = scanLaunchFailure;
    this.category = category;
    this.retryable = retryable;
  }
}

async function callTool<Data>(
  name: string,
  args: Record<string, unknown>,
  options?: { timeout: number },
): Promise<Data> {
  try {
    await connect();
    // postMessage preserves nested undefined fields, but MCP arguments must be
    // JSON. Match HTTP serialization so optional query parameters are omitted.
    const jsonArgs: Record<string, unknown> = JSON.parse(JSON.stringify(args));
    const result = await app
      .callServerTool({ name, arguments: jsonArgs }, options)
      .catch((error: unknown) => {
        const content = requestErrorFromException(error);
        if (content) {
          throw new DefenseFactoryRequestError(
            error instanceof Error ? error.message : "Request failed",
            requestErrorCode(content),
            requestErrorStatus(content),
            requestFundingErrorMessage(content),
            requestScanLaunchFailure(content),
          );
        }
        throw error;
      });
    if (requestFailed(result)) {
      const detail = result.content
        .filter((item) => item.type === "text")
        .map((item) => item.text)
        .join("\n");
      const errorMetadata = z
        .object({
          category: toolErrorCategory,
          retryable: z.boolean().optional(),
        })
        .safeParse(result._meta?.["openai/sheep_error"]);
      const metadata = errorMetadata.success ? errorMetadata.data : undefined;
      throw new DefenseFactoryRequestError(
        detail || "The Daybreak request failed.",
        requestErrorCode(result.structuredContent),
        requestErrorStatus(result.structuredContent, result._meta),
        requestFundingErrorMessage(result.structuredContent),
        requestScanLaunchFailure(result.structuredContent),
        metadata?.category,
        metadata?.retryable,
      );
    }
    if (
      result.structuredContent == null ||
      !("data" in result.structuredContent)
    ) {
      throw new Error(
        "The Daybreak host returned an incomplete response.",
      );
    }
    return result.structuredContent.data as Data;
  } catch (error) {
    // Server messages and request arguments can contain repository or finding data.
    logger.error("Security Cloud request failed", {
      tool: name,
      version: DEFENSE_FACTORY_VERSION,
      errorName: error instanceof Error ? error.name : typeof error,
      status:
        error instanceof DefenseFactoryRequestError ? error.status : undefined,
      code:
        error instanceof DefenseFactoryRequestError ? error.code : undefined,
    });
    throw error;
  }
}

export function reportUiError(
  source: "react" | "window" | "unhandledrejection",
  error: unknown,
): void {
  // A render can fail before bootstrap connects. Use the same host connection;
  // reporting must never cause another unhandled rejection or send raw error data.
  void connect()
    .then(() => {
      logger.error("Security Cloud UI crashed", {
        source,
        version: DEFENSE_FACTORY_VERSION,
        errorName: error instanceof Error ? error.name : typeof error,
      });
    })
    .catch(() => {});
}

export const securityClient: DefenseFactoryClient = {
  request<Operation extends DefenseFactoryOperation>(
    request: DefenseFactoryRequest<Operation>,
  ): Promise<DefenseFactoryResponse<Operation>> {
    const { operation, ...args } = request;
    if (
      operation === "workflow_scan_progress" ||
      operation === "monitoring_scan_progress"
    ) {
      const tool =
        operation === "workflow_scan_progress"
          ? "workflow_get"
          : "monitoring_scan_get";
      return callTool(
        `defense_factory_${tool}`,
        { ...args, view: "progress" },
        { timeout: 10_000 },
      );
    }
    return callTool(`defense_factory_${operation}`, args);
  },
};

type ScannerProvider = Extract<
  ScannerImportIntent,
  { operation: "preview" }
>["provider"];
export type ScannerSnapshot = Pick<
  Extract<ScannerImportIntent, { operation: "preview" }>,
  "provider" | "link_id" | "project_id" | "wiz_filters"
>;

async function scannerRequest(
  intent: ScannerImportIntent,
  expectedContext?: string,
): Promise<Exclude<ScannerImportResult, { status: "failed" }>> {
  const files = await getImportUploads();
  if (!files)
    throw new DefenseFactoryRequestError(
      "Private scanner import unavailable",
      "private_admission_unavailable",
      412,
    );
  try {
    const context = await files.getContext();
    if (context.nativeScannerImportVersion !== 1 || !files.scannerImport)
      throw new DefenseFactoryRequestError(
        "Private scanner import unavailable",
        "private_admission_unavailable",
        412,
      );
    if (
      expectedContext !== undefined &&
      context.context_version !== expectedContext
    )
      throw new DefenseFactoryRequestError(
        "Scanner context changed",
        "context_changed",
        409,
      );
    const result = await files.scannerImport(intent);
    if (result.status === "failed") {
      const failure = new DefenseFactoryRequestError(
        "Scanner request failed",
        result.code,
        result.httpStatus,
      );
      if (result.retryAfterMs)
        failure.retryAt = Date.now() + result.retryAfterMs;
      throw failure;
    }
    return result;
  } finally {
    await files.cancel().catch(() => {});
  }
}

export async function manageWizDevice(
  intent: Extract<
    ScannerImportIntent,
    { operation: "wizDeviceBegin" | "wizDevicePoll" | "wizDeviceDisconnect" }
  >,
) {
  const result = await scannerRequest(intent);
  if (result.status !== "wizDevice")
    throw new Error("Unexpected Wiz sign-in response");
  return result.device;
}

export function readWizAccounts() {
  return readScannerAccounts("wiz");
}
export async function readScannerAccounts(
  provider: ScannerProvider | "github",
) {
  const result = await scannerRequest({ operation: "connections", provider });
  if (
    result.status !== "connections" ||
    result.connection.provider !== provider
  )
    throw new Error("Unexpected scanner connections");
  return result.connection;
}
export async function hasScannerConnectionSheet(
  provider: ScannerProvider,
  firstConnection: boolean,
): Promise<boolean> {
  const files = await getImportUploads();
  if (!files) return false;
  try {
    const context = await files.getContext();
    if (provider === "endor") return context.nativeEndorConnectionVersion === 1;
    if (firstConnection && context.nativeScannerSetupReferenceVersion !== 1)
      return false;
    if (provider === "snyk") return context.nativeSnykConnectionVersion === 1;
    return context.nativeScannerConnectionVersion === 1;
  } finally {
    await files.cancel().catch(() => {});
  }
}

export async function connectSnykApiKey() {
  const bridge = await getDefenseFactoryBridge();
  if (typeof bridge.connectSnykApiKey !== "function") return "unavailable";
  using result = await bridge.connectSnykApiKey();
  return result.status;
}

export async function disconnectSnykApiKey(connectionId: string) {
  const bridge = await getDefenseFactoryBridge();
  if (typeof bridge.disconnectSnykApiKey !== "function") return "unavailable";
  using result = await bridge.disconnectSnykApiKey(connectionId);
  return result.status;
}

export async function manageEndorConnection(intent: EndorConnectionIntent) {
  const bridge = await getDefenseFactoryBridge();
  if (typeof bridge.manageEndorConnection !== "function") return "unavailable";
  using result = await bridge.manageEndorConnection(intent);
  return result.status;
}

export async function openScannerConnectionSheet(
  request: ScannerSetupRequest & { provider: "wiz" | "snyk" },
) {
  const bridge = await getDefenseFactoryBridge();
  if (typeof bridge.connectScanner !== "function")
    throw new Error("Scanner setup unavailable");
  using result = await bridge.connectScanner(request);
  return result.status;
}
export async function readSnykOrganizations(link_id: string) {
  const result = await scannerRequest({
    operation: "organizations",
    provider: "snyk",
    link_id,
  });
  if (result.status !== "organizations")
    throw new Error("Unexpected scanner organizations");
  return { organizations: result.organizations };
}
export async function readScannerProjects(
  provider: ScannerProvider,
  link_id: string,
  cursor?: string,
  org_id?: string,
) {
  const result = await scannerRequest({
    operation: "projects",
    provider,
    link_id,
    ...(cursor && { cursor }),
    ...(org_id && { org_id }),
  });
  if (result.status !== "projects")
    throw new Error("Unexpected scanner projects");
  return { projects: result.projects, next_cursor: result.next_cursor };
}

export async function readSnapshotFindings(
  target: ScannerSnapshot,
  cursor?: string,
  selection_token?: string,
) {
  const result = await scannerRequest({
    operation: "preview",
    ...target,
    ...(cursor && { cursor }),
    ...(selection_token && { selection_token }),
  });
  if (
    result.status !== "preview" ||
    (selection_token && result.selection_token !== selection_token)
  )
    throw new DefenseFactoryRequestError(
      "Scanner selection changed",
      "project_selection_changed",
      409,
    );
  return {
    selection_token: result.selection_token,
    findings: result.occurrences.map(({ id, title }) => ({ id, name: title })),
    next_cursor: result.next_cursor,
    ...(result.wiz_view && { wiz_view: result.wiz_view }),
  };
}

export async function readScannerImportCapabilities(
  provider: ScannerProvider | "github",
  link_id: string,
  contextVersion?: string,
) {
  const result = await scannerRequest(
    { operation: "capabilities", provider, link_id },
    contextVersion,
  );
  if (result.status !== "capabilities")
    throw new Error("Unexpected scanner capabilities");
  const { can_browse, can_submit, can_assess_after_import } = result;
  return {
    can_browse,
    can_submit,
    can_assess_after_import,
    ...(result.can_import_repository && {
      can_import_repository: true as const,
    }),
  };
}

export async function reviewScannerRepository(
  intent: Extract<ScannerImportIntent, { operation: "reviewRepository" }>,
  contextVersion: string,
) {
  const result = await scannerRequest(intent, contextVersion);
  if (result.status !== "repositoryReview")
    throw new Error("Unexpected repository review");
  return result.review;
}

export async function submitScannerRepository(
  intent: Extract<ScannerImportIntent, { operation: "submitRepository" }>,
  contextVersion: string,
) {
  const result = await scannerRequest(intent, contextVersion);
  if (result.status !== "repositoryProgress")
    throw new Error("Unexpected repository receipt");
  return result.progress;
}

export async function readScannerRepositoryStatus(
  request_id: string,
  provider?: "github",
) {
  const result = await scannerRequest({
    operation: "repositoryStatus",
    request_id,
    ...(provider && { provider }),
  });
  if (result.status !== "repositoryProgress")
    throw new Error("Unexpected repository receipt");
  return result.progress;
}

export async function stopScannerPublication(
  importId: string,
  contextVersion: string,
) {
  const result = await scannerRequest(
    {
      operation: "revokePublication",
      import_id: importId,
      context_version: contextVersion,
    },
    contextVersion,
  );
  if (result.status !== "revoked")
    throw new Error("Could not confirm that automatic sharing stopped");
}

export async function reviewGithubAdvisories(
  intent: Extract<ScannerImportIntent, { operation: "reviewGithubAdvisories" }>,
  contextVersion: string,
) {
  const result = await scannerRequest(intent, contextVersion);
  if (result.status !== "githubAdvisoryReview")
    throw new Error("GitHub advisory review unavailable");
  return result.review;
}

export async function reviewScannerImport(
  intent: Extract<
    ScannerImportIntent,
    { operation: "reviewSelection" | "reviewFile" }
  >,
  contextVersion: string,
) {
  const result = await scannerRequest(intent, contextVersion);
  if (result.status !== "review") throw new Error("Scanner review unavailable");
  return result.review;
}

export async function submitScannerSelection(
  request: ScannerSelectionRequest,
  recover: boolean,
) {
  const { context_version, ...submit } = request;
  const { provider, link_id, project_id, selection_token, request_id } = submit;
  async function send() {
    if (recover) {
      try {
        return await scannerRequest(
          {
            operation: "recover",
            provider,
            link_id,
            project_id,
            selection_token,
            request_id,
          },
          context_version,
        );
      } catch (error) {
        if (
          !(error instanceof DefenseFactoryRequestError) ||
          error.status !== 409 ||
          error.code !== "replay_original_submission"
        )
          throw error;
      }
    }
    return scannerRequest(submit, context_version);
  }
  const result = await send();
  if (result.status === "pending") return result;
  if (
    result.status !== "accepted" ||
    result.request_id !== request_id ||
    (request.publication && !result.publication_scope_recorded)
  )
    throw new Error("Unexpected scanner import receipt");
  return result;
}
export async function connectClient(): Promise<DefenseFactoryBootstrap> {
  const access = await callTool<DefenseFactoryBackendBootstrap>(
    "defense_factory_bootstrap",
    {},
  );
  const deepLink = z
    .object({ url: z.string() })
    .safeParse(app.getHostContext()?.["openai/deepLink"]);
  const bootstrap: DefenseFactoryBootstrap = {
    ...access,
    locale: normalizeHostLocale(app.getHostContext()?.locale),
    initialPath: deepLink.success ? deepLink.data.url : "/",
  };
  if (isFindingFixReviewSurface()) return bootstrap;
  if (access.access !== "allowed" || !access.identity?.workflowsEnabled) {
    if (
      access.identity?.workflowsEnabled &&
      (access.requiresSecurityAccess || access.requiresCodexCloud)
    ) {
      // Older hosts may not expose the role; keep the settings guidance neutral.
      bootstrap.isWorkspaceAdmin = await readWorkspaceAdmin();
    }
    return bootstrap;
  }

  // Host metadata is optional; Sheep authorizes every data operation.
  const [connections, workspaceName, hostAppUrl] = await Promise.all([
    readGithubConnections().catch(() => ({})),
    // Older hosts do not expose the display name; the UI uses generic copy.
    getDefenseFactoryBridge()
      .then((bridge) => bridge.getWorkspaceName())
      .catch(() => null),
    // Resolve once per bootstrap; older hosts retain local router links.
    getShareUrl("/").catch(() => undefined),
  ]);
  if (
    access.identity.workspaceId &&
    access.securityReviewBatchEnabled === true
  ) {
    // The host's workspace-name lookup populates the account roles used by PR setup.
    bootstrap.isWorkspaceAdmin = await readWorkspaceAdmin();
  }
  return { ...bootstrap, ...connections, workspaceName, hostAppUrl };
}

function readWorkspaceAdmin() {
  return getDefenseFactoryBridge()
    .then((bridge) => bridge.isWorkspaceAdmin())
    .catch(() => null);
}

async function readGithubConnections() {
  const bridge = await getDefenseFactoryBridge();
  using result = await bridge.getGithubConnections();
  return {
    // Only copy connection fields so host metadata cannot replace backend access.
    github: result.github && {
      status: result.github.status,
      connectorId: result.github.connectorId,
      reconnect: result.github.reconnect,
    },
    githubConnections: result.githubConnections?.map((connection) => ({
      status: connection.status,
      connectorId: connection.connectorId,
      reconnect: connection.reconnect,
      label: connection.label,
      isPublic: connection.isPublic,
    })),
  };
}

export function subscribeToHostContext(
  listener: (context: HostContext) => void,
): () => void {
  contextListeners.add(listener);
  return () => {
    contextListeners.delete(listener);
  };
}

// These operations are explicit host setup and platform capabilities; the iframe never gets
// an arbitrary authenticated URL fetch or account-credential API.
type NativeSidebar = Parameters<DefenseFactoryBridge["setSidebar"]>[0];
let nativeSidebarActive = false;
let nativeSidebarNewScanAvailable = false;
let newScanInExpandedSidebar = false;
let nativeSidebarUsesDockLayout = false;
let nativeSidebarRevision = 0;
let nativeSidebarKey: string | undefined;
const nativeSidebarListeners = new Set<() => void>();
const newScanListeners = new Set<(path: string) => void>();

export function subscribeToNewScan(listener: (path: string) => void) {
  newScanListeners.add(listener);
  return () => {
    newScanListeners.delete(listener);
  };
}

export function getNativeSidebarActive() {
  return nativeSidebarActive;
}

export function getNativeSidebarNewScanAvailable() {
  return nativeSidebarNewScanAvailable;
}

export function getNewScanInExpandedSidebar() {
  return newScanInExpandedSidebar;
}

export function getNativeSidebarUsesDockLayout() {
  return nativeSidebarUsesDockLayout;
}

function setNativeSidebarNewScanState(
  available: boolean,
  inExpandedSidebar: boolean,
  usesDockLayout: boolean,
) {
  if (
    available === nativeSidebarNewScanAvailable &&
    inExpandedSidebar === newScanInExpandedSidebar &&
    usesDockLayout === nativeSidebarUsesDockLayout
  ) {
    return;
  }
  nativeSidebarNewScanAvailable = available;
  newScanInExpandedSidebar = inExpandedSidebar;
  nativeSidebarUsesDockLayout = usesDockLayout;
  for (const listener of nativeSidebarListeners) listener();
}

export function subscribeToNativeSidebar(listener: () => void) {
  nativeSidebarListeners.add(listener);
  return () => {
    nativeSidebarListeners.delete(listener);
  };
}

/** Synchronize the existing plugin navigation with optional native presentation. */
export async function updateNativeSidebar(sidebar: NativeSidebar) {
  const key = JSON.stringify(sidebar);
  if (key === nativeSidebarKey) return;
  nativeSidebarKey = key;
  const revision = ++nativeSidebarRevision;
  // The host keeps its layout and expansion while replacing the navigation items.
  setNativeSidebarNewScanState(
    nativeSidebarNewScanAvailable &&
      sidebar?.newScan != null &&
      !sidebar.newScan.disabled,
    newScanInExpandedSidebar && sidebar?.newScan != null,
    nativeSidebarUsesDockLayout && sidebar != null,
  );
  const active = await getDefenseFactoryBridge()
    .then((bridge) =>
      bridge.setSidebar(
        sidebar,
        (available, inExpandedSidebar, layout) => {
          if (revision !== nativeSidebarRevision) return;
          setNativeSidebarNewScanState(
            available && sidebar?.newScan != null && !sidebar.newScan.disabled,
            inExpandedSidebar === true && sidebar?.newScan != null,
            layout === "dock" && sidebar != null,
          );
        },
        (path) => {
          if (revision !== nativeSidebarRevision) return;
          for (const listener of newScanListeners) listener(path);
        },
      ),
    )
    // Older hosts and disconnected sessions keep the embedded navigation usable.
    .catch(() => false);
  if (revision !== nativeSidebarRevision) return;
  // A transient host rejection must allow the same navigation to register again.
  if (!active) {
    nativeSidebarKey = undefined;
    setNativeSidebarNewScanState(false, false, false);
  }
  if (active === nativeSidebarActive) return;
  nativeSidebarActive = active;
  for (const listener of nativeSidebarListeners) listener();
}

async function getDefenseFactoryBridge() {
  await connect();
  if (defenseFactoryBridge == null)
    throw new Error("Daybreak is unavailable in this host");
  return defenseFactoryBridge;
}

export async function navigate(path: string): Promise<void> {
  await connect();
  // ChatGPT handles section changes inside the iframe; Codex can also sync its URL.
  if (!app.getHostCapabilities()?.experimental?.["openai/selfDeepLinks"])
    return;
  return openLink(`codex://mcp-app/self/open_defense_factory${path}`);
}

export async function chooseMonitoringEditors(
  emails: string[],
): Promise<string[] | null> {
  const bridge = await getDefenseFactoryBridge();
  using result = await bridge.chooseMonitoringEditors({ emails });
  return result.emails == null ? null : [...result.emails];
}

export async function openEnvironment(
  environmentId?: string,
  repository?: Parameters<
    DefenseFactoryBridge["openEnvironment"]
  >[0]["repository"],
): ReturnType<DefenseFactoryBridge["openEnvironment"]> {
  const bridge = await getDefenseFactoryBridge();
  using result = await bridge.openEnvironment({ environmentId, repository });
  return {
    environmentId: result.environmentId,
    environment: result.environment && {
      id: result.environment.id,
      label: result.environment.label,
      repos: [...result.environment.repos],
      github_connector_id: result.environment.github_connector_id,
      permissions: { can_write: result.environment.permissions.can_write },
    },
  };
}

export async function getWorkspaceCreditAction() {
  await connect();
  if (defenseFactoryBridge == null) return null;
  try {
    return await defenseFactoryBridge.getWorkspaceCreditAction();
  } catch (error) {
    // Cap'n Web reports a missing method on older hosts with this TypeError.
    if (
      error instanceof TypeError &&
      error.message === "'getWorkspaceCreditAction' is not a function."
    )
      return null;
    throw error;
  }
}

export async function manageWorkspaceCredits() {
  const bridge = await getDefenseFactoryBridge();
  return bridge.manageWorkspaceCredits();
}

export async function connectGithub(
  connectorId: string,
): Promise<{ didConnect: boolean }> {
  const bridge = await getDefenseFactoryBridge();
  using result = await bridge.connectGithub({ connectorId });
  return { didConnect: result.didConnect };
}

export async function openLink(url: string): Promise<void> {
  await connect();
  const result = await app.openLink({ url });
  if (result.isError) throw new Error("The link could not be opened.");
}

export async function updatePageChatContext(
  text: string | null,
): Promise<void> {
  await connect();
  if (!app.getHostCapabilities()?.updateModelContext?.text) return;
  await app.updateModelContext({
    content: text ? [{ type: "text", text }] : [],
  });
}

export async function draftProposedFixChange(
  selection: FixCardSelection,
  text: string,
) {
  await connect();
  if (!canStartConversation()) throw new Error("The composer is unavailable.");
  await updatePageChatContext(
    `The user selected the saved fix on /findings/${selection.findingId}. Read patch_id=${selection.patchId} with defense_factory_finding_fix_get and follow its edit_instructions if available.`,
  );
  const message = {
    role: "user" as const,
    content: [{ type: "text" as const, text }],
    _meta: { "openai/message": { target: "active", send: false } },
  };
  const result = await app.sendMessage(message);
  if (result.isError) throw new Error("The edit request could not be drafted.");
}

export function canStartConversation(): boolean {
  // Finding views render after bootstrap has completed the host handshake.
  const capabilities = app.getHostCapabilities();
  return (
    capabilities?.message?.text != null &&
    capabilities.experimental?.["openai/message"] != null
  );
}

export async function startConversation(
  text: string,
  target: "new" | "active" = "new",
  send = true,
): Promise<void> {
  await connect();
  const message = {
    role: "user" as const,
    content: [{ type: "text" as const, text }],
    _meta: { "openai/message": { target, send } },
  };
  const result = await app.sendMessage(message);
  if (result.isError) throw new Error("The message could not be sent.");
}

export async function downloadFile(file: DefenseFactoryFile): Promise<void> {
  if ("downloadUrl" in file) {
    await openLink(file.downloadUrl);
    return;
  }
  const bridge = await getDefenseFactoryBridge();
  await bridge.downloadFile(file);
}

export async function copyText(text: string): Promise<void> {
  const bridge = await getDefenseFactoryBridge();
  await bridge.copyText({ text });
}

export async function getShareUrl(
  path: string,
  webOrigin?: string,
): Promise<string> {
  try {
    const bridge = await getDefenseFactoryBridge();
    using result = await bridge.getShareUrl({ path });
    return result.url;
  } catch (error) {
    if (!webOrigin) throw error;
    // Inline cards can open links even when the host has no CSC plugin bridge.
    const url = new URL(
      "/mcp-app/connector_openai_defense_factory/open_defense_factory",
      webOrigin,
    );
    url.hash = path;
    return url.href;
  }
}

let securityAnalyticsVersion: Promise<number> | undefined;

/** Product logging must never fail the user's completed action. */
export function logSecurityEvent(event: DefenseFactoryProductEvent): void {
  const attributedEvent = { ...event };
  if (event.name !== "CodexSecurityBillingOptInViewed") {
    attributedEvent.data = { ...event.data, securityCloudSurface: "plugin" };
  }
  void getDefenseFactoryBridge()
    .then(async (bridge) => {
      securityAnalyticsVersion ??= Promise.resolve()
        .then(() => bridge.getSecurityAnalyticsVersion())
        .catch(() => 1);
      const supportedEvent = securityEventForVersion(
        attributedEvent,
        await securityAnalyticsVersion,
      );
      if (supportedEvent) await bridge.logSecurityEvent(supportedEvent);
    })
    .catch(() => {
      // The host can disappear when an action navigates out of the plugin.
    });
}

/** The caller owns the returned upload service and must dispose it when done. */
export async function getImportUploads() {
  await connect();
  if (defenseFactoryBridge == null) return null;
  try {
    return await defenseFactoryBridge.getImportFiles();
  } catch (error) {
    // Cap'n Web reports a missing method on older hosts with this TypeError.
    if (
      error instanceof TypeError &&
      error.message === "'getImportFiles' is not a function."
    )
      return null;
    throw error;
  }
}
