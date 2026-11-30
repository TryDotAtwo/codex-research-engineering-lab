import { FormattedMessage } from "react-intl";
import type { DefenseFactoryBootstrap } from "./contract";

export function PreviewBanner({
  preview,
}: Pick<DefenseFactoryBootstrap, "preview">) {
  if (!preview) return null;
  return (
    <aside className="border-b px-4 py-2 text-sm" role="status">
      <FormattedMessage
        id="defenseFactory.preview.sharedStaging"
        defaultMessage="PR preview · Shared staging data · Revision {revision}"
        description="Banner for a PR preview using the normal API and shared staging data; the full source commit identifies the running UI and API."
        values={{
          revision: <code className="break-all select-all">{preview.revision}</code>,
        }}
      />
    </aside>
  );
}
