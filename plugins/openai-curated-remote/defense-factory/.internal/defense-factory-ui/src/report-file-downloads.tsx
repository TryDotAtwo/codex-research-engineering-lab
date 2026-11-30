import { useLayoutEffect, useState } from "react";
import { FormattedMessage } from "react-intl";

import { getImportUploads } from "./client";
import { WorkbenchButton } from "./workbench/controls";

export function ReportFileDownloads({
  originalFileId,
  evidenceFileIds = [],
}: {
  originalFileId?: string;
  evidenceFileIds?: string[];
}) {
  const [files, setFiles] =
    useState<Awaited<ReturnType<typeof getImportUploads>>>();
  const [state, setState] = useState<"idle" | "downloading" | "failed">("idle");

  useLayoutEffect(() => {
    let active = true;
    const capability = getImportUploads();
    void capability.then(
      (value) => {
        if (active) setFiles(() => value);
      },
      () => {
        if (active) setFiles(null);
      },
    );
    return () => {
      active = false;
      void capability.then((value) => value?.cancel()).catch(() => {});
    };
  }, []);

  async function download(fileId: string) {
    if (!files) return;
    setState("downloading");
    try {
      await files.downloadOriginal(fileId);
      setState("idle");
    } catch {
      setState("failed");
    }
  }

  return (
    <>
      {files !== null && originalFileId && (
        <WorkbenchButton
          disabled={!files || state === "downloading"}
          onClick={() => download(originalFileId)}
        >
          <FormattedMessage
            id="defenseFactory.reportUpload.downloadOriginal"
            defaultMessage="Download original"
            description="Download the reauthorized and checksum-verified original private report."
          />
        </WorkbenchButton>
      )}
      {files !== null &&
        evidenceFileIds.map((id, index) => (
          <WorkbenchButton
            key={id}
            disabled={!files || state === "downloading"}
            onClick={() => download(id)}
          >
            <FormattedMessage
              id="defenseFactory.activity.downloadReportEvidence"
              defaultMessage="{count, plural, one {Download report evidence} other {Download report evidence {number}}}"
              values={{ count: evidenceFileIds.length, number: index + 1 }}
            />
          </WorkbenchButton>
        ))}
      {(files === null || state === "failed") && (
        <p role="status">
          {evidenceFileIds.length === 0 ? (
            <FormattedMessage
              id="defenseFactory.inbox.originalUnavailable"
              defaultMessage="The original report is unavailable. It may have expired or you may no longer have access."
              description="The original could not be downloaded; the saved scanner evidence is still available."
            />
          ) : (
            <FormattedMessage
              id="defenseFactory.activity.reportFileUnavailable"
              defaultMessage="This report file is unavailable. It may have expired or you may no longer have access."
            />
          )}
        </p>
      )}
    </>
  );
}
