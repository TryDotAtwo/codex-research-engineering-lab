import { FormattedMessage } from "react-intl";

import { WorkbenchState } from "./layout";

export function ScanResultsPending() {
  return (
    <WorkbenchState>
      <FormattedMessage
        id="codexSecurity.workbench.scans.detail.running"
        defaultMessage="Results will appear here when this scan finishes."
        description="Status message for a queued or running repository security scan."
      />
    </WorkbenchState>
  );
}
