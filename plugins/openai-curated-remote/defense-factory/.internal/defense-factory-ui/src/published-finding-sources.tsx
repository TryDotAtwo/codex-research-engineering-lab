import { useFindingDetailUrls } from "./use-finding-detail-urls";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { defineMessages, FormattedMessage } from "react-intl";
import { useSearchParams } from "react-router";
import { z } from "zod";

import { useCloud } from "./app-context";
import { DefenseFactoryRequestError, securityClient } from "./client";
import type { DefenseFactoryResponse } from "./contract";
import { isFindingMembershipId } from "./published-finding";
import { RequestRetry } from "./ui";
import { WorkbenchButton, WorkbenchLink } from "./workbench/controls";
import { FindingMetadataRow } from "./workbench/finding-detail-layout";
import { findingProviderLabels } from "./workbench/finding-source-types";
import { importedLocationLabel } from "./workbench/private-imported-finding-detail";

type Member = DefenseFactoryResponse<"workspace_canonical_sources">["items"][number];

// Aardvark publishes this normalized scanner projection in the document's optional source field.
const scannerSource = z.object({
  packages: z.array(z.object({
    name: z.string().min(1),
    installed_version: z.string().nullish(),
  })).catch([]),
  advisory_ids: z.array(z.string().min(1)).catch([]),
  locations: z.array(z.object({
    path: z.string().min(1),
    start_line: z.number().int().positive().nullable().default(null),
    end_line: z.number().int().positive().nullable().default(null),
  })).catch([]),
});

const labels = defineMessages({
  packages: {
    id: "defenseFactory.publication.reportedPackages",
    defaultMessage: "Reported packages",
    description: "Packages and installed versions reported by the scanner in published evidence.",
  },
  advisories: {
    id: "defenseFactory.publication.advisories",
    defaultMessage: "Advisories",
    description: "Advisory identifiers reported by the scanner in published evidence.",
  },
  locations: {
    id: "defenseFactory.publication.reportedLocations",
    defaultMessage: "Reported locations",
    description: "Source locations reported by the scanner in published evidence.",
  },
  observationId: {
    id: "defenseFactory.publication.observationId",
    defaultMessage: "Observation ID",
    description: "Full identifier of the published scanner observation.",
  },
});

function Original({ member }: { member: Member }) {
  const { findingUrl } = useFindingDetailUrls();
  if (member.native_finding_id) {
    return (
      <WorkbenchLink
        title={member.native_finding_id}
        to={findingUrl(member.native_finding_id)}
      >
        <FormattedMessage
          id="defenseFactory.publication.nativeSource"
          defaultMessage="Open native finding {id}"
          description="Open the authorized native finding linked to this membership."
          values={{
            id: `${member.native_finding_id.slice(0, 8)}…${member.native_finding_id.slice(-8)}`,
          }}
        />
      </WorkbenchLink>
    );
  }
  if (member.source.kind !== "imported" || !member.published_evidence) return null;
  const { imported } = member.source;
  const evidence = member.published_evidence;
  const source = scannerSource.safeParse(evidence.source).data;
  const facts = [
    {
      label: labels.packages,
      values: source?.packages.map(({ name, installed_version }) =>
        installed_version ? `${name} ${installed_version}` : name,
      ),
    },
    { label: labels.advisories, values: source?.advisory_ids },
    { label: labels.locations, values: source?.locations.map(importedLocationLabel) },
  ];
  return (
    <article className="min-w-0 space-y-3 rounded-xl border border-token-border-light p-4 text-sm">
      <h3 className="font-semibold">{findingProviderLabels[imported.provider]}</h3>
      <dl className="space-y-2">
        {facts.map(({ label, values }) => values?.length ? (
          <FindingMetadataRow key={label.id} label={<FormattedMessage {...label} />}>
            <span className="[overflow-wrap:anywhere]">{values.join(", ")}</span>
          </FindingMetadataRow>
        ) : null)}
      </dl>
      <details className="min-w-0">
        <summary className="cursor-pointer text-secondary">
          <FormattedMessage
            id="defenseFactory.publication.sourceDocument"
            defaultMessage="View published evidence"
            description="Expand the workspace-visible evidence for this imported observation."
          />
        </summary>
        <div className="mt-3 space-y-3">
          <dl>
            <FindingMetadataRow label={<FormattedMessage {...labels.observationId} />}>
              <code className="text-xs [overflow-wrap:anywhere]">{imported.observation_id}</code>
            </FindingMetadataRow>
          </dl>
          <pre
            className="max-h-96 overflow-auto rounded-md bg-secondary p-3 text-xs whitespace-pre-wrap [overflow-wrap:anywhere]"
            tabIndex={0}
          >
            {JSON.stringify(evidence, null, 2)}
          </pre>
        </div>
      </details>
    </article>
  );
}

export function PublishedFindingSources({
  id,
  importedOnly = false,
}: { id: string; importedOnly?: boolean }) {
  const cloud = useCloud();
  const cache = useQueryClient();
  const [search] = useSearchParams();
  const member = search.get("membership_id");
  const scope = [
    "published-finding-sources",
    cloud.accountId,
    cloud.identity?.workspaceId,
    cloud.identity?.userId,
    id,
  ];
  const sources = useInfiniteQuery({
    queryKey: [...scope, "list"],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      securityClient.request({
        operation: "workspace_canonical_sources",
        parameters: { path: { finding_id: id }, query: { limit: 50, cursor: pageParam } },
      }),
    getNextPageParam: (page) => page.next_cursor ?? undefined,
    refetchOnMount: "always",
    gcTime: 0,
    retry: false,
  });
  const selected = useQuery({
    queryKey: [...scope, "member", member],
    enabled: !!member && isFindingMembershipId(member),
    queryFn: () =>
      securityClient.request({
        operation: "workspace_canonical_sources",
        parameters: { path: { finding_id: id }, query: { membership_id: member! } },
      }),
    refetchOnMount: "always",
    gcTime: 0,
    retry: false,
  });
  const accessLost =
    sources.error instanceof DefenseFactoryRequestError &&
    ([401, 403, 404].includes(sources.error.status ?? 0) ||
      ["not_found", "permission_denied", "unauthenticated"].includes(sources.error.category ?? ""));
  const items =
    sources.isFetchedAfterMount && !accessLost && (!sources.error || sources.isFetchNextPageError)
      ? new Map(
          sources.data?.pages.flatMap((page) =>
            page.items.map((item) => [item.membership_id, item] as const),
          ),
        )
      : new Map<string, Member>();
  const listed = member ? items.get(member) : undefined;
  const selectedMember =
    selected.isFetchedAfterMount && !selected.error
      ? selected.data?.items.find((item) => item.membership_id === member)
      : undefined;
  const original = selectedMember ?? (listed?.native_finding_id ? listed : undefined);
  if (member) items.delete(member);
  const visibleItems = Array.from(items.values()).filter(
    (item) => !importedOnly || (item.source.kind === "imported" && item.published_evidence),
  );
  if (
    importedOnly &&
    (accessLost || sources.isPending ||
      (!visibleItems.length && !sources.hasNextPage && !sources.error))
  ) return null;
  return (
    <section className="space-y-3" aria-labelledby="published-originals">
      <h2 id="published-originals">
        {importedOnly ? (
          <FormattedMessage
            id="defenseFactory.publication.publishedEvidence"
            defaultMessage="Published evidence"
            description="Imported evidence published to this canonical finding."
          />
        ) : (
          <FormattedMessage
            id="defenseFactory.publication.originals"
            defaultMessage="Linked original findings"
            description="Separate workspace-visible evidence for this shared issue."
          />
        )}
      </h2>
      {member &&
        !accessLost &&
        (original ? (
          <Original member={original} />
        ) : (
          <p role="status">
            {selected.isFetching ? (
              <FormattedMessage
                id="defenseFactory.publication.loadingMember"
                defaultMessage="Loading selected evidence…"
                description="Reading the selected finding membership."
              />
            ) : (
              <>
                <FormattedMessage
                  id="defenseFactory.publication.missingMember"
                  defaultMessage="The selected evidence is unavailable."
                  description="The membership is unavailable or does not resolve to this issue."
                />
                {isFindingMembershipId(member) && (
                  <RequestRetry retrying={false} retry={() => selected.refetch()} />
                )}
              </>
            )}
          </p>
        ))}
      {visibleItems.map((item) => (
        <Original key={item.membership_id} member={item} />
      ))}
      {sources.error ? (
        <div role="alert">
          <FormattedMessage
            id="defenseFactory.publication.readFailed"
            defaultMessage="Couldn’t load linked findings."
            description="Reading the list of authorized memberships failed."
          />
          <RequestRetry
            retrying={sources.isFetching}
            retry={() => {
              if (accessLost) return cache.resetQueries({ queryKey: scope });
              return sources.isFetchNextPageError ? sources.fetchNextPage() : sources.refetch();
            }}
          />
        </div>
      ) : sources.isPending || (sources.isFetching && !sources.isFetchedAfterMount) ? (
        <p role="status">
          <FormattedMessage
            id="defenseFactory.publication.loadingSources"
            defaultMessage="Loading linked findings…"
            description="Loading current source memberships."
          />
        </p>
      ) : !items.size && !original && !sources.hasNextPage && !member ? (
        <p>
          <FormattedMessage
            id="defenseFactory.publication.noSources"
            defaultMessage="No linked findings are visible."
            description="No visible source memberships."
          />
        </p>
      ) : null}
      {sources.hasNextPage && !sources.error && (
        <WorkbenchButton disabled={sources.isFetching} onClick={() => void sources.fetchNextPage()}>
          <FormattedMessage
            id="defenseFactory.publication.more"
            defaultMessage="Load more originals"
            description="Read the next page of authorized source memberships."
          />
        </WorkbenchButton>
      )}
    </section>
  );
}
