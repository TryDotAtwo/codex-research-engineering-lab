import { Code } from "@oai/ds/icons/code";
import { FormattedMessage } from "react-intl";

import { useRepositoryScope } from "../use-repository-selection";
import { WorkbenchLink } from "./controls";
import type { useProposedFixCountQuery } from "./proposed-fixes-query";
import { proposedFixStatuses } from "./suggested-fix";

export function FindingsProposedFixes({
  query,
}: {
  query: ReturnType<typeof useProposedFixCountQuery>;
}) {
  const scope = useRepositoryScope("id");
  const fixesSearch = new URLSearchParams({
    fix_status: proposedFixStatuses.join(","),
  });
  if (scope.values?.length) fixesSearch.set("repo_ids", scope.values.join(","));
  const { count, hasNextPage } = query;
  if (!count) return null;
  return (
    <aside className="flex items-center gap-3 rounded-[24px] border border-token-border-default bg-token-bg-primary py-4 ps-5 pe-3 shadow-[0_4px_16px_rgb(0_0_0/5%)]">
      <Code aria-hidden="true" className="size-6 shrink-0" />
      <p className="min-w-0 flex-1 text-[14px] leading-5 tracking-[-0.18px] text-token-text-secondary">
        {hasNextPage ? (
          <FormattedMessage
            id="codex.security.findings.proposedFixes.more"
            defaultMessage="Review proposed fixes to help reduce vulnerabilities in your code."
            description="Findings banner shown when reviewable fixes exist and the total is not yet known."
          />
        ) : (
          <FormattedMessage
            id="codex.security.findings.proposedFixes.count"
            defaultMessage="Review {count, plural, one {# proposed fix} other {# proposed fixes}} to help reduce vulnerabilities in your code."
            description="Findings banner reporting the number of reviewable fixes for the selected repositories."
            values={{ count }}
          />
        )}
      </p>
      <WorkbenchLink
        to={`/fixes?${fixesSearch}`}
        size="compact"
        className="rounded-full! px-2.5! text-[12px]! leading-4! sm:ms-5"
      >
        <FormattedMessage
          id="codex.security.findings.proposedFixes.view"
          defaultMessage="View fixes"
          description="Link from canonical Findings to the Fixes page."
        />
      </WorkbenchLink>
    </aside>
  );
}
