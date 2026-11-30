import { ChevronDown } from "@oai/ds/icons/chevron-down";
import { Copy } from "@oai/ds/icons/copy";
import { XCircle } from "@oai/ds/icons/x-circle";
import { useFindingDetailDesign } from "./app-context";
import { Button } from "@oai/ds/ui/button";
import { Menu } from "@oai/ds/ui/menu";
import type { RefObject } from "react";
import { FormattedMessage } from "react-intl";

export function CanonicalFindingActions({
  disabled,
  onDuplicate,
  onFalsePositive,
  triggerRef,
}: {
  disabled: boolean;
  onDuplicate: () => void;
  onFalsePositive?: () => void;
  triggerRef: RefObject<HTMLButtonElement | null>;
}) {
  const design = useFindingDetailDesign();
  return (
    <Menu>
      <Menu.Trigger>
        <Button
          ref={triggerRef}
          className="df-finding-toolbar-action"
          color={design ? "primary" : "secondary"}
          variant="outline"
          size="lg"
          pill
          disabled={disabled}
        >
          <FormattedMessage
            id="defenseFactory.canonical.markAs"
            defaultMessage="Mark as"
            description="Finding classification actions menu."
          />
          <ChevronDown />
        </Button>
      </Menu.Trigger>
      <Menu.Content
        align="end"
        minWidth={design ? 163 : 200}
        className={design ? "df-finding-design-menu" : undefined}
      >
        <Menu.Item onSelect={onDuplicate}>
          {design && <Copy />}
          <FormattedMessage
            id="defenseFactory.canonical.markAsDuplicate"
            defaultMessage="Duplicate"
            description="Open the duplicate target picker."
          />
        </Menu.Item>
        {onFalsePositive && (
          <Menu.Item onSelect={onFalsePositive}>
            {design && <XCircle />}
            <FormattedMessage
              id="defenseFactory.canonical.markAsFalsePositive"
              defaultMessage="False positive"
              description="Open the required false positive reason dialog."
            />
          </Menu.Item>
        )}
      </Menu.Content>
    </Menu>
  );
}
