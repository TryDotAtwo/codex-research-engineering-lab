import { useMutation } from "@tanstack/react-query";
import { useId, useMemo, useState } from "react";
import { FormattedMessage } from "react-intl";

import { copyText } from "../client";
import { ActionError } from "../ui";
import { WorkbenchButton } from "./controls";

const EVIDENCE_PREVIEW_CHARACTERS = 16_384;

export function SavedEvidence({ evidence }: { evidence: object }) {
  const [open, setOpen] = useState(false);
  const labelId = useId();
  return (
    <details onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary id={labelId} className="cursor-pointer">
        <FormattedMessage
          id="codexSecurity.findings.external.evidence.title"
          defaultMessage="Saved scanner evidence"
          description="Expands the saved external scanner evidence."
        />
      </summary>
      {open ? <EvidencePreview evidence={evidence} labelId={labelId} /> : null}
    </details>
  );
}

function EvidencePreview({
  evidence,
  labelId,
}: {
  evidence: object;
  labelId: string;
}) {
  const text = useMemo(() => JSON.stringify(evidence, null, 2), [evidence]);
  const truncated = text.length > EVIDENCE_PREVIEW_CHARACTERS;
  const copy = useMutation({ mutationFn: () => copyText(text) });
  return (
    <div className="mt-3 flex flex-col gap-3">
      {truncated ? (
        <p className="text-sm text-secondary">
          <FormattedMessage
            id="codexSecurity.findings.external.evidence.truncated"
            defaultMessage="This is a shortened preview. Copy the full evidence to inspect all saved fields."
            description="Explains that a large saved scanner evidence JSON preview is truncated, while the copy action retains the complete saved evidence."
          />
        </p>
      ) : null}
      <pre
        className="bg-secondary max-h-96 overflow-auto rounded-md p-4 text-xs break-words whitespace-pre-wrap"
        role="region"
        aria-labelledby={labelId}
        tabIndex={0}
      >
        {text.slice(0, EVIDENCE_PREVIEW_CHARACTERS)}
        {truncated ? "\n…" : null}
      </pre>
      <div>
        <ActionError
          error={copy.error}
          message={
            <FormattedMessage
              id="codexSecurity.findings.external.evidence.copy.error"
              defaultMessage="The evidence could not be copied. Please try again."
              description="Recoverable error when the host cannot copy saved scanner evidence."
            />
          }
        >
          <WorkbenchButton
            color="outlineSurface"
            onClick={() => copy.mutate()}
            disabled={copy.isPending}
            loading={copy.isPending}
          >
            {copy.isSuccess ? (
              <FormattedMessage
                id="codexSecurity.findings.external.evidence.copy.success"
                defaultMessage="Copied"
                description="Confirmation after copying the complete saved scanner evidence."
              />
            ) : (
              <FormattedMessage
                id="codexSecurity.findings.external.evidence.copy.action"
                defaultMessage="Copy full evidence"
                description="Copies all saved scanner evidence as JSON, including fields omitted from a shortened preview."
              />
            )}
          </WorkbenchButton>
        </ActionError>
      </div>
    </div>
  );
}
