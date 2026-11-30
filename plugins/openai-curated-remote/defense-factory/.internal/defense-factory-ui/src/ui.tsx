import { Markdown, defaultUrlTransform } from "@oai/ds/ui/markdown";
import { TextLink } from "@oai/ds/ui/text-link";
import { useContext, type ComponentProps, type ReactNode } from "react";
import { FormattedDate, FormattedMessage } from "react-intl";

import { NavigationErrorContext } from "./app-context";
import { ActionError } from "./action-error";
import { ExternalLink } from "./link";
import { RequestError, RequestRetry } from "./request-state";

export { ActionError } from "./action-error";
export { RequestError, RequestRetry, RequestState } from "./request-state";

function ReportLink({
  node: _node,
  children,
  ...props
}: ComponentProps<"a"> & { node?: unknown }) {
  if (!props.href) return <>{children}</>;
  return (
    <TextLink {...props} as={ExternalLink}>
      {children}
    </TextLink>
  );
}

const reportComponents = { a: ReportLink };

export function RefreshError({
  retry,
  retrying,
  children,
  loadingStyle,
}: {
  retry: () => unknown;
  retrying?: boolean;
  children?: ReactNode;
  loadingStyle?: "spinner" | "skeleton";
}) {
  const message = children ?? (
    <FormattedMessage
      id="defenseFactory.request.error.refreshRetry"
      defaultMessage="Refresh failed · Retry"
      description="Compact recovery action in the existing footer or subtitle of a Security component showing previously loaded data. Retries only that component's request."
    />
  );
  return (
    <span role="status" className="inline-flex items-center">
      <span className="sr-only">{message}</span>
      <RequestRetry
        loadingStyle={loadingStyle}
        retry={retry}
        retrying={retrying}
        description={message}
      />
    </span>
  );
}

export function NavigationFeedback({
  children,
  active = true,
  loadingStyle,
}: {
  children: ReactNode;
  active?: boolean;
  loadingStyle?: "spinner" | "skeleton";
}) {
  const navigation = useContext(NavigationErrorContext);
  return (
    <ActionError
      error={active ? navigation?.error : null}
      message={
        <>
          <FormattedMessage
            id="defenseFactory.request.error.navigationSync"
            defaultMessage="This page is open, but its address couldn’t be updated."
            description="Error anchored to Security navigation when the optional host address synchronization fails. The local page remains usable."
          />
          {navigation ? (
            <RequestRetry
              loadingStyle={loadingStyle}
              retry={navigation.retry}
              retrying={navigation.retrying}
            />
          ) : null}
        </>
      }
    >
      {children}
    </ActionError>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-40 items-center justify-center p-8 text-secondary">
      {children}
    </div>
  );
}

export function SaveError() {
  return (
    <RequestError>
      <FormattedMessage
        id="defenseFactory.request.error.save"
        defaultMessage="Changes couldn’t be saved. Please try again."
        description="Inline error next to Security finding controls after saving fails. The current editor remains open and keeps the user's draft."
      />
    </RequestError>
  );
}

export function DateTime({
  value,
  timeZoneName,
}: {
  value: string | null | undefined;
  timeZoneName?: Intl.DateTimeFormatOptions["timeZoneName"];
}) {
  return value ? (
    <FormattedDate
      value={value}
      year="numeric"
      month="short"
      day="numeric"
      hour="numeric"
      minute="2-digit"
      timeZoneName={timeZoneName}
    />
  ) : (
    <>—</>
  );
}

export function Report({
  children,
  baseUrl,
  rootUrl,
  breakNewLines = false,
}: {
  children: string;
  baseUrl?: string;
  rootUrl?: string;
  breakNewLines?: boolean;
}) {
  // Reports are repository-controlled content. Render text/links, never remote images or raw HTML.
  return (
    <Markdown
      className="df-report"
      breakNewLines={breakNewLines}
      skipHtml
      disallowedElements={["img"]}
      components={reportComponents}
      urlTransform={(url) => {
        const safeUrl = defaultUrlTransform(url);
        if (!safeUrl || (!baseUrl && safeUrl.startsWith("#"))) return safeUrl;
        try {
          if (rootUrl && safeUrl.startsWith("/") && !safeUrl.startsWith("//"))
            return new URL(`.${safeUrl}`, rootUrl).href;
          // Without a source document, a file path would open inside the widget.
          const target =
            !baseUrl && safeUrl.startsWith("//") ? `https:${safeUrl}` : safeUrl;
          const resolved = new URL(target, baseUrl);
          return resolved.hostname.endsWith(".web-sandbox.oaiusercontent.com")
            ? ""
            : resolved.href;
        } catch {
          return "";
        }
      }}
    >
      {children}
    </Markdown>
  );
}

export function repositoryLabel(url: string) {
  return url.replace(/^https:\/\/github\.com\//, "").replace(/\.git$/, "");
}
