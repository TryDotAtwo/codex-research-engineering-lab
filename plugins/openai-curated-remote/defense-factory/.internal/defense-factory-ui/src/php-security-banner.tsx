import { InfoCircle } from "@oai/ds/icons/info-circle";
import { X } from "@oai/ds/icons/x";
import { TextLink } from "@oai/ds/ui/text-link";
import { useEffect, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { useCloud } from "./app-context";
import { securityClient } from "./client";
import { ExternalLink } from "./link";
import {
  getDiscoveryConnectorIds,
  loadRepositoryCatalogPage,
} from "./repository-catalog";
import { WorkbenchButton } from "./workbench/controls";

export function PhpSecurityBanner() {
  const cloud = useCloud();
  if (
    cloud.phpSecurityAdvisoryEnabled !== true ||
    cloud.access !== "allowed" ||
    !cloud.identity?.workflowsEnabled ||
    cloud.githubConnected === false
  )
    return null;

  const dismissalKey = `defense-factory:php-security-advisory:v1:${JSON.stringify(
    [cloud.accountId, cloud.identity.workspaceId, cloud.identity.userId],
  )}`;
  return <PhpSecurityNotice key={dismissalKey} dismissalKey={dismissalKey} />;
}

function PhpSecurityNotice({ dismissalKey }: { dismissalKey: string }) {
  const intl = useIntl();
  const cloud = useCloud();
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(dismissalKey) === "dismissed";
    } catch {
      return false;
    }
  });
  const [hasPhpRepository, setHasPhpRepository] = useState(false);
  const checkKey = `${dismissalKey}:repository-check`;
  useEffect(() => {
    if (dismissed) return;
    async function checkRepositories() {
      try {
        const saved = localStorage.getItem(checkKey);
        if (saved !== null) {
          if (saved === "php") setHasPhpRepository(true);
          return;
        }
        const sources = getDiscoveryConnectorIds(cloud).map((connectorId) => ({
          connectorId,
          page: 1,
        }));
        if (sources.length === 0) return;
        // Save before fetching: failed or interrupted attempts must not repeat.
        localStorage.setItem(checkKey, "checked");
        const page = await loadRepositoryCatalogPage(
          securityClient,
          sources,
          "language:PHP",
        );
        const hasPhp = page.repositories.some(
          (repository) => repository.language?.toLowerCase() === "php",
        );
        setHasPhpRepository(hasPhp);
        if (hasPhp) localStorage.setItem(checkKey, "php");
      } catch {
        // This optional notice must not interrupt the page.
      }
    }
    void checkRepositories();
  }, [checkKey, cloud, dismissed]);
  if (dismissed || !hasPhpRepository) return null;

  return (
    <aside
      className="flex w-full items-start gap-3 rounded-xl border border-token-border-light bg-token-bg-secondary-surface px-4 py-3 text-sm leading-5 text-secondary"
      aria-label={intl.formatMessage({
        id: "defenseFactory.phpAdvisory.banner.label",
        defaultMessage: "PHP security advisory",
        description:
          "Accessible name of a dismissible notice above Codex Security Cloud pages for users with PHP repositories. It links to security guidance, not a confirmed finding.",
      })}
    >
      <InfoCircle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <p className="min-w-0 flex-1 py-0.5">
        <FormattedMessage
          id="defenseFactory.phpAdvisory.banner.message"
          defaultMessage="A PHP vulnerability may affect your repositories. <guidance>Read our guidance</guidance> to check affected versions and next steps."
          description="Notice for users with PHP repositories in Codex Security Cloud. The PHP version is unknown: preserve the uncertainty in 'may'. The guidance tag links to a blog post about affected versions and actions."
          values={{
            guidance: (chunks) => (
              <TextLink
                as={ExternalLink}
                href="https://openai.com/index/coordinated-disclosure-of-critical-vulnerabilities"
              >
                {chunks}
              </TextLink>
            ),
          }}
        />
      </p>
      <WorkbenchButton
        color="ghostSecondary"
        size="iconCircleSm"
        aria-label={intl.formatMessage({
          id: "defenseFactory.phpAdvisory.button.dismiss.label",
          defaultMessage: "Dismiss PHP security advisory",
          description:
            "Accessible label for the close button on the PHP advisory in Codex Security Cloud. Hides this advisory for the current user and workspace in this browser.",
        })}
        onClick={() => {
          setDismissed(true);
          try {
            localStorage.setItem(dismissalKey, "dismissed");
          } catch {
            // Storage can be unavailable in an embedded host. Keep this visit dismissed.
          }
        }}
      >
        <X className="size-4" aria-hidden="true" />
      </WorkbenchButton>
    </aside>
  );
}
