import { useMutation } from "@tanstack/react-query";
import { FormattedMessage, useIntl } from "react-intl";

import { chooseMonitoringEditors } from "./client";
import { RequestState } from "./ui";
import { WorkbenchButton as Button } from "./workbench/controls";

export function MonitoringEditors({
  value,
  onChange,
  onBusyChange,
  disabled,
}: {
  value: string[];
  onChange: (value: string[]) => void;
  onBusyChange: (busy: boolean) => void;
  disabled: boolean;
}) {
  const intl = useIntl();
  const { mutate, isPending, error } = useMutation({
    mutationFn: async () => {
      onBusyChange(true);
      try {
        return await chooseMonitoringEditors(value);
      } finally {
        onBusyChange(false);
      }
    },
    onSuccess: (emails) => {
      if (emails != null) onChange(emails);
    },
  });
  return (
    <div className="df-monitoring-field df-monitoring-compact-row">
      <span>
        <FormattedMessage
          id="defenseFactory.monitoring.editors.label"
          defaultMessage="Editors"
          description="Workspace members who may edit this monitoring configuration."
        />
      </span>
      <div className="df-monitoring-field-label items-end">
        <Button
          color="ghost"
          className="enabled:text-default"
          disabled={disabled}
          loading={isPending}
          onClick={() => mutate()}
          aria-label={intl.formatMessage({
            id: "defenseFactory.monitoring.editors.choose",
            defaultMessage: "Choose editors",
            description:
              "Open the host-owned workspace people picker to change editors for repository monitoring.",
          })}
        >
          <span className="truncate">
            {value.length === 1 ? (
              value[0]
            ) : (
              <FormattedMessage
                id="defenseFactory.monitoring.editors.summary"
                defaultMessage="{count, plural, =0 {No editors} one {# editor} other {# editors}}"
                description="Compact summary of people with editing access to repository monitoring; clicking opens the people picker."
                values={{ count: value.length }}
              />
            )}
          </span>
        </Button>
        {error && (
          <RequestState error={error} retry={() => mutate()}>
            <FormattedMessage
              id="defenseFactory.monitoring.editors.error"
              defaultMessage="The editor picker couldn’t be opened."
              description="Inline error by the Editors field in repository monitoring settings when the host cannot open the people picker; the retry icon retries the same action."
            />
          </RequestState>
        )}
      </div>
    </div>
  );
}
