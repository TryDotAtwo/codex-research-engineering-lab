import { Textarea } from "@oai/ds/ui/textarea";
import { useMutation } from "@tanstack/react-query";
import { useId, useRef, useState, type ReactNode } from "react";
import { FormattedMessage } from "react-intl";

import { DefenseFactoryRequestError } from "../client";
import { Report, RequestState } from "../ui";
import {
  useRepositoryThreatModels,
  useSaveRepositoryThreatModels,
  type RepositoryThreatModel,
  type RepositoryThreatModels,
} from "../use-repository-threat-models";
import { WorkbenchButton as Button, WorkbenchInput } from "./controls";

type EditableModel = Pick<
  RepositoryThreatModel,
  "name" | "scope" | "content"
> & {
  id?: string;
};
type Draft = {
  collection: RepositoryThreatModels;
  model: EditableModel;
  deleting: boolean;
};

export function ThreatModelDocuments({
  models,
  actions,
}: {
  models: RepositoryThreatModel[];
  actions?: (model: RepositoryThreatModel) => ReactNode;
}) {
  return (
    <div className="space-y-4">
      {models.map((model) => (
        <section
          key={model.id}
          aria-label={model.name}
          className="df-repository-report border-token-border-light min-w-0 space-y-4 rounded-[12px] border p-4 text-[14px] leading-5 wrap-anywhere"
        >
          <header className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <h3 className="font-semibold">{model.name}</h3>
              <p className="text-token-text-secondary text-xs">
                <FormattedMessage
                  id="defenseFactory.repositoryThreatModels.metadata"
                  defaultMessage="Directory: {scope} · Revision {revision}"
                  description="Directory scope and saved revision of a cloud-managed repository threat model."
                  values={{ scope: model.scope, revision: model.revision }}
                />
              </p>
            </div>
            {actions?.(model)}
          </header>
          <Report>{model.content}</Report>
        </section>
      ))}
    </div>
  );
}

export function RepositoryThreatModelsPanel({
  repoId,
  legacyModel,
}: {
  repoId: string;
  legacyModel?: string | null;
}) {
  const query = useRepositoryThreatModels(repoId);
  const mutation = useSaveRepositoryThreatModels(repoId);
  const [editedDraft, setDraft] = useState<Draft>();
  const restoreFocus = useRef<string | undefined>(undefined);
  const id = useId();
  const reload = useMutation({
    mutationFn: async () => {
      const result = await query.refetch();
      if (result.isSuccess) {
        restoreFocus.current = "add";
        setDraft(undefined);
        mutation.reset();
      }
    },
  });
  const pending = mutation.isPending || reload.isPending;
  const conflict =
    mutation.error instanceof DefenseFactoryRequestError &&
    [409, 412].includes(mutation.error.status ?? 0);
  const denied =
    mutation.error instanceof DefenseFactoryRequestError &&
    [401, 403, 404].includes(mutation.error.status ?? 0);
  const readable = query.isFetchedAfterMount && !query.error && !!query.data;
  // An untouched empty form follows the latest collection. The first change
  // stores this draft so a refresh cannot replace its version or input.
  const draft: Draft | undefined =
    editedDraft ??
    (readable && query.data?.models.length === 0
      ? {
          collection: query.data,
          model: { name: "", scope: ".", content: "" },
          deleting: false,
        }
      : undefined);
  const original = draft?.collection.models.find(
    (model) => model.id === draft.model.id,
  );
  const dirty =
    draft &&
    (draft.deleting ||
      !original ||
      original.name !== draft.model.name ||
      original.scope !== draft.model.scope ||
      original.content !== draft.model.content);
  const scope = draft?.model.scope.trim() ?? "";
  const scopeValid =
    scope === "." ||
    (scope.length > 0 &&
      !/^[a-z]:|[\\\u0000-\u001f\u007f-\u009f]/i.test(scope) &&
      scope
        .split("/")
        .every((part) => part !== "" && part !== "." && part !== ".."));
  const canSave =
    !!draft &&
    readable &&
    dirty &&
    !pending &&
    !conflict &&
    !denied &&
    !!draft.model.name.trim() &&
    scopeValid &&
    !!draft.model.content.trim();

  function edit(model: EditableModel, deleting = false) {
    if (!readable || !query.data || pending) return;
    mutation.reset();
    // Retain the whole collection version from the start of the edit. A refresh
    // must not silently turn a stale replacement into a write of newer data.
    const { id, name, scope, content } = model;
    setDraft({
      collection: query.data,
      model: { id, name, scope, content },
      deleting,
    });
  }
  function save() {
    if (!canSave || !draft) return;
    const updated = {
      ...draft.model,
      name: draft.model.name.trim(),
      scope: draft.model.scope.trim(),
    };
    const models = draft.collection.models.flatMap(
      ({ id, name, scope, content }) =>
        id !== draft.model.id
          ? [{ id, name, scope, content }]
          : draft.deleting
            ? []
            : [updated],
    );
    mutation.mutate(
      {
        version: draft.collection.version,
        models: draft.model.id ? models : [...models, updated],
      },
      {
        onSuccess: (data) => {
          restoreFocus.current = draft.deleting
            ? "add"
            : draft.model.id ?? data.models.at(-1)?.id ?? "add";
          setDraft(undefined);
        },
      },
    );
  }
  function update(values: Partial<EditableModel>) {
    setDraft((current) => {
      const editing = current ?? draft;
      return editing
        ? { ...editing, model: { ...editing.model, ...values } }
        : undefined;
    });
  }

  return (
    <section className="flex min-w-0 flex-col gap-3" aria-label="Threat models">
      {!draft && (
        <div className="flex justify-end">
          <Button
            disabled={!readable || (query.data?.models.length ?? 0) >= 50}
            ref={(button) => {
              if (button && restoreFocus.current === "add") {
                restoreFocus.current = undefined;
                button.focus();
              }
            }}
            title={
              query.data?.models.length === 50
                ? "A repository can have up to 50 threat models."
                : undefined
            }
            onClick={() => edit({ name: "", scope: ".", content: "" })}
          >
            Add threat model
          </Button>
        </div>
      )}
      <div className="space-y-4">
        <p className="text-token-text-secondary text-sm">
          Cloud-managed models apply to their directory and its descendants,
          alongside SECURITY.md files. More specific directories take
          precedence; conflicts at the same scope are reported in the scan.
        </p>
        {!readable ? (
          <RequestState error={query.error} retry={() => query.refetch()}>
            Threat models couldn’t be loaded.
          </RequestState>
        ) : draft ? (
          <form
            className="df-repository-report border-token-border-light space-y-4 rounded-[12px] border p-4"
            onSubmit={(event) => {
              event.preventDefault();
              save();
            }}
          >
            {!editedDraft && legacyModel?.trim() && (
              <Button
                type="button"
                color="outlineSurface"
                onClick={() =>
                  edit({
                    name: "Repository threat model",
                    scope: ".",
                    content: legacyModel,
                  })
                }
              >
                Import existing model
              </Button>
            )}
            {draft.deleting ? (
              <p>
                Delete “{draft.model.name}”? Future scans will no longer use
                it. Existing scan records keep their captured revision.
              </p>
            ) : (
              <fieldset disabled={pending || denied} className="space-y-4">
                <label className="flex flex-col gap-2">
                  <span className="text-sm font-medium">Name</span>
                  <WorkbenchInput
                    autoFocus
                    ref={(input) => {
                      if (input && restoreFocus.current === "add") {
                        restoreFocus.current = undefined;
                        input.focus();
                      }
                    }}
                    maxLength={200}
                    value={draft.model.name}
                    onChange={(event) => update({ name: event.target.value })}
                  />
                </label>
                <div className="flex flex-col gap-2">
                  <label
                    htmlFor={`${id}-scope`}
                    className="text-sm font-medium"
                  >
                    Directory scope
                  </label>
                  <WorkbenchInput
                    id={`${id}-scope`}
                    maxLength={1024}
                    value={draft.model.scope}
                    placeholder=". or services/payments"
                    aria-describedby={`${id}-scope-help`}
                    aria-invalid={!scopeValid}
                    onChange={(event) =>
                      update({ scope: event.target.value })
                    }
                  />
                  <span
                    id={`${id}-scope-help`}
                    className="text-token-text-secondary text-xs"
                  >
                    Use . for the repository root, or a relative directory
                    path without a leading/trailing slash or .. segments. All
                    applicable models are combined.
                  </span>
                </div>
                <div className="flex flex-col gap-2">
                  <label
                    htmlFor={`${id}-content`}
                    className="text-sm font-medium"
                  >
                    Threat model
                  </label>
                  <Textarea
                    id={`${id}-content`}
                    aria-describedby={`${id}-content-help`}
                    rows={8}
                    resize="vertical"
                    maxHeight={400}
                    maxLength={100000}
                    value={draft.model.content}
                    onChange={(event) =>
                      update({ content: event.target.value })
                    }
                  />
                  <span
                    id={`${id}-content-help`}
                    className="text-token-text-secondary text-xs"
                  >
                    Supports Markdown. Saved changes apply to future scans.
                  </span>
                </div>
              </fieldset>
            )}
            {mutation.error && (
              <>
                <RequestState
                  error={mutation.error}
                  retry={canSave ? save : undefined}
                >
                  {conflict
                    ? "Threat models changed while you were editing. Your changes are still here. Reload before saving again."
                    : denied
                      ? "You don’t have permission to change these threat models."
                      : "Couldn’t save threat models. Your changes are still here."}
                </RequestState>
                <Button
                  type="button"
                  size="compact"
                  color="outlineSurface"
                  disabled={pending}
                  onClick={() => reload.mutate()}
                >
                  Discard changes and reload threat models
                </Button>
              </>
            )}
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                color="outlineSurface"
                disabled={pending}
                onClick={() => {
                  restoreFocus.current = draft.model.id ?? "add";
                  setDraft(undefined);
                  mutation.reset();
                }}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                color={draft.deleting ? "dangerSolid" : "primary"}
                disabled={!canSave}
                loading={mutation.isPending}
              >
                {draft.deleting ? "Delete threat model" : "Save threat model"}
              </Button>
            </div>
          </form>
        ) : query.data?.models.length ? (
          <ThreatModelDocuments
            models={query.data.models}
            actions={(model) => (
              <div className="flex gap-2">
                <Button
                  size="compact"
                  color="ghostSecondary"
                  aria-label={`Edit ${model.name}`}
                  ref={(button) => {
                    if (button && restoreFocus.current === model.id) {
                      restoreFocus.current = undefined;
                      button.focus();
                    }
                  }}
                  onClick={() => edit(model)}
                >
                  Edit
                </Button>
                <Button
                  size="compact"
                  color="ghostSecondary"
                  aria-label={`Delete ${model.name}`}
                  onClick={() => edit(model, true)}
                >
                  Delete
                </Button>
              </div>
            )}
          />
        ) : null}
      </div>
    </section>
  );
}
