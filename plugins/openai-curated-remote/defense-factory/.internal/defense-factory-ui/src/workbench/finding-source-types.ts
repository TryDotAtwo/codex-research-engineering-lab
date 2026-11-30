import { defineMessages } from "react-intl";

import type { DefenseFactoryResponse } from "../contract";
import type { FindingSourceIdentity } from "./finding-source-icon";
import { scanTypeLabels } from "./scan-types";
import type { Finding } from "./types";

// Finding sources also include PR reviews, which are not launchable scan types.
export type FindingSourceType = Finding["source"]["kind"];
export const FINDING_SOURCES = [
  "commit_scan",
  "repository_scan",
  "pr_review",
  "imported",
] as const;

export const findingSourceLabels = {
  ...scanTypeLabels,
  ...defineMessages({
    imported: {
      id: "codexSecurity.findings.external.source.label",
      defaultMessage: "External scanner",
      description:
        "Source filter and badge in Security Cloud for findings uploaded from another scanner, such as Wiz. These reports have not been assessed by Codex.",
    },
    pr_review: {
      id: "codexSecurity.workbench.scanType.pullRequest",
      defaultMessage: "Pull request",
      description:
        "Scan type badge for a security finding discovered during a pull request review, distinct from continuous monitoring and repository scans.",
    },
  }),
};

export const FINDING_PROVIDERS = ["wiz", "endor", "snyk"] as const;
export type FindingProvider = (typeof FINDING_PROVIDERS)[number];
export const findingProviderLabels: Record<FindingProvider, string> = {
  wiz: "Wiz",
  endor: "Endor",
  snyk: "Snyk",
};

type PrivateImportProvider =
  DefenseFactoryResponse<"imported_findings_get">["source"]["provider"];

const privateImportLabels = new Map<string, string>([
  ...Object.entries(findingProviderLabels),
  ["github", "GitHub"],
  ["semgrep", "Semgrep"],
  ["codex_security_red", "Codex Security"],
  ["inspector", "Amazon Inspector"],
  ["continuum", "AWS Continuum"],
  ["blackduck", "Black Duck"],
  ["checkmarx", "Checkmarx"],
  ["sonar", "SonarQube Cloud"],
  ["trivy", "Trivy"],
  ["veracode", "Veracode"],
]);

export function privateImportSource(
  provider: PrivateImportProvider,
): FindingSourceIdentity {
  return {
    id: provider,
    name: privateImportLabels.get(provider) ?? provider,
    provider:
      provider === "github"
        ? "github"
        : provider === "codex_security_red"
          ? "codex_cloud"
          : parseFindingProvider(provider),
  };
}

export function parseFindingProvider(
  value: string | null,
): FindingProvider | null {
  return FINDING_PROVIDERS.find((provider) => provider === value) ?? null;
}

export function parseFindingSource(
  value: string | null,
): FindingSourceType | null {
  return FINDING_SOURCES.find((source) => source === value) ?? null;
}

export const importedFindingKindLabels = defineMessages({
  sast: {
    id: "codexSecurity.findings.external.kind.sast",
    defaultMessage: "SAST",
    description:
      "Static application security testing finding from an external scanner.",
  },
  secret: {
    id: "codexSecurity.findings.external.kind.secret",
    defaultMessage: "Repository secret",
    description: "A secret found in source control by an external scanner.",
  },
  iac: {
    id: "codexSecurity.findings.external.kind.iac",
    defaultMessage: "Infrastructure as code",
    description:
      "An infrastructure as code configuration finding from an external scanner.",
  },
});
