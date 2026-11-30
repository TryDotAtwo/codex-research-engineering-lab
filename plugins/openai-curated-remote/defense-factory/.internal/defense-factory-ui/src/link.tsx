import type { ComponentProps } from "react";
import { useState } from "react";
import { FormattedMessage } from "react-intl";
import {
  createPath,
  Link as RouterLink,
  useLinkClickHandler,
  useLocation,
  useResolvedPath,
} from "react-router";
import { useCloud } from "./app-context";
import { openLink } from "./client";
import { detailRepositorySearch } from "./workbench/collection-navigation";
import { ActionError } from "./action-error";

/** Native new-tab actions use the host URL; ordinary clicks stay in the router. */
export function AppLink({
  to,
  onClick,
  ...props
}: ComponentProps<typeof RouterLink>) {
  const { hostAppUrl } = useCloud();
  const path = useResolvedPath(to, { relative: props.relative });
  const location = useLocation();
  const repositoryReturnSearch = detailRepositorySearch(
    location,
    path.pathname,
  );
  const state = repositoryReturnSearch
    ? { ...props.state, repositoryReturnSearch }
    : props.state;
  const handleClick = useLinkClickHandler(to, { ...props, state });
  const url = hostAppUrl ? new URL(hostAppUrl) : undefined;
  if (url) url.hash = createPath(path);
  return (
    <RouterLink
      {...props}
      state={state}
      to={url?.href ?? to}
      onClick={(event) => {
        onClick?.(event);
        // The sandbox must let the app cancel ordinary clicks before its
        // external-link fallback runs (web-sandbox change #1556720).
        if (!event.defaultPrevented && !props.reloadDocument)
          handleClick(event);
      }}
    />
  );
}

/** Keep report links outside the sandbox and on the host's normal link-opening path. */
export function ExternalLink({
  href,
  children,
  onClick,
  openInNewTab = false,
  ...props
}: ComponentProps<"a"> & { openInNewTab?: boolean }) {
  const [failed, setFailed] = useState(false);
  return (
    <ActionError
      error={failed}
      message={
        <FormattedMessage
          id="defenseFactory.request.error.link"
          defaultMessage="The link couldn’t be opened. Please try again."
          description="Error anchored to an external report link when the host cannot open it. Clicking the link retries without exposing technical details."
        />
      }
    >
      <a
        {...props}
        href={href}
        onClick={(event) => {
          onClick?.(event);
          // Leave native new-tab, download, and document-fragment actions intact.
          if (
            event.defaultPrevented ||
            !href ||
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey ||
            props.download != null ||
            !/^[a-z][a-z\d+.-]*:/i.test(href)
          )
            return;
          event.preventDefault();
          setFailed(false);
          if (openInNewTab) {
            // Explicitly opt in: existing target="_blank" links still use
            // the host API, including its link-opening error handling.
            window.open(href, "_blank", "noopener,noreferrer");
            return;
          }
          void openLink(href).catch(() => setFailed(true));
        }}
      >
        {children}
      </a>
    </ActionError>
  );
}
