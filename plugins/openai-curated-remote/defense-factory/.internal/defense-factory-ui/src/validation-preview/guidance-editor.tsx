import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Textarea } from "@oai/ds/ui/textarea";
import { WorkbenchButton as Button } from "../workbench/controls";
import { RequestState } from "../ui";
import {
  useRepositoryContext,
  useSaveRepositoryContext,
} from "./use-repository-context";

export function GuidanceEditor({
  repoId,
  onClose,
}: {
  repoId: string;
  onClose: () => void;
}) {
  const query = useRepositoryContext(repoId);
  const mutation = useSaveRepositoryContext(repoId);
  const [draft, setDraft] = useState<{ text: string; version: number }>();
  const reload = useMutation({
    mutationFn: async () => {
      const refreshed = await query.refetch();
      if (refreshed.isSuccess) {
        setDraft(undefined);
        mutation.reset();
      }
    },
  });
  const text = draft?.text ?? query.context;
  const dirty = !!draft && text !== query.context;
  const pending = mutation.isPending || reload.isPending;
  if (!query.data)
    return (
      <RequestState error={query.error} retry={() => query.refetch()}>
        Additional guidance couldn’t be loaded.
      </RequestState>
    );
  const canSave = dirty && !pending;
  function save() {
    if (canSave && draft)
      mutation.mutate(
        { additional_context: draft.text, version: draft.version },
        { onSuccess: onClose },
      );
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="df-monitoring-field-hint">
        Add deployment details and security expectations to help validate
        findings in future scans.
      </p>
      <Textarea
        aria-label="Additional guidance"
        autoFocus
        rows={6}
        resize="vertical"
        maxHeight={320}
        maxLength={64000}
        value={text}
        disabled={pending}
        onChange={(event) =>
          setDraft({
            text: event.target.value,
            version: draft?.version ?? query.data?.version ?? 0,
          })
        }
      />
      {query.error && (
        <RequestState error={query.error} retry={() => query.refetch()}>
          Additional guidance couldn’t be refreshed.
        </RequestState>
      )}
      {mutation.error && (
        <RequestState error={mutation.error} retry={canSave ? save : undefined}>
          Couldn’t save guidance. Your changes are still here.
        </RequestState>
      )}
      {mutation.error && (
        <Button
          type="button"
          size="compact"
          color="outlineSurface"
          disabled={pending}
          onClick={() => reload.mutate()}
        >
          Discard changes and reload saved guidance
        </Button>
      )}
      <div className="proposal-actions">
        <Button
          type="button"
          size="compact"
          color="outlineSurface"
          disabled={pending}
          onClick={onClose}
        >
          Cancel
        </Button>
        <Button
          type="button"
          size="compact"
          disabled={!canSave}
          loading={mutation.isPending}
          onClick={save}
        >
          Save guidance
        </Button>
      </div>
    </div>
  );
}
