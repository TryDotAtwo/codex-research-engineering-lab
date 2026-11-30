import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { canonicalAccessLost } from "../canonical-access";
import { DefenseFactoryRequestError, securityClient } from "../client";
import type { DefenseFactoryResponse } from "../contract";
import { cacheSavedMonitoring } from "../monitoring-cache";
import { RequestState } from "../ui";
import { WorkbenchButton as Button } from "./controls";
import { ThreatModelEditor } from "./threat-model-editor";

type Configuration = DefenseFactoryResponse<"monitoring_get">;
export type GeneratedModel = {
  content: string;
  record?: Record<string, unknown>;
};

export function generatedThreatModel(
  configuration?: Configuration,
): GeneratedModel | undefined {
  const input = configuration?.scan_input;
  if (
    !input ||
    !("project_overview" in input) ||
    !input.project_overview?.trim()
  )
    return;
  const raw = input.project_overview;
  try {
    const record = JSON.parse(raw);
    if (record && typeof record === "object" && !Array.isArray(record)) {
      return typeof record.threat_model === "string" &&
        record.threat_model.trim()
        ? { content: record.threat_model, record }
        : undefined;
    }
  } catch {
    // Older scans stored Markdown directly.
  }
  return { content: raw };
}

export function GeneratedThreatModelEditor({
  configuration,
  model,
  onClose,
}: {
  configuration: Configuration;
  model?: GeneratedModel;
  onClose: () => void;
}) {
  const cache = useQueryClient();
  // Polling can update the configuration while the editor is open. Save against the original version.
  const [original] = useState({ configuration, model });
  const [content, setContent] = useState(model?.content ?? "");
  const overview = original.model?.record
    ? JSON.stringify({ ...original.model.record, threat_model: content })
    : content;
  const tooLong = overview.length > 100_000 && [...overview].length > 100_000;
  const save = useMutation({
    mutationFn: () =>
      securityClient.request({
        operation: "monitoring_update",
        parameters: {
          path: { id: original.configuration.hid || original.configuration.id },
        },
        requestBody: {
          version: original.configuration.version,
          project_overview: overview,
        },
      }),
    onSuccess: (updated) => cacheSavedMonitoring(cache, updated),
    onError: () =>
      cache.invalidateQueries({
        queryKey: ["monitoring", original.configuration.hid],
        exact: true,
      }),
  });
  const status =
    save.error instanceof DefenseFactoryRequestError
      ? save.error.status
      : undefined;
  const conflict = status === 409 || status === 412;
  const denied = canonicalAccessLost(save.error);
  if (!original.model) return null;
  const canSave =
    !!content.trim() &&
    content !== original.model.content &&
    !save.isPending &&
    !tooLong &&
    !conflict &&
    !denied;
  return (
    <form
      className="repository-context-editor"
      onSubmit={(event) => {
        event.preventDefault();
        if (canSave) save.mutate(undefined, { onSuccess: onClose });
      }}
    >
      <header className="repository-context-toolbar">
        <span className="font-mono text-sm">Threat model</span>
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            size="compact"
            radius="full"
            color="outlineSurface"
            disabled={save.isPending}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            size="compact"
            radius="full"
            color="primary"
            aria-label="Save threat model"
            disabled={!canSave}
            loading={save.isPending}
          >
            Save
          </Button>
        </div>
      </header>
      <ThreatModelEditor
        value={content}
        onChange={setContent}
        disabled={save.isPending || denied}
      />
      {tooLong && (
        <p role="status">
          Shorten the threat model. The scan overview can contain up to 100,000
          characters in total.
        </p>
      )}
      {save.error && (
        <RequestState error={save.error}>
          {conflict
            ? "Monitoring settings changed while you were editing. Copy your changes, then cancel and reopen the editor to use the latest version."
            : denied
              ? "You no longer have permission to edit this scan’s threat model."
              : "Couldn’t save the threat model. Your changes are still here. Try saving again."}
        </RequestState>
      )}
    </form>
  );
}
