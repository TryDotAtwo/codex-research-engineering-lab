import { Textarea } from "@oai/ds/ui/textarea";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { useCloud } from "./app-context";
import { DefenseFactoryRequestError, securityClient } from "./client";
import type { DefenseFactoryResponse } from "./contract";
import { Report, RequestState } from "./ui";
import { WorkbenchButton as Button } from "./workbench/controls";

type RubricResponse = DefenseFactoryResponse<"severity_rubric_get">;

function isDeniedRead(error: unknown): boolean {
  return (
    error instanceof DefenseFactoryRequestError &&
    (error.status === 401 || error.status === 403 || error.status === 404)
  );
}

function hasUnsupportedControls(markdown: string): boolean {
  for (const character of markdown) {
    const code = character.charCodeAt(0);
    if (
      (code < 32 || (code >= 127 && code <= 159)) &&
      code !== 9 &&
      code !== 10 &&
      code !== 13
    )
      return true;
  }
  return false;
}

export function SeverityRubric() {
  const cloud = useCloud();
  const scope = [
    cloud.accountId,
    cloud.identity?.userId,
    cloud.identity?.workspaceId,
  ];
  return <ScopedRubric key={JSON.stringify(scope)} scope={scope} />;
}

function ScopedRubric({ scope }: { scope: (string | null | undefined)[] }) {
  const queryKey = ["severity-rubric", ...scope];
  const queryClient = useQueryClient();
  const query = useQuery<RubricResponse | null>({
    queryKey,
    queryFn: async ({ signal }) => {
      try {
        return await securityClient.request({
          operation: "severity_rubric_get",
        });
      } catch (error) {
        if (!signal.aborted && isDeniedRead(error)) {
          // Missing rubrics return 200; 404 masks lost workspace access.
          // Clear only this scope so failed or pending retries cannot reveal it.
          queryClient.setQueryData<RubricResponse | null>(queryKey, null);
        }
        throw error;
      }
    },
    retry: false,
    refetchOnWindowFocus: false,
  });
  if (!query.data) {
    return (
      <RequestState error={query.error} retry={() => void query.refetch()} />
    );
  }
  return (
    <>
      {query.error && (
        <RequestState error={query.error} retry={() => void query.refetch()} />
      )}
      <RubricEditor
        initial={query.data}
        canUpdate={query.data.can_update && query.data.editing_enabled}
        queryKey={queryKey}
        refetch={async () => {
          const result = await query.refetch();
          return result.error ? null : result.data ?? null;
        }}
      />
    </>
  );
}

function RubricEditor({
  initial,
  canUpdate,
  queryKey,
  refetch,
}: {
  initial: RubricResponse;
  canUpdate: boolean;
  queryKey: (string | null | undefined)[];
  refetch: () => Promise<RubricResponse | null>;
}) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const [saved, setSaved] = useState(initial);
  const [markdown, setMarkdown] = useState(initial.rubric?.markdown ?? "");
  const [readingFile, setReadingFile] = useState(false);
  const [fileError, setFileError] = useState(false);
  const [reloading, setReloading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  // A late file read must not replace subsequent typing or another workspace's draft.
  const editGeneration = useRef(0);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      editGeneration.current += 1;
    };
  }, []);
  const bytes = new TextEncoder().encode(markdown).byteLength;
  const valid =
    !hasUnsupportedControls(markdown) && bytes <= saved.max_markdown_bytes;
  const submittedMarkdown = markdown.trim() ? markdown : "";
  const dirty = submittedMarkdown !== (saved.rubric?.markdown ?? "");
  const save = useMutation({
    mutationFn: (body: { markdown: string; expected_revision: number }) =>
      securityClient.request({
        operation: "severity_rubric_update",
        requestBody: body,
      }),
    onSuccess: (data) => {
      // A completed save must not undo an access denial or cancel its recheck.
      if (!mounted.current || !queryClient.getQueryData(queryKey)) return;
      queryClient.setQueryData(queryKey, data);
      setSaved(data);
      // Keep edits made while this request was in flight.
    },
  });
  useEffect(() => {
    if (
      !dirty &&
      !readingFile &&
      !save.isPending &&
      (initial.rubric?.revision ?? 0) > (saved.rubric?.revision ?? 0)
    ) {
      setSaved(initial);
      setMarkdown(initial.rubric?.markdown ?? "");
    }
  }, [initial, saved, dirty, readingFile, save.isPending]);
  const conflict =
    save.error instanceof DefenseFactoryRequestError &&
    save.error.status === 409;
  async function reload() {
    setReloading(true);
    const generation = ++editGeneration.current;
    setReadingFile(false);
    try {
      const data = await refetch();
      if (data && mounted.current && editGeneration.current === generation) {
        setSaved(data);
        setMarkdown(data.rubric?.markdown ?? "");
        setFileError(false);
        save.reset();
      }
    } finally {
      if (mounted.current) setReloading(false);
    }
  }
  return (
    <section className="flex min-w-0 flex-col gap-5">
      <h2 className="heading-md">
        <FormattedMessage
          id="defenseFactory.rubric.title"
          defaultMessage="Severity guidance"
          description="Heading for workspace severity guidance settings."
        />
      </h2>
      <p className="text-secondary">
        <FormattedMessage
          id="defenseFactory.rubric.description"
          defaultMessage="Save Markdown guidance for how your workspace prioritizes security findings across all repositories. Clear all text and save to use the default severity rubric. Workspace members with Daybreak access can update this guidance. Saving guidance does not reclassify existing findings."
          description="Explains the workspace-wide scope and effect of saving a rubric."
        />
      </p>
      {initial.default_rubric_markdown && (
        <details className="rounded-xl border border-default p-4">
          <summary className="cursor-pointer font-medium">
            <FormattedMessage
              id="defenseFactory.rubric.defaultTitle"
              defaultMessage="Default severity rubric"
              description="Expand the default severity reference guidance."
            />
          </summary>
          <p className="mt-3 text-sm text-secondary">
            <FormattedMessage
              id="defenseFactory.rubric.defaultDescription"
              defaultMessage="Daybreak uses this rubric when no workspace guidance is saved. Saved workspace guidance takes precedence."
              description="Distinguishes default reference guidance from saved workspace guidance."
            />
          </p>
          <div
            className="mt-4 max-h-80 overflow-y-auto"
            tabIndex={0}
            role="region"
            aria-label={intl.formatMessage({
              id: "defenseFactory.rubric.defaultContent",
              defaultMessage: "Default severity rubric content",
              description:
                "Accessible label for the scrollable default severity guidance.",
            })}
          >
            <Report>{initial.default_rubric_markdown}</Report>
          </div>
        </details>
      )}
      {!initial.editing_enabled && (
        <p role="status">
          <FormattedMessage
            id="defenseFactory.rubric.editingUnavailable"
            defaultMessage="Rubric editing is not available for this workspace yet. Saved guidance is still available to view."
            description="Explains that rubric editing is temporarily unavailable."
          />
        </p>
      )}
      {initial.editing_enabled && !canUpdate && (
        <p role="status">
          <FormattedMessage
            id="defenseFactory.rubric.readOnly"
            defaultMessage="You have read-only access to this rubric."
            description="Explains read-only rubric access."
          />
        </p>
      )}
      <label htmlFor="severity-rubric-markdown" className="font-medium">
        <FormattedMessage
          id="defenseFactory.rubric.markdown"
          defaultMessage="Markdown rubric"
          description="Label for the severity guidance editor."
        />
      </label>
      <Textarea
        id="severity-rubric-markdown"
        className="df-rubric-editor"
        value={markdown}
        readOnly={!canUpdate}
        rows={18}
        onChange={(event) => {
          editGeneration.current += 1;
          setReadingFile(false);
          setMarkdown(event.target.value);
          setFileError(false);
        }}
        aria-describedby="severity-rubric-limit"
      />
      <p id="severity-rubric-limit" className="text-sm text-secondary">
        {canUpdate ? (
          <FormattedMessage
            id="defenseFactory.rubric.limit"
            defaultMessage="{bytes, number} / {limit, number} bytes. Upload a UTF-8 Markdown file or edit the text above."
            description="File format and byte limit for rubric content."
            values={{ bytes, limit: saved.max_markdown_bytes }}
          />
        ) : (
          <FormattedMessage
            id="defenseFactory.rubric.readOnlyLimit"
            defaultMessage="{bytes, number} / {limit, number} bytes."
            description="Byte count and limit for saved read-only rubric content."
            values={{ bytes, limit: saved.max_markdown_bytes }}
          />
        )}
      </p>
      {fileError && (
        <p role="alert">
          <FormattedMessage
            id="defenseFactory.rubric.fileError"
            defaultMessage="Choose a nonempty UTF-8 Markdown file within the size limit, without control characters other than tabs and line breaks."
            description="Invalid rubric file message."
          />
        </p>
      )}
      {save.error &&
        (conflict ? (
          <p role="alert">
            <FormattedMessage
              id="defenseFactory.rubric.conflict"
              defaultMessage="Someone updated the rubric. Your draft is still here. Copy any edits you want to keep, then reload the saved rubric before saving again."
              description="Conflict explanation preserving unsaved changes."
            />
          </p>
        ) : (
          <RequestState error={save.error} />
        ))}
      {save.isSuccess && !dirty && (
        <p role="status">
          <FormattedMessage
            id="defenseFactory.rubric.saved"
            defaultMessage="Rubric saved"
            description="Rubric save confirmation."
          />
        </p>
      )}
      {canUpdate && (
        <div className="flex flex-wrap gap-3">
          <input
            ref={fileInput}
            type="file"
            accept=".md,.markdown,text/markdown,text/plain"
            className="hidden"
            aria-label={intl.formatMessage({
              id: "defenseFactory.rubric.upload",
              defaultMessage: "Upload Markdown",
              description: "Upload rubric file button.",
            })}
            onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              const generation = ++editGeneration.current;
              setReadingFile(true);
              try {
                if (file.size > saved.max_markdown_bytes)
                  throw new Error("File too large");
                const text = new TextDecoder("utf-8", { fatal: true }).decode(
                  await file.arrayBuffer(),
                );
                if (
                  !text.trim() ||
                  hasUnsupportedControls(text) ||
                  new TextEncoder().encode(text).byteLength >
                    saved.max_markdown_bytes
                )
                  throw new Error("Invalid Markdown");
                if (editGeneration.current !== generation) return;
                setMarkdown(text);
                setFileError(false);
              } catch {
                if (editGeneration.current === generation) setFileError(true);
              } finally {
                if (editGeneration.current === generation)
                  setReadingFile(false);
              }
            }}
          />
          <Button
            color="outlineSurface"
            loading={readingFile}
            onClick={() => fileInput.current?.click()}
          >
            <FormattedMessage
              id="defenseFactory.rubric.upload"
              defaultMessage="Upload Markdown"
              description="Upload rubric file button."
            />
          </Button>
          <Button
            disabled={
              !valid ||
              !dirty ||
              readingFile ||
              save.isPending ||
              reloading ||
              conflict
            }
            loading={save.isPending}
            onClick={() =>
              save.mutate({
                markdown: submittedMarkdown,
                expected_revision: saved.rubric?.revision ?? 0,
              })
            }
          >
            <FormattedMessage
              id="defenseFactory.rubric.save"
              defaultMessage="Save rubric"
              description="Save workspace severity guidance."
            />
          </Button>
          <Button
            color="outlineSurface"
            disabled={save.isPending || reloading}
            onClick={() => void reload()}
          >
            <FormattedMessage
              id="defenseFactory.rubric.reload"
              defaultMessage="Reload saved rubric"
              description="Replace draft with latest saved rubric."
            />
          </Button>
        </div>
      )}
    </section>
  );
}
