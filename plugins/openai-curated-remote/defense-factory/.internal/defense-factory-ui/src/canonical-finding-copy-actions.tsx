import { useFindingDetailUrls } from "./use-finding-detail-urls";
import { useMutation } from "@tanstack/react-query";
import { useEffect } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { copyText, getShareUrl } from "./client";
import {
  formatCanonicalFindingReport,
  type CanonicalFindingReport,
} from "./canonical-finding-report";
import { ActionError } from "./ui";
import { WorkbenchButton } from "./workbench/controls";

export function CanonicalFindingCopyActions({
  finding,
}: {
  finding: CanonicalFindingReport;
}) {
  return (
    <>
      <CopyAction finding={finding} kind="report" />
      <CopyAction finding={finding} kind="link" />
    </>
  );
}

function CopyAction({
  finding,
  kind,
}: {
  finding: CanonicalFindingReport;
  kind: "report" | "link";
}) {
  const { canonicalFindingUrl } = useFindingDetailUrls();
  const intl = useIntl();
  const copy = useMutation({
    mutationFn: async () => {
      const text =
        kind === "report"
          ? formatCanonicalFindingReport(finding)
          : await getShareUrl(canonicalFindingUrl(finding.id));
      await copyText(text);
    },
  });
  const { isSuccess, reset } = copy;
  useEffect(() => {
    if (!isSuccess) return;
    const timeout = setTimeout(reset, 2_000);
    return () => clearTimeout(timeout);
  }, [isSuccess, reset]);
  const label =
    kind === "report"
      ? intl.formatMessage({
          id: "defenseFactory.canonical.copyReport",
          defaultMessage: "Copy report",
          description: "Copy the canonical finding report.",
        })
      : intl.formatMessage({
          id: "defenseFactory.canonical.copyLink",
          defaultMessage: "Copy link",
          description: "Copy the stable canonical finding URL.",
        });
  const copied =
    kind === "report"
      ? intl.formatMessage({
          id: "defenseFactory.canonical.reportCopied",
          defaultMessage: "Report copied",
          description: "Confirmation that the canonical report was copied.",
        })
      : intl.formatMessage({
          id: "defenseFactory.canonical.linkCopied",
          defaultMessage: "Link copied",
          description: "Confirmation that the canonical URL was copied.",
        });
  return (
    <>
      <ActionError
        tooltip={label}
        error={copy.error}
        message={
          <FormattedMessage
            id="defenseFactory.canonical.copyFailed"
            defaultMessage="Couldn’t copy. Please try again."
            description="Copy report or link failed; click the same button to retry."
          />
        }
      >
        <WorkbenchButton
          type="button"
          color="outlineSurface"
          disabled={copy.isPending}
          loading={copy.isPending}
          onClick={() => copy.mutate()}
        >
          {isSuccess ? copied : label}
        </WorkbenchButton>
      </ActionError>
      <span role="status" className="sr-only">
        {isSuccess ? copied : null}
      </span>
    </>
  );
}
