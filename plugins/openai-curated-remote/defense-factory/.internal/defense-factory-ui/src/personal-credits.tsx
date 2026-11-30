import { ArrowUpRight } from "@oai/ds/icons/arrow-up-right";
import { FormattedMessage } from "react-intl";

import { useCloud } from "./app-context";
import { WorkbenchLink } from "./workbench/controls";

export function PersonalCredits({ primary = false }: { primary?: boolean }) {
  const cloud = useCloud();
  const purchaseUrl = new URL(
    "/pricing/credits?source=codex_security",
    cloud.webOrigin,
  ).href;
  const size = primary ? "toolbar" : "compact";
  const className = primary
    ? "rounded-full! px-4!"
    : "rounded-full!";

  return (
    <WorkbenchLink
      href={purchaseUrl}
      color={primary ? "primary" : "outlineSurface"}
      size={size}
      className={className}
    >
      <FormattedMessage
        id="defenseFactory.billing.freeCredits.button.addPersonalCredits"
        defaultMessage="Add credits"
        description="Open the personal credit purchase page when both Security free credits and paid credits are exhausted."
      />
      {!primary && <ArrowUpRight aria-hidden="true" />}
    </WorkbenchLink>
  );
}
