import { FormattedMessage } from "react-intl";

import { WorkbenchLoading, WorkbenchSkeleton } from "./layout";
import { ScanProgressCardSkeleton } from "./scan-progress-loading";

export function ScanDetailLoading() {
  return (
    <WorkbenchLoading
      label={
        <FormattedMessage
          id="codexSecurity.workbench.scans.detail.loading"
          defaultMessage="Loading scan…"
          description="Loading status while the selected Security scan is retrieved."
        />
      }
    >
      <ScanProgressCardSkeleton />
    </WorkbenchLoading>
  );
}

export function ScanOutputPreviewSkeleton() {
  return (
    <div className="min-h-64 space-y-4">
      <WorkbenchSkeleton className="mb-6 h-6 w-2/5" />
      <WorkbenchSkeleton className="h-4 w-full" />
      <WorkbenchSkeleton className="h-4 w-5/6" />
      <WorkbenchSkeleton className="h-4 w-full" />
      <WorkbenchSkeleton className="h-4 w-3/4" />
      <WorkbenchSkeleton className="h-24 w-full" />
    </div>
  );
}

export function ScanOutputsLoading() {
  return (
    <WorkbenchLoading
      label={
        <FormattedMessage
          id="codexSecurity.workbench.scans.detail.artifacts.loading"
          defaultMessage="Loading scan outputs…"
          description="Loading status while a scan's output list is retrieved."
        />
      }
    >
      <div className="df-scan-outputs">
        <div className="df-scan-artifacts space-y-4">
          {["w-4/5", "w-3/5", "w-2/3"].map((width) => (
            <WorkbenchSkeleton key={width} className={`m-2 h-5 ${width}`} />
          ))}
        </div>
        <div className="df-scan-output-preview">
          <div className="df-scan-output-header">
            <WorkbenchSkeleton className="h-4 w-40" />
          </div>
          <div className="df-scan-output-body">
            <ScanOutputPreviewSkeleton />
          </div>
        </div>
      </div>
    </WorkbenchLoading>
  );
}
