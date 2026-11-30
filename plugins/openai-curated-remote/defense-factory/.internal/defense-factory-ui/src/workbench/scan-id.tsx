import { Check } from "@oai/ds/icons/check";
import { Link } from "@oai/ds/icons/link";
import { Tooltip } from "@oai/ds/ui/tooltip";
import { useMutation } from "@tanstack/react-query";
import { useEffect } from "react";
import { useIntl } from "react-intl";
import { useLocation } from "react-router";

import { copyText, getShareUrl } from "../client";
import { scanMessages } from "./scans-messages";
import { formatShortRunId } from "./scans-model";

export function ScanId({ id }: { id: string }) {
  const intl = useIntl();
  const scanLabel = intl.formatMessage(scanMessages.scanId, {
    id: formatShortRunId(id),
  });
  const location = useLocation();
  const { mutate, isPending, isSuccess, isError, reset } = useMutation({
    mutationFn: async () => {
      const url = await getShareUrl(
        `${location.pathname}${location.search}${location.hash}`,
      );
      await copyText(url);
    },
  });
  useEffect(() => {
    if (!isSuccess) return;
    const timeout = setTimeout(reset, 2_000);
    return () => clearTimeout(timeout);
  }, [isSuccess, reset]);
  const label = isSuccess
    ? intl.formatMessage({
        id: "codexSecurity.workbench.scans.pageLink.copied",
        defaultMessage: "Page link copied",
        description:
          "Tooltip and accessible confirmation after copying a link to the current Security scan page from its heading.",
      })
    : isError
      ? intl.formatMessage({
          id: "codexSecurity.workbench.scans.pageLink.copyError",
          defaultMessage: "Could not copy the page link. Try again.",
          description:
            "Tooltip and accessible error when creating or copying a link to the Security scan page fails. The same heading button retries the action.",
        })
      : intl.formatMessage({
          id: "codexSecurity.workbench.scans.pageLink.copy",
          defaultMessage: "Copy page link",
          description:
            "Tooltip and accessible label for the scan identifier button in the Security scan page heading. Copies a shareable link to the current page, not the scan ID.",
        });
  return (
    <span className="inline-flex items-center">
      <Tooltip content={label}>
        <button
          type="button"
          className="interactive-button inline-flex items-center gap-1 rounded-sm text-token-text-secondary underline-offset-2 hover:text-token-text-primary hover:underline"
          aria-label={`${scanLabel}: ${label}`}
          disabled={isPending}
          onClick={() => mutate()}
        >
          {scanLabel}
          {isSuccess ? (
            <Check aria-hidden="true" className="size-3.5" />
          ) : (
            <Link aria-hidden="true" className="size-3.5" />
          )}
        </button>
      </Tooltip>
      <span role="status" className="sr-only">
        {isSuccess || isError ? label : null}
      </span>
    </span>
  );
}
