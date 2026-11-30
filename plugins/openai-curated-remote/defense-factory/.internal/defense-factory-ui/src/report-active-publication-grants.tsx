import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { FormattedMessage, useIntl } from "react-intl";
import { z } from "zod";
import { getImportUploads } from "./client";
import { WorkbenchButton } from "./workbench/controls";

const grantPage = z.object({
  data: z.array(
    z.object({
      request_id: z.string().uuid(),
      execution_expires_at: z.string().datetime({ offset: true }),
      audience_workspace_id: z.string().min(1),
      evidence: z.literal("assessed_finding_and_source_v1"),
      destination_count: z.number().int().min(1).max(100),
    }),
  ),
  next: z.string().min(1).nullable(),
});
const resultPage = z.object({ publication_grants: grantPage.optional() });

export function ActivePublicationGrants({
  jobId,
  workspace,
  contextVersion,
  scopeKey,
  onRevoked,
}: {
  jobId: string;
  workspace: string;
  contextVersion: string;
  scopeKey: string;
  onRevoked: (id: string) => void;
}) {
  const intl = useIntl();
  const [pages, setPages] = useState<string[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const token = pages.at(-1);
  const grants = useQuery({
    queryKey: [
      "private-report-publication-grants",
      scopeKey,
      contextVersion,
      token,
    ],
    queryFn: async () => {
      const files = await getImportUploads();
      if (!files) throw new Error("Report access changed");
      try {
        const ctx = await files.getContext();
        if (!ctx.can_read || ctx.context_version !== contextVersion)
          throw new Error("Report access changed");
        if (ctx.nativeReportPublicationManagementVersion !== 1) return null;
        const query = {
          limit: 1,
          include_publication_grants: true,
          ...(token ? { publication_grants_page: token } : {}),
        };
        const result = await files.listJobResults?.(
          jobId,
          query,
          contextVersion,
        );
        if (!result) return null;
        if (result.status !== "ok") throw new Error("Permissions unavailable");
        const page = resultPage.parse(result.page).publication_grants;
        if (
          page?.data.some((grant) => grant.audience_workspace_id !== workspace)
        )
          throw new Error("Permission audience changed");
        return page ?? null;
      } finally {
        await files.cancel().catch(() => {});
      }
    },
    retry: false,
    gcTime: 0,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
  });
  const revoke = useMutation({
    mutationFn: async (id: string) => {
      const files = await getImportUploads();
      if (!files) throw new Error("Report access changed");
      try {
        const ctx = await files.getContext();
        if (
          ctx.nativeReportPublicationManagementVersion !== 1 ||
          !ctx.can_read ||
          ctx.context_version !== contextVersion
        )
          throw new Error("Report access changed");
        const result = await files.revokeReportPublication?.(
          jobId,
          id,
          contextVersion,
        );
        if (result?.status !== "ok") throw new Error("Revoke unconfirmed");
      } finally {
        await files.cancel().catch(() => {});
      }
    },
    retry: false,
    onSuccess: async (_, id) => {
      setConfirmed(true);
      onRevoked(id);
      if (token) setPages([]);
      else await grants.refetch();
    },
  });
  if (grants.isFetching)
    return (
      <p role="status">
        <FormattedMessage
          id="defenseFactory.grants.checking"
          defaultMessage="Checking your publication permissions…"
        />
      </p>
    );
  if (grants.isError)
    return (
      <p role="status">
        <FormattedMessage
          id="defenseFactory.grants.readFailed"
          defaultMessage="Your publication permissions could not be loaded."
        />{" "}
        <WorkbenchButton onClick={() => void grants.refetch()}>
          <FormattedMessage
            id="defenseFactory.grants.reload"
            defaultMessage="Refresh permissions"
          />
        </WorkbenchButton>
      </p>
    );
  const page = grants.data;
  if (!page) return null;
  const next = page.next;
  return (
    <section
      aria-label={intl.formatMessage({
        id: "defenseFactory.grants.title",
        defaultMessage: "Your publication permissions",
      })}
    >
      <h3>
        <FormattedMessage
          id="defenseFactory.grants.title"
          defaultMessage="Your publication permissions"
        />
      </h3>
      {page.data.map((grant) => (
        <div key={grant.request_id} className="my-2">
          <p>
            <FormattedMessage
              id="defenseFactory.grants.scope"
              defaultMessage="Share reportable assessments and their source evidence with workspace {workspace} in {count, plural, one {# destination} other {# destinations}}."
              values={{ workspace, count: grant.destination_count }}
            />
          </p>
          <p>
            <FormattedMessage
              id="defenseFactory.grants.deadline"
              defaultMessage="Publication deadline {deadline}"
              values={{
                deadline: intl.formatDate(grant.execution_expires_at, {
                  dateStyle: "medium",
                  timeStyle: "short",
                }),
              }}
            />
          </p>
          <small>
            <FormattedMessage
              id="defenseFactory.grants.handle"
              defaultMessage="Permission {id}"
              values={{ id: grant.request_id }}
            />
          </small>
          <WorkbenchButton
            disabled={revoke.isPending}
            onClick={() => {
              setConfirmed(false);
              revoke.mutate(grant.request_id);
            }}
          >
            <FormattedMessage
              id="defenseFactory.grants.revoke"
              defaultMessage="Revoke this saved permission"
            />
          </WorkbenchButton>
        </div>
      ))}
      {!page.data.length && !next && !token && (
        <p>
          <FormattedMessage
            id="defenseFactory.grants.none"
            defaultMessage="No active publication permissions were found."
          />
        </p>
      )}
      {confirmed && (
        <p role="status">
          <FormattedMessage
            id="defenseFactory.grants.revoked"
            defaultMessage="The saved permission was revoked."
          />
        </p>
      )}
      {revoke.isError && (
        <p role="alert">
          <FormattedMessage
            id="defenseFactory.grants.revokeFailed"
            defaultMessage="Revocation was not confirmed. Refresh permissions before retrying."
          />
        </p>
      )}
      <WorkbenchButton
        disabled={revoke.isPending}
        onClick={() => {
          if (token) setPages([]);
          else void grants.refetch();
        }}
      >
        <FormattedMessage
          id="defenseFactory.grants.reload"
          defaultMessage="Refresh permissions"
        />
      </WorkbenchButton>
      {next && !pages.includes(next) && (
        <WorkbenchButton
          disabled={revoke.isPending}
          onClick={() => setPages([...pages, next])}
        >
          <FormattedMessage
            id="defenseFactory.grants.more"
            defaultMessage="More permissions"
          />
        </WorkbenchButton>
      )}
    </section>
  );
}
