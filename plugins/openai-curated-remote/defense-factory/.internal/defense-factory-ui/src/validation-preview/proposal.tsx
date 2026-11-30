import { Pencil } from "@oai/ds/icons/pencil";
import { FormattedMessage, FormattedRelativeTime } from "react-intl";
import {
  getRelativeTimeParts,
  parseDateString,
} from "../workbench/findings-utils";
import { useState } from "react";
import { DefenseFactoryRequestError } from "../client";
import { WorkbenchButton as Button } from "../workbench/controls";
import { FindingSupportingSection } from "../workbench/finding-detail-layout";
import { Textarea } from "@oai/ds/ui/textarea";
import {
  useFindingTriageNotes,
  useUpdateTriageNote,
} from "./use-repository-context";
import { RequestState } from "../ui";
import { useMutation } from "@tanstack/react-query";
import { triageLabel, type TriageNote } from "./state";

type FindingTriageContextProps = {
  id: string;
  repoId: string;
  disabled: boolean;
  falsePositive: boolean;
  findingVersion: number | null | undefined;
  onAddReason: (text: string, version: number) => Promise<unknown>;
  onSaveError?: (error: unknown) => Promise<void>;
};

export function FindingTriageContext(props: FindingTriageContextProps) {
  const query = useFindingTriageNotes(props.repoId, props.id);
  return <FindingTriageNotes {...props} query={query} />;
}

export function FindingTriageNotes({
  query,
  repoId,
  disabled,
  falsePositive,
  findingVersion,
  onAddReason,
  onSaveError,
  card = false,
}: Omit<FindingTriageContextProps, "id"> & {
  query: ReturnType<typeof useFindingTriageNotes>;
  card?: boolean;
}) {
  const [addingVersion, setAddingVersion] = useState<number | null>(null);
  const adding = addingVersion !== null;
  const [editing, setEditing] = useState<TriageNote | null>(null);
  const editedNoteMissing =
    editing !== null && !query.notes.some((note) => note.id === editing.id);
  const notes =
    editing && editedNoteMissing ? [...query.notes, editing] : query.notes;
  if (!query.data)
    return (
      <RequestState error={query.error} retry={() => query.refetch()}>
        Triage notes couldn’t be loaded.
      </RequestState>
    );
  const missingNote =
    falsePositive &&
    !query.hasNextPage &&
    !notes.some((note) => note.kind === "false_positive");
  if (
    !adding &&
    !notes.length &&
    !falsePositive &&
    !query.hasNextPage &&
    !query.error
  )
    return null;
  const content = (
    <section
      className={card ? "df-finding-note-cards" : "proposal-finding-feedback"}
      aria-label="Triage notes"
    >
      {!card && (
        <div className="proposal-field-heading">
          <h3>Triage notes</h3>
        </div>
      )}
      {query.error && (
        <RequestState error={query.error} retry={() => query.refetch()}>
          Triage notes couldn’t be refreshed.
        </RequestState>
      )}
      {notes.map((note) => (
        <div
          key={note.id}
          className={card ? "df-finding-note-card" : "triage-finding-note"}
        >
          <div className="proposal-field-heading">
            {card ? (
              <h3>
                {notes.length > 1 ? `Note · ${triageLabel(note)}` : "Note"}
              </h3>
            ) : (
              <span className="triage-kind">{triageLabel(note)}</span>
            )}
            {editing?.id !== note.id && (
              <Button
                color="ghostSecondary"
                size={card ? "iconCircleSm" : "compact"}
                disabled={disabled || editing !== null || adding}
                aria-label={`Edit ${triageLabel(note)}`}
                onClick={() => setEditing(note)}
              >
                {card ? <Pencil aria-hidden /> : "Edit"}
              </Button>
            )}
          </div>
          {editing && editing.id === note.id ? (
            <>
              {editedNoteMissing && !query.hasNextPage && (
                <p role="status">
                  This note is no longer available. Your changes are still here.
                </p>
              )}
              <TriageNoteEditor
                repoId={repoId}
                disabled={disabled}
                note={editing}
                onSaveError={onSaveError}
                onClose={() => setEditing(null)}
                onReload={async () => {
                  const refreshed = await query.refetch();
                  if (!refreshed.error) setEditing(null);
                }}
              />
            </>
          ) : (
            <>
              <p className="proposal-preserve">{note.text}</p>
              {card ? (
                <NoteAttribution note={note} />
              ) : (
                <span className="proposal-meta">
                  {note.updatedBy} · {note.enabled ? "Enabled" : "Disabled"}
                </span>
              )}
            </>
          )}
        </div>
      ))}
      {query.hasNextPage && (
        <Button
          color="ghostSecondary"
          size="compact"
          disabled={query.isFetchingNextPage}
          onClick={() => query.fetchNextPage()}
        >
          Load more triage notes
        </Button>
      )}
      {addingVersion !== null ? (
        <NewReasonEditor
          disabled={disabled}
          onSave={(text) => onAddReason(text, addingVersion)}
          onClose={() => setAddingVersion(null)}
        />
      ) : missingNote ? (
        <Button
          color="ghostSecondary"
          size="compact"
          disabled={disabled || editing !== null || findingVersion == null}
          onClick={() => {
            if (findingVersion != null) setAddingVersion(findingVersion);
          }}
        >
          Add triage note
        </Button>
      ) : null}
    </section>
  );
  return card ? (
    <FindingSupportingSection
      collapsible
      title={
        <FormattedMessage
          id="defenseFactory.canonical.triageNotes"
          defaultMessage="Triage notes"
          description="Expandable section on a security finding where reviewers read and edit saved triage notes."
        />
      }
    >
      {content}
    </FindingSupportingSection>
  ) : (
    content
  );
}

function NoteAttribution({ note }: { note: TriageNote }) {
  const time = getRelativeTimeParts(parseDateString(note.updatedAt));
  return (
    <p className="df-finding-note-author">
      <span className="df-finding-note-avatar" aria-hidden>
        {note.updatedBy.slice(0, 1).toUpperCase()}
      </span>
      <span>{note.updatedBy}</span>
      {time && (
        <>
          <span aria-hidden>·</span>
          <time dateTime={note.updatedAt}>
            <FormattedRelativeTime {...time} />
          </time>
        </>
      )}
      {!note.enabled && <span>· Disabled</span>}
    </p>
  );
}

function TriageNoteEditor({
  repoId,
  disabled,
  note,
  onClose,
  onReload,
  onSaveError,
}: {
  repoId: string;
  disabled: boolean;
  note: TriageNote;
  onClose: () => void;
  onReload: () => Promise<void>;
  onSaveError?: (error: unknown) => Promise<void>;
}) {
  const [text, setText] = useState(note.text);
  const mutation = useUpdateTriageNote(repoId, onSaveError);
  const reload = useMutation({ mutationFn: onReload });
  const busy = disabled || mutation.isPending || reload.isPending;
  const canSave = !busy && text.trim().length > 0 && text.trim() !== note.text;
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (canSave) {
          mutation.mutate({ note, text: text.trim() }, { onSuccess: onClose });
        }
      }}
    >
      <Textarea
        aria-label={`${triageLabel(note)} reason`}
        autoFocus
        rows={4}
        required
        maxLength={16000}
        value={text}
        disabled={busy}
        onChange={(event) => setText(event.target.value)}
        placeholder={
          note.kind === "false_positive"
            ? "Why is this a false positive? Add details or source references."
            : "Why does this severity fit the impact?"
        }
      />
      {mutation.error && (
        <>
          <RequestState error={mutation.error}>
            Couldn’t save this note. Your changes are still here.
          </RequestState>
          <Button
            type="button"
            size="compact"
            color="outlineSurface"
            disabled={reload.isPending}
            onClick={() => reload.mutate()}
          >
            Discard changes and reload saved note
          </Button>
        </>
      )}
      <div className="proposal-actions">
        <Button type="submit" size="compact" disabled={!canSave}>
          Save changes
        </Button>
        <Button
          type="button"
          size="compact"
          color="outlineSurface"
          onClick={onClose}
          disabled={busy}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}

function NewReasonEditor({
  disabled,
  onSave,
  onClose,
}: {
  disabled: boolean;
  onSave: (text: string) => Promise<unknown>;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const mutation = useMutation({ mutationFn: onSave, onSuccess: onClose });
  const conflict =
    mutation.error instanceof DefenseFactoryRequestError &&
    (mutation.error.category === "failed_precondition" ||
      mutation.error.status === 409 ||
      mutation.error.status === 412);
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (text.trim() && !disabled && !conflict && !mutation.isPending)
          mutation.mutate(text.trim());
      }}
    >
      <Textarea
        aria-label="False positive reason"
        required
        maxLength={16000}
        rows={4}
        value={text}
        disabled={disabled || mutation.isPending}
        onChange={(event) => setText(event.target.value)}
      />
      {mutation.error && (
        <RequestState error={mutation.error}>
          {conflict
            ? "This finding changed in another session. Cancel and review the latest reason before editing again. Your draft is still here."
            : "Couldn’t save this reason. Please try again."}
        </RequestState>
      )}
      <div className="proposal-actions">
        <Button
          type="submit"
          size="compact"
          disabled={disabled || conflict || !text.trim() || mutation.isPending}
        >
          Save reason
        </Button>
        <Button
          type="button"
          size="compact"
          color="outlineSurface"
          disabled={mutation.isPending}
          onClick={onClose}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}
