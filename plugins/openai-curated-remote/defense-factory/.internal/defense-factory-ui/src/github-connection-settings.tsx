import { useIsFetching, useQueryClient } from "@tanstack/react-query";
import { FormattedMessage } from "react-intl";

import { useCloud } from "./app-context";
import { WorkbenchButton as Button, WorkbenchLink } from "./workbench/controls";

export function GithubConnectionSettings({
  compact = false,
}: {
  compact?: boolean;
}) {
  const cloud = useCloud();
  const cache = useQueryClient();
  const checking = useIsFetching({ queryKey: ["bootstrap"] }) > 0;
  return (
    <div className="flex flex-wrap justify-center gap-2">
      <WorkbenchLink
        color={compact ? "ghostSecondary" : "primary"}
        size={compact ? "compact" : "toolbar"}
        href={
          new URL(
            "/codex/cloud/settings/connectors#settings/Connectors",
            cloud.webOrigin,
          ).href
        }
      >
        <FormattedMessage
          id="defenseFactory.plugin.openConnectionSettings"
          defaultMessage="Open connection settings"
          description="Open the workspace's GitHub connection settings"
        />
      </WorkbenchLink>
      <Button
        color={compact ? "ghostSecondary" : "outlineSurface"}
        size={compact ? "compact" : "toolbar"}
        onClick={() =>
          void cache.invalidateQueries({ queryKey: ["bootstrap"] })
        }
        loading={checking}
      >
        <FormattedMessage
          id="defenseFactory.plugin.checkConnection"
          defaultMessage="Check connection"
          description="Check GitHub setup again after returning from settings"
        />
      </Button>
    </div>
  );
}
