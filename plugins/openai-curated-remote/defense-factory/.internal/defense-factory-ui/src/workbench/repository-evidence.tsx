import { CodeBlockBase } from "@oai/ds/ui/code-block";
import type { ReactNode } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";

import type { DefenseFactoryResponse } from "../contract";
import { Report } from "../ui";
import {
  FindingReportHeading,
  type ConfidenceExplanationTarget,
} from "./finding-detail-layout";
import { WorkbenchIcon } from "./icons";

// Labels follow cli_findings_schemas/findings.schema.json. Unknown fields remain
// readable under their saved names rather than being silently discarded.
const labels = defineMessages({
  assumptions: {
    id: "codex.security.findings.evidence.assumptions.label",
    defaultMessage: "Assumptions",
    description:
      "Label for assumptions in saved repository finding evidence in Security Cloud.",
  },
  blindspots: {
    id: "codex.security.findings.evidence.blindspots.label",
    defaultMessage: "Blind spots",
    description:
      "Label for gaps in the analysis of a repository finding in Security Cloud.",
  },
  controls: {
    id: "codex.security.findings.evidence.controls.label",
    defaultMessage: "Existing controls",
    description:
      "Label for existing security controls in a repository finding's attack path in Security Cloud.",
  },
  dataFlow: {
    id: "codex.security.findings.evidence.data_flow.label",
    defaultMessage: "Data flow",
    description:
      "Label for how data moves through vulnerable code in a repository finding in Security Cloud.",
  },
  impact: {
    id: "codex.security.findings.evidence.impact.label",
    defaultMessage: "Impact",
    description:
      "Label for the reported impact of a repository finding in Security Cloud.",
  },
  likelihood: {
    id: "codex.security.findings.evidence.likelihood.label",
    defaultMessage: "Likelihood",
    description:
      "Label for the reported likelihood of exploiting a repository finding in Security Cloud.",
  },
  limitations: {
    id: "codex.security.findings.evidence.limitations.label",
    defaultMessage: "Limitations",
    description:
      "Label for limitations of the saved analysis or validation of a repository finding in Security Cloud.",
  },
  preconditions: {
    id: "codex.security.findings.evidence.preconditions.label",
    defaultMessage: "Preconditions",
    description:
      "Label for conditions required to exploit a repository finding in Security Cloud.",
  },
  reachability: {
    id: "codex.security.findings.evidence.reachability.label",
    defaultMessage: "Reachability",
    description:
      "Label for how an attacker can reach vulnerable code in a repository finding in Security Cloud.",
  },
  steps: {
    id: "codex.security.findings.evidence.steps.label",
    defaultMessage: "Attack steps",
    description:
      "Label for ordered attack steps saved in a repository finding in Security Cloud. These are not necessarily independently reproduced steps.",
  },
  source: {
    id: "codex.security.findings.evidence.source.label",
    defaultMessage: "Source",
    description:
      "Label for the source of untrusted input in a repository finding's data flow in Security Cloud.",
  },
  sink: {
    id: "codex.security.findings.evidence.sink.label",
    defaultMessage: "Sink",
    description:
      "Label for the sensitive operation reached by untrusted input in a repository finding in Security Cloud.",
  },
  outcome: {
    id: "codex.security.findings.evidence.outcome.label",
    defaultMessage: "Outcome",
    description:
      "Label for the saved outcome of a repository finding's attack path in Security Cloud.",
  },
  transformations: {
    id: "codex.security.findings.evidence.transformations.label",
    defaultMessage: "Transformations",
    description:
      "Label for transformations of data along a repository finding's attack path in Security Cloud.",
  },
  remediationTests: {
    id: "codex.security.findings.detail.remediation_tests.label",
    defaultMessage: "Remediation tests",
    description:
      "Heading above tests suggested in the saved repository finding to verify a fix in Security Cloud. These tests have not necessarily been run.",
  },
  preventiveControls: {
    id: "codex.security.findings.detail.preventive_controls.label",
    defaultMessage: "Preventive controls",
    description:
      "Heading above measures suggested in a saved repository finding to prevent similar vulnerabilities in Security Cloud.",
  },
  attacker: {
    id: "codex.security.findings.evidence.attacker.label",
    defaultMessage: "Attacker",
    description:
      "Label for the attacker's access or capabilities in a repository finding in Security Cloud.",
  },
  entrypoint: {
    id: "codex.security.findings.evidence.entrypoint.label",
    defaultMessage: "Entry point",
    description:
      "Label for the attack entry point in a repository finding in Security Cloud.",
  },
  level: {
    id: "codex.security.findings.evidence.level.label",
    defaultMessage: "Level",
    description:
      "Label for a reported impact or likelihood level in a repository finding in Security Cloud.",
  },
  rationale: {
    id: "codex.security.findings.evidence.rationale.label",
    defaultMessage: "Rationale",
    description:
      "Label for the reasoning behind a saved assessment in a repository finding in Security Cloud.",
  },
  why: {
    id: "codex.security.findings.evidence.why.label",
    defaultMessage: "Reason",
    description:
      "Label for the explanation of a saved assessment in a repository finding in Security Cloud.",
  },
  assertions: {
    id: "codex.security.findings.evidence.assertions.label",
    defaultMessage: "Assertions",
    description:
      "Label for assertions checked during validation of a repository finding in Security Cloud.",
  },
  counterEvidence: {
    id: "codex.security.findings.evidence.counter_evidence.label",
    defaultMessage: "Counter-evidence",
    description:
      "Label for evidence against a repository finding in Security Cloud.",
  },
  evidence: {
    id: "codex.security.findings.evidence.evidence.label",
    defaultMessage: "Evidence",
    description:
      "Label for saved validation evidence in a repository finding in Security Cloud.",
  },
  method: {
    id: "codex.security.findings.evidence.method.label",
    defaultMessage: "Method",
    description:
      "Label for the method used to validate a repository finding in Security Cloud.",
  },
  status: {
    id: "codex.security.findings.evidence.status.label",
    defaultMessage: "Validation status",
    description:
      "Label for the saved validation status, not current triage status, of a repository finding in Security Cloud.",
  },
  disposition: {
    id: "codex.security.findings.evidence.disposition.label",
    defaultMessage: "Disposition",
    description:
      "Label for the saved validation disposition of a repository finding in Security Cloud.",
  },
  result: {
    id: "codex.security.findings.evidence.result.label",
    defaultMessage: "Result",
    description:
      "Label for the saved validation result of a repository finding in Security Cloud.",
  },
  code: {
    id: "codex.security.findings.evidence.code.label",
    defaultMessage: "Code",
    description:
      "Label above code saved in a repository finding's root cause in Security Cloud.",
  },
});

const aliases: Record<string, keyof typeof labels> = {
  counterevidence: "counterEvidence",
  counter_evidence: "counterEvidence",
  data_flow: "dataFlow",
  dataflow: "dataFlow",
};

// Lead with the reported impact and prerequisites before the source-to-sink
// path and attack steps, independent of the serialization order.
const fieldOrder = [
  "summary",
  "impact",
  "preconditions",
  "reachability",
  "dataFlow",
  "data_flow",
  "dataflow",
  "steps",
];
const factOrder = [
  "status",
  "method",
  "disposition",
  "result",
  "attacker",
  "entrypoint",
  "preconditions",
  "source",
  "sink",
  "outcome",
];
function fieldRank(key: string, order: string[]): number {
  const index = order.indexOf(key);
  return index < 0 ? order.length : index;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

export type CodeEvidence = {
  id?: string;
  label?: string;
  path?: string;
  startLine?: number;
  endLine?: number;
  language?: string;
  role?: string;
  code: string;
  explanation?: string;
  references: string[];
  sourceRevision?: string;
  truncated?: boolean;
};

function referencesEvidence(value: unknown, id: string): boolean {
  if (Array.isArray(value))
    return value.some((item) => referencesEvidence(item, id));
  if (!isRecord(value)) return false;
  return Object.entries(value).some(([key, item]) =>
    key === "evidenceRefs" || key === "evidence_refs"
      ? Array.isArray(item) && item.includes(id)
      : referencesEvidence(item, id),
  );
}

export type RepositoryEvidenceModel = ReturnType<
  typeof repositoryEvidenceModel
>;

export function repositoryEvidenceModel(
  evidence: Record<string, unknown> | null | undefined,
  finding: DefenseFactoryResponse<"findings_get">,
  keepSourceContext = false,
) {
  let rootCause = evidence?.rootCause ?? evidence?.root_cause;
  const codeEvidence: CodeEvidence[] = [];
  const ids = new Set<string>();
  const sections = [
    ["root_cause", rootCause],
    ["validation", evidence?.validation],
    ["attack_path", evidence?.attackPath],
  ] as const;
  for (const items of [evidence?.codeEvidence, evidence?.code_evidence]) {
    if (!Array.isArray(items)) continue;
    for (const item of items) {
      if (!isRecord(item) || !text(item.code)) continue;
      const id = text(item.id);
      if (id && ids.has(id)) continue;
      if (id) ids.add(id);
      const start = item.startLine;
      const end = item.endLine;
      const startLine =
        typeof start === "number" && Number.isInteger(start) && start > 0
          ? start
          : undefined;
      const endLine =
        typeof end === "number" &&
        Number.isInteger(end) &&
        startLine !== undefined &&
        end >= startLine
          ? end
          : undefined;
      codeEvidence.push({
        id,
        label: text(item.label),
        path: text(item.path),
        startLine,
        endLine,
        language: text(item.language),
        role: text(item.role),
        code: String(item.code),
        explanation: text(item.explanation),
        references: id
          ? sections
              .filter(([, value]) => referencesEvidence(value, id))
              .map(([section]) => section)
          : [],
      });
    }
  }
  // Match the desktop review: show a legacy root-cause excerpt as evidence,
  // but do not repeat a snippet already saved in the canonical evidence list.
  if (isRecord(rootCause) && text(rootCause.code)) {
    const code = String(rootCause.code);
    if (!codeEvidence.some((item) => item.code.trim() === code.trim())) {
      codeEvidence.push({
        code,
        language: text(rootCause.language),
        references: ["root_cause"],
      });
    }
    const { code: _code, language: _language, ...details } = rootCause;
    rootCause = details;
  }
  for (const excerpt of finding.source_excerpts ?? []) {
    if (excerpt.revision !== finding.observed_revision) continue;
    // Prefer the scan's explanation and snippet when it already covers this range.
    // Fetched context supplements saved evidence; it never replaces the report.
    if (
      !excerpt.code.trim() ||
      (!keepSourceContext &&
        codeEvidence.some(
          (item) =>
            item.code.trim() === excerpt.code.trim() ||
            (item.path === excerpt.path &&
              item.startLine !== undefined &&
              item.startLine <= excerpt.start_line &&
              (item.endLine ?? item.startLine) >= excerpt.end_line),
        ))
    )
      continue;
    const location = Array.isArray(evidence?.locations)
      ? evidence.locations.find(
          (item) =>
            isRecord(item) &&
            item.path === excerpt.path &&
            typeof item.startLine === "number" &&
            item.startLine >= excerpt.start_line &&
            item.startLine <= excerpt.end_line,
        )
      : undefined;
    codeEvidence.push({
      path: excerpt.path,
      startLine: excerpt.start_line,
      endLine: excerpt.end_line,
      language: excerpt.path.split(".").at(-1),
      role: isRecord(location) ? text(location.role) : undefined,
      code: excerpt.code,
      references: [],
      sourceRevision: excerpt.revision,
      truncated: excerpt.truncated,
    });
  }
  return { codeEvidence, rootCause };
}

function hasEvidence(value: unknown): boolean {
  if (value == null) return false;
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.some(hasEvidence);
  if (isRecord(value))
    return Object.entries(value).some(
      ([key, item]) =>
        key !== "evidenceRefs" && key !== "evidence_refs" && hasEvidence(item),
    );
  return true;
}

export function RepositoryEvidenceSection({
  title,
  value,
  ordered = false,
  collapsible = false,
  nested = false,
  children,
}: {
  title: ReactNode;
  value: unknown;
  ordered?: boolean;
  collapsible?: boolean;
  nested?: boolean;
  children?: ReactNode;
}) {
  if (!hasEvidence(value)) return null;
  const Root = collapsible ? "details" : "section";
  const heading = (
    <FindingReportHeading nested={nested}>{title}</FindingReportHeading>
  );
  return (
    <Root
      className={nested ? "df-evidence-field" : "df-finding-report-section"}
      {...(collapsible ? { open: true } : {})}
    >
      {collapsible ? (
        <summary className="df-evidence-toggle">
          {heading}
          <WorkbenchIcon name="chevronDown" />
        </summary>
      ) : (
        heading
      )}
      <div className="df-finding-report-body">
        {children ?? (
          <RepositoryEvidenceContent value={value} ordered={ordered} />
        )}
      </div>
    </Root>
  );
}

export function RepositoryEvidenceContent({
  value,
  ordered = false,
  layout,
  label,
}: {
  value: unknown;
  ordered?: boolean;
  layout?: "attackPath" | "dataFlow" | "facts";
  label?: string;
}) {
  const intl = useIntl();
  if (!hasEvidence(value)) return null;
  if (typeof value === "string") return <Report>{value}</Report>;
  if (Array.isArray(value)) {
    const items = value.filter(hasEvidence);
    if (items.length === 1 && !ordered) {
      return (
        <RepositoryEvidenceContent
          value={items[0]}
          layout={layout}
          label={label}
        />
      );
    }
    const List = ordered ? "ol" : "ul";
    return (
      <List
        className={`space-y-2 pl-5 ${ordered ? "list-decimal" : "list-disc"}`}
      >
        {items.map((item, index) => (
          <li key={index}>
            <RepositoryEvidenceContent
              value={item}
              layout={layout}
              label={label}
            />
          </li>
        ))}
      </List>
    );
  }
  if (isRecord(value)) {
    if (layout === "dataFlow") return <CanonicalDataFlow value={value} />;
    const grouped = layout === "attackPath";
    const order = layout === "facts" ? factOrder : fieldOrder;
    const Field = grouped ? "section" : "dl";
    const Body = grouped ? "div" : "dd";
    // Some producers repeat the summary verbatim as their only step/assertion.
    // Keep one narrative copy, without changing the saved document or hiding
    // any distinct supporting evidence (including repeated multi-step lists).
    const repeatsSummary = (key: string, item: unknown) =>
      (key === "steps" || key === "assertions") &&
      Array.isArray(item) &&
      item.length === 1 &&
      text(value.summary) !== undefined &&
      text(item[0])?.trim() === text(value.summary)?.trim();
    const entries = Object.entries(value)
      .filter(
        ([key, item]) =>
          key !== "evidenceRefs" &&
          key !== "evidence_refs" &&
          key !== "language" &&
          !repeatsSummary(key, item) &&
          hasEvidence(item),
      )
      .sort(([a], [b]) => fieldRank(a, order) - fieldRank(b, order));
    function fieldLabel(key: string) {
      const name = Object.hasOwn(aliases, key) ? aliases[key] : key;
      return Object.hasOwn(labels, name)
        ? intl.formatMessage(labels[name as keyof typeof labels])
        : key.replace(/([a-z])([A-Z])/g, "$1 $2").replaceAll("_", " ");
    }
    if (layout === "facts") {
      return (
        <div className="df-canonical-evidence-stack">
          <RepositoryEvidenceContent value={value.summary} />
          <EvidenceFacts
            label={label}
            rows={entries
              .filter(([key]) => key !== "summary")
              .map(([key, item]) => ({
                key,
                label: fieldLabel(key),
                content:
                  key === "code" && typeof item === "string" ? (
                    <EvidenceCode code={item} language={text(value.language)} />
                  ) : (
                    <RepositoryEvidenceContent
                      value={item}
                      ordered={key === "steps" || key === "remediationTests"}
                    />
                  ),
              }))}
          />
        </div>
      );
    }
    return (
      <div className={grouped ? "df-attack-path-groups" : "df-evidence-fields"}>
        {entries.map(([key, item]) => {
          if (key === "summary")
            return <RepositoryEvidenceContent key={key} value={item} />;
          const labelKey = Object.hasOwn(aliases, key) ? aliases[key] : key;
          const label = fieldLabel(key);
          if (grouped && (labelKey === "impact" || labelKey === "likelihood")) {
            return (
              <CanonicalAssessment
                key={key}
                title={label}
                value={item}
                nested
              />
            );
          }
          if (!grouped && labelKey === "dataFlow" && isRecord(item)) {
            return <EvidenceDataFlow key={key} value={item} />;
          }
          return (
            <Field
              key={key}
              className={grouped ? "df-attack-path-group" : "df-evidence-field"}
            >
              {grouped ? (
                <FindingReportHeading nested>{label}</FindingReportHeading>
              ) : (
                <dt>{label}</dt>
              )}
              <Body>
                {key === "code" && typeof item === "string" ? (
                  <EvidenceCode
                    code={item}
                    language={
                      typeof value.language === "string"
                        ? value.language
                        : undefined
                    }
                  />
                ) : (
                  <RepositoryEvidenceContent
                    value={item}
                    ordered={key === "steps"}
                    layout={
                      grouped
                        ? labelKey === "dataFlow"
                          ? "dataFlow"
                          : "facts"
                        : undefined
                    }
                    label={label}
                  />
                )}
              </Body>
            </Field>
          );
        })}
      </div>
    );
  }
  return <span>{String(value)}</span>;
}

function EvidenceFacts({
  label,
  rows,
}: {
  label?: string;
  rows: { key: string; label: string; content: ReactNode }[];
}) {
  if (!rows.length) return null;
  return (
    <div className="df-evidence-facts-frame">
      <table className="df-evidence-facts" aria-label={label}>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <th scope="row">{row.label}</th>
              <td>{row.content}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function CanonicalAssessment({
  title,
  value,
  nested = false,
  explanationTarget,
}: {
  title: string;
  value: unknown;
  nested?: boolean;
  explanationTarget?: ConfidenceExplanationTarget;
}) {
  if (!hasEvidence(value)) return null;
  const { level, rationale, why, ...other } = isRecord(value) ? value : {};
  // Keep unexpected structured values in the report instead of coercing them
  // into an assessment level or discarding extra fields saved by a producer.
  const compact = typeof level === "string" && Boolean(level.trim());
  function explanation(field: "rationale" | "why", content: unknown) {
    const body = <RepositoryEvidenceContent value={content} />;
    return explanationTarget?.field === field ? (
      <div
        id={explanationTarget.id}
        tabIndex={-1}
        role="group"
        aria-label={title}
        aria-describedby={`${explanationTarget.id}-text`}
        className="df-confidence-explanation"
      >
        <div id={`${explanationTarget.id}-text`}>{body}</div>
      </div>
    ) : (
      body
    );
  }
  return (
    <section className="df-canonical-assessment">
      <div className="df-assessment-heading">
        <FindingReportHeading nested={nested}>{title}</FindingReportHeading>
        {compact && <span className="df-assessment-level">{level}</span>}
      </div>
      {compact ? (
        <>
          {explanation("rationale", rationale)}
          {why !== rationale && explanation("why", why)}
          {hasEvidence(other) && (
            <RepositoryEvidenceContent
              value={other}
              layout="facts"
              label={title}
            />
          )}
        </>
      ) : (
        <RepositoryEvidenceContent value={value} layout="facts" label={title} />
      )}
    </section>
  );
}

export function CanonicalValidation({
  validation,
  confidence,
  validationTitle,
  confidenceTitle,
  confidenceTarget,
}: {
  validation: unknown;
  confidence: unknown;
  validationTitle: string;
  confidenceTitle: string;
  confidenceTarget?: ConfidenceExplanationTarget;
}) {
  const assessment = (
    <CanonicalAssessment
      title={confidenceTitle}
      value={confidence}
      nested
      explanationTarget={confidenceTarget}
    />
  );
  // The YAML report uses the same paragraph for its validation summary and
  // confidence rationale. Keep that explanation next to its reported level.
  const summary = isRecord(validation) && text(validation.summary)?.trim();
  const shared =
    summary &&
    isRecord(confidence) &&
    text(confidence.rationale)?.trim() === summary;
  return (
    <div className="df-canonical-evidence-stack">
      {shared ? assessment : null}
      <RepositoryEvidenceContent
        value={
          shared && isRecord(validation)
            ? { ...validation, summary: undefined }
            : validation
        }
        layout="facts"
        label={validationTitle}
      />
      {shared ? null : assessment}
    </div>
  );
}

function CanonicalDataFlow({ value }: { value: Record<string, unknown> }) {
  const intl = useIntl();
  const { summary, source, transformations, sink, outcome, ...extra } = value;
  const transformationSteps = Array.isArray(transformations)
    ? transformations
    : [transformations];
  const fields = {
    source,
    transformations: transformationSteps,
    sink,
    outcome,
  };
  const keys = (
    ["source", "transformations", "sink", "outcome"] as const
  ).filter((key) => hasEvidence(fields[key]));
  // Some reports serialize the stages a second time as an arrow-separated
  // summary, with or without intermediate transformations. Keep all other prose.
  const summaryStages = text(summary)
    ?.trim()
    .split(/\s*(?:->|→)\s*/u);
  const finalStages = hasEvidence(outcome) ? [sink, outcome] : [sink];
  const repeatsStages =
    summaryStages &&
    [
      [source, ...finalStages],
      [source, ...transformationSteps, ...finalStages],
    ].some(
      (stages) =>
        stages.length === summaryStages.length &&
        stages.every(
          (stage, index) => text(stage)?.trim() === summaryStages[index],
        ),
    );
  return (
    <div className="df-evidence-fields">
      {!repeatsStages && <RepositoryEvidenceContent value={summary} />}
      <EvidenceFacts
        label={intl.formatMessage(labels.dataFlow)}
        rows={keys.map((key) => ({
          key,
          label: intl.formatMessage(labels[key]),
          content: (
            <RepositoryEvidenceContent
              value={fields[key]}
              ordered={key === "transformations"}
            />
          ),
        }))}
      />
      <RepositoryEvidenceContent value={extra} />
    </div>
  );
}

function EvidenceDataFlow({ value }: { value: Record<string, unknown> }) {
  const { source, transformations, sink, outcome, ...rest } = value;
  const stages = [
    source,
    ...(Array.isArray(transformations) ? transformations : [transformations]),
    sink,
    outcome,
  ].filter((item): item is string => !!text(item));
  if (stages.length < 2) return <RepositoryEvidenceContent value={value} />;
  return (
    <div className="df-evidence-fields">
      <ol className="df-evidence-flow">
        {stages.map((stage, index) => (
          <li key={index}>
            <span>
              <Report>{stage}</Report>
            </span>
            {index < stages.length - 1 ? (
              <WorkbenchIcon name="forward" />
            ) : null}
          </li>
        ))}
      </ol>
      <RepositoryEvidenceContent value={rest} />
    </div>
  );
}

export function EvidenceReference({ reference }: { reference: string }) {
  return (
    <FormattedMessage
      id="codex.security.findings.evidence.reference.label"
      defaultMessage="{reference, select, root_cause {Root cause} validation {Validation} attack_path {Attack path} other {Evidence}}"
      description="Part of a Security Cloud finding supported by this saved code snippet. Short label below the evidence title."
      values={{ reference }}
    />
  );
}

export function EvidenceRole({ role }: { role?: string }) {
  return (
    <FormattedMessage
      id="codex.security.findings.evidence.role.label"
      defaultMessage="{role, select, user_input {User input} source {Source} entrypoint {Entry point} entrypoint_wrapper {Entry point} propagation {Propagation} root_control {Missing control} sink {Sensitive operation} outcome {Outcome} expected_control {Expected control} other {Source evidence}}"
      description="Role of a saved source snippet in a Security Cloud finding. Short label below the evidence title."
      values={{ role: role ?? "other" }}
    />
  );
}

function EvidenceCode({
  code,
  language,
  location,
}: {
  code: string;
  language?: string;
  location?: string;
}) {
  // Do not parse source code as Markdown: literal HTML/backticks are evidence.
  return (
    <CodeBlockBase className="df-evidence-code">
      <div className="df-evidence-code-header">
        <span aria-hidden="true" className="df-evidence-code-icon">
          {"</>"}
        </span>
        <span>
          {location ?? (
            <FormattedMessage
              id="codex.security.findings.evidence.source_code.label"
              defaultMessage="Source excerpt"
              description="Header of a saved code snippet without a file location in a Security Cloud finding."
            />
          )}
        </span>
      </div>
      <CodeBlockBase.CopyButton copyValue={code} />
      <CodeBlockBase.Code language={language}>{code}</CodeBlockBase.Code>
    </CodeBlockBase>
  );
}

export function RepositoryCodeEvidence({ value }: { value: CodeEvidence[] }) {
  return value.map((item, index) => {
    const { path, startLine: start, endLine: end } = item;
    const role = <EvidenceRole role={item.role} />;
    return (
      <article key={item.id ?? index} className="df-evidence-card">
        <div>
          <FindingReportHeading nested>
            {item.label ?? role}
          </FindingReportHeading>
          <div className="df-evidence-context">
            {item.label && item.role ? <span>{role}</span> : null}
            {item.id && item.id !== item.label && (
              <span>
                <FormattedMessage
                  id="codex.security.findings.evidence.reported_reference_id"
                  defaultMessage="Reference {id}"
                  description="Identifier assigned to this code excerpt by the original finding report."
                  values={{ id: <code>{item.id}</code> }}
                />
              </span>
            )}
            {item.sourceRevision ? (
              <span>
                <FormattedMessage
                  id="codex.security.findings.evidence.source_revision.label"
                  defaultMessage="Source at {revision}"
                  description="Short label below a source excerpt title on a Security Cloud finding. The excerpt was fetched from the repository, not saved in the scan report. {revision} is the abbreviated scanned Git commit."
                  values={{ revision: item.sourceRevision.slice(0, 7) }}
                />
              </span>
            ) : null}
            {item.references.map((reference) => (
              <span key={reference}>
                <EvidenceReference reference={reference} />
              </span>
            ))}
          </div>
        </div>
        <EvidenceCode
          code={item.code}
          language={item.language}
          location={
            path
              ? `${path}${start ? `:${start}${end && end !== start ? `–${end}` : ""}` : ""}`
              : undefined
          }
        />
        {item.explanation ? <Report>{item.explanation}</Report> : null}
        {item.truncated ? (
          <p className="df-evidence-context">
            <FormattedMessage
              id="codex.security.findings.evidence.truncated.help_text"
              defaultMessage="Excerpt shortened. Open the source file to see the full context."
              description="Message below a shortened source excerpt on a Security Cloud finding. The pinned file link in the Evidence section opens the full source at the scanned commit."
            />
          </p>
        ) : null}
      </article>
    );
  });
}
