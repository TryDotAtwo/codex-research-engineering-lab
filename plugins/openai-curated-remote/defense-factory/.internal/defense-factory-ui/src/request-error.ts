// The MCP request was dispatched, but the connection closed or the reply timed out.
export class LostToolReplyError extends Error {}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function requiresGithubAuthorization(error: unknown): boolean {
  return isRecord(error) && error.code === "github_auth_required";
}

export function requestFailed(result: {
  isError?: boolean;
  structuredContent?: unknown;
}): boolean {
  // A successful tool transport does not override an upstream operation failure.
  return (
    result.isError === true ||
    (isRecord(result.structuredContent) &&
      isRecord(result.structuredContent.error))
  );
}

export function requestErrorCode(content: unknown): string | undefined {
  if (!isRecord(content) || !isRecord(content.error)) return undefined;
  const error = content.error;
  // Older handlers project connector codes directly onto the error.
  if (typeof error.code === "string") return error.code;
  if (!isRecord(error.body)) return undefined;
  const detail = isRecord(error.body.error)
    ? error.body.error
    : error.body.detail;
  if (!isRecord(detail)) return undefined;
  const code = detail.code;
  return typeof code === "string" ? code : undefined;
}

export type ScanLaunchFailure =
  | "invalid_scope"
  | "unsupported_environment"
  | "target_unavailable"
  | "repository_unavailable"
  | "model_access_unavailable";

export function requestScanLaunchFailure(
  content: unknown,
): ScanLaunchFailure | undefined {
  if (!isRecord(content) || !isRecord(content.error)) return undefined;
  const { status, body } = content.error;
  if (!isRecord(body)) return undefined;
  if (
    status === 422 &&
    Array.isArray(body.detail) &&
    body.detail.some(
      (item) =>
        isRecord(item) && Array.isArray(item.loc) && item.loc.includes("scope"),
    )
  )
    return "invalid_scope";
  // Only classify documented launch errors. Never render arbitrary API detail,
  // validation input, environment fields, or exception text in the UI.
  // Source: aardvark/routers/workflow_runs/{launch,model_access}.py.
  if (status === 400) {
    if (requestErrorCode(content) === "UnsupportedEnvironment")
      return "unsupported_environment";
    if (body.detail === "Workflow launch target could not be resolved")
      return "target_unavailable";
    if (body.detail === "Repository could not be resolved")
      return "repository_unavailable";
  }
  if (status === 503 && body.detail === "Workflow model access is unavailable")
    return "model_access_unavailable";
  return undefined;
}

export function requestErrorStatus(
  content: unknown,
  meta?: Record<string, unknown>,
): number | undefined {
  // The host removes the HTTP status when it forwards a tunnel policy denial.
  if (
    meta?.["openai/tool_error_kind"] === "tunnel_client_network_access_denied"
  )
    return 403;
  const hostStatus = meta?.["openai/http_status"];
  if (typeof hostStatus === "number") return hostStatus;
  if (!isRecord(content) || !isRecord(content.error)) return undefined;
  const status = content.error.status;
  return typeof status === "number" ? status : undefined;
}

export function requestFundingErrorMessage(
  content: unknown,
): string | undefined {
  if (
    !isRecord(content) ||
    !isRecord(content.error) ||
    content.error.status !== 402 ||
    !isRecord(content.error.body) ||
    !isRecord(content.error.body.error)
  ) {
    return undefined;
  }
  const code = requestErrorCode(content);
  if (code !== "insufficient_scan_balance" && code !== "scan_funds_held") {
    return undefined;
  }
  // These admission errors explicitly carry Aardvark's customer-facing message.
  const message = content.error.body.error.message;
  return typeof message === "string" && message.trim() ? message : undefined;
}

export function requestErrorFromException(error: unknown) {
  // Temporary workaround: call_mcp flattens MCP tool errors into exception text.
  // Remove after openai/openai#1606255 is deployed and verified in ChatGPT.
  if (!(error instanceof Error)) return undefined;
  const match = error.message.match(/\bHTTP ([45]\d{2}):\s*([\s\S]*)$/);
  if (!match) return undefined;
  let body: unknown = match[2];
  try {
    body = JSON.parse(match[2]);
  } catch {
    // Plain-text and empty upstream bodies still carry a useful HTTP status.
  }
  return { error: { status: Number(match[1]), body } };
}
