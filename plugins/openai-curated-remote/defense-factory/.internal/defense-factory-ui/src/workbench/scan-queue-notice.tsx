import { CalendarToday } from "@oai/ds/icons/calendar-today";
import { FormattedMessage } from "react-intl";

export function ScanQueueNotice() {
  return (
    <div className="df-scan-queue-notice" role="status">
      <CalendarToday aria-hidden className="h-6 w-6 shrink-0" />
      <div>
        <p className="df-scan-queue-title">
          <FormattedMessage
            id="codexSecurity.workbench.scans.detail.queue.title"
            defaultMessage="Scan is queued"
            description="Queue notice title. No start-time estimate is available."
          />
        </p>
        <p>
          <FormattedMessage
            id="codexSecurity.workbench.scans.detail.queue.description"
            defaultMessage="Your scan will start automatically. Findings will appear here when the scan finishes."
            description="Waiting message for a queued scan, without promising a start time or early findings."
          />
        </p>
      </div>
    </div>
  );
}
