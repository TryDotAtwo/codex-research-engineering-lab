import { defineMessages, FormattedMessage, useIntl } from "react-intl";

import type { DefenseFactoryResponse } from "../contract";
import { ExternalLink } from "../link";

type Evidence = NonNullable<
  DefenseFactoryResponse<"findings_get">["imported_evidence"]
>;
type Details = NonNullable<Evidence["details"]>;

const labels = defineMessages({
  rule: {
    id: "codexSecurity.findings.external.rule",
    defaultMessage: "Rule",
    description: "Rule reported by the external scanner.",
  },
  weaknesses: {
    id: "codexSecurity.findings.external.weaknesses",
    defaultMessage: "Weaknesses",
    description:
      "Weakness identifiers supplied by the scanner, such as CWE identifiers.",
  },
  origin: {
    id: "codexSecurity.findings.external.origin",
    defaultMessage: "Scanner origin",
    description: "The scanner's stated origin of this finding.",
  },
  verdict: {
    id: "codexSecurity.findings.external.verdict",
    defaultMessage: "Scanner verdict",
    description:
      "The scanner's analysis verdict, independent of a Codex assessment.",
  },
  type: {
    id: "codexSecurity.findings.external.secretType",
    defaultMessage: "Secret type",
    description: "Secret category reported by the scanner.",
  },
  confidence: {
    id: "codexSecurity.findings.external.confidence",
    defaultMessage: "Scanner confidence",
    description: "The external scanner's confidence in a secret finding.",
  },
  validation: {
    id: "codexSecurity.findings.external.validation",
    defaultMessage: "Scanner validation",
    description:
      "Secret validation status reported by the vendor, not verified by Codex.",
  },
  encrypted: {
    id: "codexSecurity.findings.external.encrypted",
    defaultMessage: "Reported encrypted",
    description: "Whether the scanner reports the secret as encrypted.",
  },
  managed: {
    id: "codexSecurity.findings.external.managed",
    defaultMessage: "Reported managed",
    description: "Whether the scanner reports the secret as managed.",
  },
  introduced: {
    id: "codexSecurity.findings.external.introduced",
    defaultMessage: "Introduced in commit",
    description:
      "Commit where the scanner says a secret was introduced. This is not the scanned revision.",
  },
  platform: {
    id: "codexSecurity.findings.external.platform",
    defaultMessage: "Configuration platform",
    description: "Infrastructure as code platform reported by the scanner.",
  },
  cloud: {
    id: "codexSecurity.findings.external.cloudPlatform",
    defaultMessage: "Cloud platform",
    description:
      "Cloud platform referenced by the infrastructure as code finding.",
  },
});

// Render vendor text as text, never as executable markup or remediation actions.
export function ImportedEvidenceDetails({ details }: { details: Details }) {
  const intl = useIntl();
  const secret = details.secret;
  const configuration = details.configuration;
  const fields: [keyof typeof labels, string | boolean | null | undefined][] = [
    [
      "rule",
      details.rule
        ? [details.rule.name, details.rule.short_id ?? details.rule.id]
            .filter(Boolean)
            .join(" · ")
        : null,
    ],
    ["weaknesses", details.weakness_ids?.join(", ")],
    ["origin", details.scanner_origin],
    ["verdict", details.scanner_verdict],
    ["type", secret?.type],
    ["confidence", secret?.confidence],
    ["validation", secret?.validation_status],
    ["encrypted", secret?.is_encrypted],
    ["managed", secret?.is_managed],
    ["introduced", secret?.introduced_commit],
    ["platform", configuration?.platform],
    ["cloud", configuration?.cloud_platform],
  ];
  const reportedFields = fields.filter(
    ([, value]) => value != null && value !== "",
  );
  const snippet = details.code?.snippet;
  if (
    reportedFields.length === 0 &&
    snippet == null &&
    configuration?.expected == null &&
    configuration?.actual == null &&
    !details.remediation_instructions &&
    !details.file_url
  )
    return null;
  return (
    <section className="space-y-4">
      <h2 className="font-semibold">
        <FormattedMessage
          id="codexSecurity.findings.external.scannerDetails"
          defaultMessage="Scanner details"
          description="Typed evidence from an external scanner, separate from Codex assessment."
        />
      </h2>
      <dl className="grid gap-3 sm:grid-cols-2">
        {reportedFields.map(([key, value]) => (
          <div key={key} className="min-w-0">
            <dt className="text-sm text-secondary">
              {intl.formatMessage(labels[key])}
            </dt>
            <dd className="break-words whitespace-pre-wrap">
              {typeof value === "boolean" ? (
                <FormattedMessage
                  id="codexSecurity.findings.external.boolean"
                  defaultMessage="{value, select, true {Yes} other {No}}"
                  description="Boolean value reported by an external scanner."
                  values={{ value: String(value) }}
                />
              ) : (
                value
              )}
            </dd>
          </div>
        ))}
      </dl>
      {snippet != null ? (
        <details open={details.kind !== "secret"}>
          <summary className="cursor-pointer text-sm font-medium">
            <FormattedMessage
              id="codexSecurity.findings.external.sourceContext"
              defaultMessage="Reported source context"
              description="Expands code supplied by the scanner. Secret finding context starts collapsed because it may contain sensitive values."
            />
          </summary>
          <pre className="mt-2 max-h-80 overflow-auto rounded-md bg-secondary p-3 text-xs whitespace-pre-wrap break-words">
            {snippet}
          </pre>
        </details>
      ) : null}
      {configuration?.expected != null ? (
        <div>
          <h3 className="mb-2 text-sm font-medium">
            <FormattedMessage
              id="codexSecurity.findings.external.expected"
              defaultMessage="Expected configuration"
              description="Configuration the external IaC rule expects."
            />
          </h3>
          <pre className="max-h-80 overflow-auto rounded-md bg-secondary p-3 text-xs whitespace-pre-wrap break-words">
            {configuration.expected}
          </pre>
        </div>
      ) : null}
      {configuration?.actual != null ? (
        <div>
          <h3 className="mb-2 text-sm font-medium">
            <FormattedMessage
              id="codexSecurity.findings.external.actual"
              defaultMessage="Reported configuration"
              description="Actual configuration found by the external IaC scanner."
            />
          </h3>
          <pre className="max-h-80 overflow-auto rounded-md bg-secondary p-3 text-xs whitespace-pre-wrap break-words">
            {configuration.actual}
          </pre>
        </div>
      ) : null}
      {details.remediation_instructions ? (
        <div>
          <h3 className="mb-2 text-sm font-medium">
            <FormattedMessage
              id="codexSecurity.findings.external.remediation"
              defaultMessage="Scanner remediation guidance"
              description="Advice from the external scanner. Displayed as evidence, never executed or claimed as a verified fix."
            />
          </h3>
          <p className="whitespace-pre-wrap break-words">
            {details.remediation_instructions}
          </p>
        </div>
      ) : null}
      {details.file_url ? (
        <ExternalLink href={details.file_url}>
          <FormattedMessage
            id="codexSecurity.findings.external.fileUrl"
            defaultMessage="Open reported file"
            description="Opens the source file URL supplied by the external scanner."
          />
        </ExternalLink>
      ) : null}
    </section>
  );
}
