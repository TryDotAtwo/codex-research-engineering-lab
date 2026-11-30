export type TriageNote = {
  id: string;
  version: number;
  findingId: string;
  findingType: "scan" | "canonical";
  title: string;
  kind: "false_positive" | "severity_change";
  text: string;
  from?: string | null;
  to: string;
  enabled: boolean;
  updatedAt: string;
  updatedBy: string;
};

export function triageLabel(note: TriageNote) {
  const title = (value: string) => value[0].toUpperCase() + value.slice(1);
  return note.kind === "false_positive"
    ? "False positive"
    : !note.from || note.from === note.to
      ? `Severity · ${title(note.to!)}`
      : `Severity · ${title(note.from!)} → ${title(note.to!)}`;
}
