import { Checkbox } from "@oai/ds/ui/checkbox";
import { ReportIntakeConfirmation } from "./report-intake-confirmation";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { FormattedMessage } from "react-intl";
import { AssessmentRevisionPicker } from "./assessment-revision-picker";
import { getImportUploads } from "./client";
import { ImportRepositoryPicker } from "./import-repository-picker";
import type { FileImportRequest } from "./pending-import-request";
import type { UploadedReportFile } from "./report-upload";
import { WorkbenchButton } from "./workbench/controls";

type Choice = NonNullable<FileImportRequest["target_selection"]>;
type Props = {
  file: UploadedReportFile;
  format: FileImportRequest["input"]["format"];
  scopeKey: string;
  ready: boolean;
  workspace: string | null;
  submit: (choice?: Choice) => void;
};
export function FileTargetPreview({
  file,
  format,
  scopeKey,
  ready,
  workspace,
  submit,
}: Props) {
  const [open, setOpen] = useState(false);
  const [group, setGroup] = useState("records_0");
  const [revision, setRevision] = useState<string>();
  const [selected, setSelected] = useState<number[]>([]);
  const [assignments, setAssignments] = useState<Choice["members"]>([]);
  const page = useQuery({
    queryKey: ["private-file-target-preview", scopeKey, group, revision],
    enabled: open,
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const host = await getImportUploads();
      if (!host) throw new Error("Preview unavailable");
      try {
        const context = await host.getContext();
        if (
          context.nativeFileTargetPreviewVersion !== 1 ||
          context.context_version !== file.contextVersion ||
          !host.getFileTargetPreview
        )
          throw new Error("Preview unavailable");
        const result = await host.getFileTargetPreview(
          file.id,
          {
            format,
            file_sha256: file.sha256,
            group_id: group,
            ...(revision ? { adapter_revision: revision } : {}),
          },
          file.contextVersion,
        );
        if (result.status !== "ok")
          throw new Error(
            result.httpStatus === 413
              ? "preview_too_large"
              : "Preview unavailable",
          );
        const p = result.preview;
        if (
          p.file_id !== file.id ||
          p.file_sha256 !== file.sha256 ||
          p.format !== format ||
          p.group_id !== group ||
          (revision && revision !== p.adapter_revision)
        )
          throw new Error("Different file preview");
        return p;
      } finally {
        await host.cancel().catch(() => {});
      }
    },
  });
  const data = page.isFetching || page.error ? undefined : page.data;
  const reading = open && !data && !page.error;
  function reset() {
    setSelected([]);
    setAssignments([]);
  }
  const sourceIds = new Set(assignments.map((row) => row.source_finding_id));
  const valid =
    !!data &&
    sourceIds.size === assignments.length &&
    assignments.every((m) =>
      data.members.some(
        (row) =>
          row.record_index === m.record_index &&
          row.source_finding_id === m.source_finding_id,
      ),
    );
  const targetSelection =
    assignments.length && data
      ? {
          file_sha256: data.file_sha256,
          adapter_revision: data.adapter_revision,
          members: assignments,
        }
      : undefined;
  return (
    <div className="flex min-w-0 flex-col items-start gap-2">
      <WorkbenchButton
        color="outlineSurface"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
          reset();
          setRevision(undefined);
          setGroup("records_0");
        }}
      >
        {reading ? (
          <FormattedMessage
            id="defenseFactory.filePreview.cancel"
            defaultMessage="Cancel preview"
          />
        ) : open ? (
          <FormattedMessage
            id="defenseFactory.filePreview.skip"
            defaultMessage="Continue without repository targets"
          />
        ) : (
          <FormattedMessage
            id="defenseFactory.filePreview.review"
            defaultMessage="Choose repository targets before import"
          />
        )}
      </WorkbenchButton>
      {open && (
        <>
          {!data && (
            <p role="status">
              {page.error?.message === "preview_too_large" ? (
                <FormattedMessage
                  id="defenseFactory.filePreview.tooLarge"
                  defaultMessage="This file is too large to preview. Import it privately, then choose targets in the run."
                />
              ) : page.error ? (
                <FormattedMessage
                  id="defenseFactory.filePreview.failed"
                  defaultMessage="The saved file could not be previewed. You can still import it and choose targets in the private run."
                />
              ) : (
                <FormattedMessage
                  id="defenseFactory.filePreview.loading"
                  defaultMessage="Reading saved report rows…"
                />
              )}
            </p>
          )}
          {data && (
            <>
              <p>
                <FormattedMessage
                  id="defenseFactory.filePreview.help"
                  defaultMessage="Select rows from this group, then choose a repository and revision for their private assessment."
                />
              </p>
              {data.members.map((row) => (
                <label
                  key={row.record_index}
                  className="flex min-w-0 items-start gap-2 break-all"
                >
                  <Checkbox
                    disabled={!row.source_finding_id}
                    checked={selected.includes(row.record_index)}
                    onCheckedChange={(value) =>
                      setSelected(
                        value === true
                          ? [...selected, row.record_index]
                          : selected.filter((i) => i !== row.record_index),
                      )
                    }
                  />
                  <span>
                    <FormattedMessage
                      id="defenseFactory.filePreview.row"
                      defaultMessage="Row {number}"
                      values={{ number: row.record_index + 1 }}
                    />{" "}
                    ·{" "}
                    {row.title ?? row.source_finding_id ?? (
                      <FormattedMessage
                        id="defenseFactory.filePreview.unselectable"
                        defaultMessage="Unavailable for assignment"
                      />
                    )}
                    {row.group_hint && (
                      <small className="block">{row.group_hint}</small>
                    )}
                    {assignments
                      .filter((m) => m.record_index === row.record_index)
                      .map((m) => (
                        <small className="block" key={m.record_index}>
                          {m.target.repo_id} · {m.target.commit_sha}
                        </small>
                      ))}
                  </span>
                </label>
              ))}
              {data.next_group_id && !assignments.length && (
                <WorkbenchButton
                  onClick={() => {
                    reset();
                    setRevision(data.adapter_revision);
                    setGroup(data.next_group_id!);
                  }}
                >
                  <FormattedMessage
                    id="defenseFactory.filePreview.next"
                    defaultMessage="Next group"
                  />
                </WorkbenchButton>
              )}
              {group !== "records_0" && !assignments.length && (
                <WorkbenchButton
                  onClick={() => {
                    reset();
                    setRevision(data.adapter_revision);
                    setGroup("records_0");
                  }}
                >
                  <FormattedMessage
                    id="defenseFactory.filePreview.first"
                    defaultMessage="First group"
                  />
                </WorkbenchButton>
              )}
              {!!selected.length && (
                <ImportRepositoryPicker
                  key={JSON.stringify([group, selected])}
                  scopeKey={scopeKey}
                >
                  {(repo) => (
                    <AssessmentRevisionPicker
                      key={repo.id}
                      repository={{
                        repo_id: repo.id,
                        connector_id: repo.connector,
                        defaultBranch: repo.defaultBranch,
                        reportedRevision: null,
                        scopeKey: JSON.stringify([
                          scopeKey,
                          repo.id,
                          repo.connector,
                          group,
                          selected,
                        ]),
                      }}
                      label={
                        <FormattedMessage
                          id="defenseFactory.filePreview.assign"
                          defaultMessage="Use this revision for selected rows"
                        />
                      }
                      onResolve={(sha) => {
                        const rows = data.members.flatMap((row) =>
                          selected.includes(row.record_index) &&
                          row.source_finding_id
                            ? [
                                {
                                  record_index: row.record_index,
                                  source_finding_id: row.source_finding_id,
                                  target: {
                                    repo_id: repo.id,
                                    repo_connector_id: repo.connector,
                                    commit_sha: sha,
                                  },
                                },
                              ]
                            : [],
                        );
                        setRevision(data.adapter_revision);
                        setAssignments([
                          ...assignments.filter(
                            (m) => !selected.includes(m.record_index),
                          ),
                          ...rows,
                        ]);
                        setSelected([]);
                      }}
                    />
                  )}
                </ImportRepositoryPicker>
              )}
              {!!assignments.length && (
                <WorkbenchButton onClick={reset}>
                  <FormattedMessage
                    id="defenseFactory.filePreview.clear"
                    defaultMessage="Clear assigned targets"
                  />
                </WorkbenchButton>
              )}
            </>
          )}
        </>
      )}
      <div className={reading ? "hidden" : "contents"}>
        <ReportIntakeConfirmation
          scopeKey={JSON.stringify([scopeKey, group, assignments])}
          workspace={workspace}
          disabled={!ready || (open && (!valid || !!selected.length))}
          privateDisabled={open && !assignments.length}
          onPrivate={() => submit(targetSelection)}
          privateLabel={
            <FormattedMessage
              id="defenseFactory.scanner.confirmAssessment"
              defaultMessage="Import and assess privately"
              description="Start processing a saved report with a verified or manually entered source."
            />
          }
        />
      </div>
    </div>
  );
}
