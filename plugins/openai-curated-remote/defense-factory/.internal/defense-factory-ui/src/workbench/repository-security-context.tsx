import { Expand } from "@oai/ds/icons/expand";
import { Pencil } from "@oai/ds/icons/pencil";
import { useId, useState, type ReactNode } from "react";
import { useLocation, useSearchParams } from "react-router";

import { Report, RequestState } from "../ui";
import type { DefenseFactoryResponse } from "../contract";
import {
  GeneratedThreatModelEditor,
  type GeneratedModel,
} from "./generated-threat-model";
import {
  PolicyBrowser,
  PolicyFileTree,
  useRepositoryPolicies,
} from "../validation-preview/policy-browser";
import { WorkbenchButton as Button, WorkbenchLink } from "./controls";
import { WorkbenchIcon } from "./icons";
export function RepositorySecurityContext({
  repoId,
  connectorId,
  repoUrl,
  fullName,
  model,
  configuration,
  configurationError,
  configurationLoading,
  expanded = false,
}: {
  repoId: string;
  connectorId?: string;
  repoUrl?: string;
  fullName?: string;
  model?: GeneratedModel;
  configuration?: DefenseFactoryResponse<"monitoring_get">;
  configurationError?: ReactNode;
  expanded?: boolean;
  configurationLoading: boolean;
}) {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const { listing, policies } = useRepositoryPolicies(repoId, connectorId);
  const [treeOpen, setTreeOpen] = useState(true);
  const scanId = configuration?.hid || configuration?.id;
  const canEdit = configuration?.permissions?.can_write === true;
  const editing = Boolean(
    expanded && canEdit && scanId && params.get("edit") === scanId,
  );
  const hasModels = Boolean(
    editing || model || configurationLoading || configurationError,
  );
  // An incomplete listing or failed request does not establish that a group is empty.
  const hasPolicies =
    !policies || !!policies.files.length || policies.incomplete;
  // Keep the queries mounted without reserving overview space before content is known.
  const waitingForContext =
    !expanded &&
    !model &&
    !configurationError &&
    !listing.error &&
    !policies?.files.length &&
    !policies?.incomplete;
  const requestedPolicy =
    params.get("document") === "policy" ||
    (!params.has("document") && params.has("policy"));
  const policy = hasPolicies && (requestedPolicy || !hasModels);
  const id = useId();
  if (!hasModels && !hasPolicies) return null;

  function selectDocument(document: string) {
    const next = new URLSearchParams(params);
    next.set("document", document);
    setParams(next, {
      replace: true,
      state: location.state,
    });
  }
  function contextUrl(document: string, edit?: string) {
    const next = new URLSearchParams(params);
    next.set("document", document);
    next.delete("edit");
    if (edit) next.set("edit", edit);
    return `/repositories/${encodeURIComponent(repoId)}/context?${next}`;
  }
  return (
    <section
      className="repository-security-context"
      style={waitingForContext ? { display: "none" } : undefined}
      aria-label="Security context"
      data-expanded={expanded}
      data-editing={editing && !policy}
    >
      {!expanded && (
        <h2 className="text-token-text-primary text-sm font-semibold">
          Security context
        </h2>
      )}
      <div className="repository-context-browser">
        <nav
          aria-label="Security context documents"
          className="repository-context-nav"
        >
          {hasModels && (
            <Button
              color="ghostSecondary"
              aria-pressed={!policy}
              aria-controls={`${id}-threat-model`}
              onClick={() => selectDocument("threat-model")}
            >
              <WorkbenchIcon name="document" />
              Threat model
            </Button>
          )}
          {hasPolicies && (
            <>
              <Button
                color="ghostSecondary"
                aria-expanded={policy && treeOpen}
                aria-pressed={policy}
                aria-controls={`${id}-files`}
                onClick={() => {
                  setTreeOpen(!policy || !treeOpen);
                  if (!policy) selectDocument("policy");
                }}
              >
                <WorkbenchIcon name="folder" />
                Security.md
                <WorkbenchIcon
                  name={policy && treeOpen ? "chevronDown" : "forward"}
                />
              </Button>
              <div id={`${id}-files`} hidden={!policy || !treeOpen}>
                {policy && (
                  <PolicyFileTree
                    repoId={repoId}
                    connectorId={connectorId}
                    fullName={fullName}
                  />
                )}
              </div>
            </>
          )}
        </nav>
        <div
          className="repository-context-document"
          tabIndex={0}
          aria-label="Security context document"
        >
          {/* Keep the full-page editor mounted while switching documents or refreshing. */}
          <div id={`${id}-threat-model`} hidden={policy}>
            {configurationError ??
              (configurationLoading && !model ? (
                <RequestState>Loading threat model…</RequestState>
              ) : (
                configuration &&
                (editing ? (
                  <GeneratedThreatModelEditor
                    key={scanId}
                    configuration={configuration}
                    model={model}
                    onClose={() => {
                      const next = new URLSearchParams(params);
                      next.delete("edit");
                      setParams(next, {
                        replace: true,
                        state: location.state,
                      });
                    }}
                  />
                ) : (
                  model && (
                    <section
                      className="repository-context-model"
                      aria-label="Repository threat model"
                    >
                      <header className="repository-context-toolbar">
                        <h3 className="font-mono text-sm">Threat model</h3>
                        <div className="flex gap-1">
                          {canEdit &&
                            scanId &&
                            (expanded ? (
                              <Button
                                color="ghostSecondary"
                                size="compact"
                                aria-label="Edit Repository threat model"
                                title="Edit threat model"
                                onClick={() => {
                                  const next = new URLSearchParams(params);
                                  next.set("edit", scanId);
                                  setParams(next, {
                                    replace: true,
                                    state: location.state,
                                  });
                                }}
                              >
                                <Pencil className="icon-sm" aria-hidden />
                              </Button>
                            ) : (
                              <WorkbenchLink
                                to={contextUrl("threat-model", scanId)}
                                state={location.state}
                                color="ghostSecondary"
                                size="compact"
                                aria-label="Edit Repository threat model"
                                title="Edit threat model"
                              >
                                <Pencil className="icon-sm" aria-hidden />
                              </WorkbenchLink>
                            ))}
                          {!expanded && (
                            <WorkbenchLink
                              to={contextUrl("threat-model")}
                              state={location.state}
                              color="ghostSecondary"
                              size="compact"
                              aria-label="Expand threat model"
                            >
                              <Expand className="icon-sm" aria-hidden />
                            </WorkbenchLink>
                          )}
                        </div>
                      </header>
                      <div className="repository-context-body">
                        <Report>{model.content}</Report>
                      </div>
                    </section>
                  )
                ))
              ))}
          </div>
          <div id={`${id}-policy`} hidden={!policy}>
            {policy && (
              <PolicyBrowser
                repoId={repoId}
                connectorId={connectorId}
                repoUrl={repoUrl}
                expandTo={expanded ? undefined : contextUrl("policy")}
              />
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
