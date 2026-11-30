import { DesignSystemProvider } from "@oai/ds/ui/design-system-provider";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRoot } from "react-dom/client";
import { IntlProvider } from "react-intl";

import type { ComponentProps, ReactNode } from "react";

import { reportUiError } from "./client";

export function renderApp(
  view: ReactNode,
  linkComponent?: ComponentProps<typeof DesignSystemProvider>["linkComponent"],
) {
  window.addEventListener("error", (event) =>
    reportUiError("window", event.error),
  );
  window.addEventListener("unhandledrejection", (event) =>
    reportUiError("unhandledrejection", event.reason),
  );

  const root = document.getElementById("root");
  if (!root) throw new Error("Security UI root is missing");
  const queries = new QueryClient({
    defaultOptions: { queries: { retry: 1, staleTime: 15_000 } },
  });
  createRoot(root, {
    onUncaughtError(error) {
      reportUiError("react", error);
      console.error(error);
    },
  }).render(
    <IntlProvider locale="en" defaultLocale="en">
      <DesignSystemProvider
        radixPortalContainer={document.body}
        linkComponent={linkComponent}
      >
        <QueryClientProvider client={queries}>{view}</QueryClientProvider>
      </DesignSystemProvider>
    </IntlProvider>,
  );
}
