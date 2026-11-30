import type { ReactNode } from "react";
import { useIntl } from "react-intl";
import { useLocation, type To } from "react-router";

import { collectionRepositorySearch } from "./collection-navigation";
import { AppLink } from "../link";
import { NavigationFeedback } from "../ui";

type Breadcrumb = {
  label: ReactNode;
  to?: To;
  title?: string;
  state?: unknown;
  wrapLabel?: boolean;
};

/** Page hierarchy for details and collections. */
export function WorkbenchBreadcrumbs({ items }: { items: Breadcrumb[] }) {
  const intl = useIntl();
  if (items.length < 2) return null;
  return (
    <nav
      className="min-w-0 text-[14px] leading-5"
      aria-label={intl.formatMessage({
        id: "codex.security.workbench.navigation.breadcrumb.aria_label",
        defaultMessage: "Daybreak page navigation",
        description: "Accessible label for Security page breadcrumbs.",
      })}
    >
      <ol className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        {items.map((item, index) => (
          <li
            key={index}
            className="flex min-w-0 max-w-full items-center gap-2"
          >
            {index > 0 && (
              <span aria-hidden="true" className="text-tertiary">
                /
              </span>
            )}
            {item.to ? (
              <NavigationFeedback active={index === items.length - 2}>
                <AppLink
                  to={item.to}
                  state={item.state}
                  title={item.title}
                  className="truncate rounded-sm text-secondary hover:text-default hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  {item.label}
                </AppLink>
              </NavigationFeedback>
            ) : index < items.length - 1 ? (
              <div className="min-w-0" title={item.title}>
                {item.label}
              </div>
            ) : (
              <span
                aria-current={index === items.length - 1 ? "page" : undefined}
                title={item.title}
                className={`font-semibold text-default ${
                  item.wrapLabel
                    ? "min-w-0 wrap-anywhere"
                    : "max-w-[min(32rem,65vw)] truncate"
                }`}
              >
                {item.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function DetailBreadcrumbs({
  collection,
  parent,
  label,
  title,
  wrapLabel,
}: {
  collection: "repositories" | "findings" | "scans";
  parent?: Breadcrumb;
  label: ReactNode;
  title?: string;
  wrapLabel?: boolean;
}) {
  const intl = useIntl();
  const location = useLocation();
  const collectionSearch = collectionRepositorySearch(location);
  const labels = {
    repositories: intl.formatMessage({
      id: "defenseFactory.navigation.repositories",
      defaultMessage: "Repositories",
      description: "Navigation tab for configured repositories.",
    }),
    findings: intl.formatMessage({
      id: "codex.security.workbench.navigation.findings.label",
      defaultMessage: "Findings",
      description: "Navigation label for Security findings.",
    }),
    scans: intl.formatMessage({
      id: "codex.security.workbench.navigation.scans.label",
      defaultMessage: "Scans",
      description: "Navigation label for Security scan history.",
    }),
  };
  return (
    <WorkbenchBreadcrumbs
      items={[
        {
          label: labels[collection],
          to: {
            pathname: "/" + collection,
            search: collectionSearch,
          },
        },
        ...(parent ? [parent] : []),
        { label, title, wrapLabel },
      ]}
    />
  );
}
