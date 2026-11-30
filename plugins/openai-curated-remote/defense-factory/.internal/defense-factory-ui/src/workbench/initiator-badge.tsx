import { WorkbenchIcon } from "./icons";

export function WorkbenchInitiatorBadge({ name }: { name: string }) {
  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-2" title={name}>
      <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-token-bg-secondary-surface text-token-text-secondary">
        <WorkbenchIcon name="user" />
      </span>
      <span className="wrap-anywhere">{name}</span>
    </span>
  );
}
