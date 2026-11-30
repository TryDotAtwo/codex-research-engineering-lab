import { Popover } from "@oai/ds/ui/popover";
import { Tooltip } from "@oai/ds/ui/tooltip";
import { useEffect, useState, type ReactNode } from "react";

export function ActionError({
  error,
  message,
  children,
  tooltip,
}: {
  error: unknown;
  message: ReactNode;
  children: ReactNode;
  tooltip?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(Boolean(error)), [error]);
  return (
    <Popover open={Boolean(error) && open} onOpenChange={setOpen}>
      <Popover.Trigger>
        <Tooltip content={open && error ? null : tooltip}>{children}</Tooltip>
      </Popover.Trigger>
      <Popover.Content
        align="end"
        alignOffset={0}
        minWidth={240}
        maxWidth={300}
        autoFocus={false}
      >
        <div role="alert" className="px-2 py-1 text-sm text-secondary">
          {message}
        </div>
      </Popover.Content>
    </Popover>
  );
}
