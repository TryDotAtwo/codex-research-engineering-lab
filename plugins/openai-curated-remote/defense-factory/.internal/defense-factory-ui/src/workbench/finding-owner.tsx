import type { components } from "@oai/aardvark-client/components";
import { User } from "@oai/ds/icons/user";
import { Avatar } from "@oai/ds/ui/avatar";
import type { ComponentProps } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { FindingMetadataRow } from "./finding-detail-layout";
import { FindingOwnerSearch } from "./finding-owner-search";
import { FindingTextEditor } from "./finding-text-editor";

export function FindingOwner({
  assignee,
  presentation = "text",
  searchAvailable = false,
  ...editor
}: {
  assignee:
    components["schemas"]["DenormalizedAssigneeInfo"] | null | undefined;
  searchAvailable?: boolean;
} & Pick<
  ComponentProps<typeof FindingTextEditor>,
  "disabled" | "onSave" | "onOpenChange" | "errorContent" | "presentation"
>) {
  const intl = useIntl();
  const canPickOwner = searchAvailable && !editor.disabled;
  const triggerPresentation = canPickOwner ? "menu" : presentation;
  return (
    <FindingMetadataRow
      label={
        <FormattedMessage
          id="defenseFactory.finding.metadata.owner"
          defaultMessage="Owner"
          description="Person assigned to this finding."
        />
      }
    >
      <FindingTextEditor
        {...editor}
        presentation={triggerPresentation}
        label={intl.formatMessage({
          id: "codex.security.findings.detail.edit.owner",
          defaultMessage: "Owner email",
          description:
            "Edit the owner of this finding by email; an empty value removes the owner.",
        })}
        value={assignee?.email ?? ""}
        type="email"
        placeholder={
          searchAvailable
            ? intl.formatMessage({
                id: "codex.security.findings.owner.searchPlaceholder",
                defaultMessage: "Search by email or name",
                description:
                  "Placeholder for searching workspace finding owners.",
              })
            : undefined
        }
        renderOptions={
          searchAvailable
            ? (input) => (
                <FindingOwnerSearch {...input} hasOwner={Boolean(assignee)} />
              )
            : undefined
        }
      >
        <span className="flex items-center gap-2">
          {triggerPresentation !== "menu" && (
            <Avatar size={24} color="secondary" variant="solid" Icon={User} />
          )}
          <span
            className="min-w-0 truncate"
            title={assignee?.email ?? undefined}
          >
            {assignee?.name || assignee?.email || (
              <FormattedMessage
                id="defenseFactory.finding.metadata.unassigned"
                defaultMessage="Unassigned"
                description="No person is currently assigned to this finding."
              />
            )}
          </span>
        </span>
      </FindingTextEditor>
    </FindingMetadataRow>
  );
}
