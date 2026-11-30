import { createContext, useContext, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useIntl } from "react-intl";

import { WorkbenchState } from "./workbench/layout";

// undefined keeps existing inline presentation outside the scan drawer; null
// waits for its alert region to mount. Portals preserve each error's owner and
// recovery action while keeping the message outside the scrolling form.
const ScanSetupAlertTarget = createContext<HTMLElement | null | undefined>(
  undefined,
);

export function ScanSetupAlerts({
  children,
  enabled = true,
  nested = false,
}: {
  children: (alerts: ReactNode) => ReactNode;
  enabled?: boolean;
  nested?: boolean;
}) {
  const parent = useContext(ScanSetupAlertTarget);
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const intl = useIntl();
  const active = enabled && (!nested || parent !== undefined);
  return (
    <ScanSetupAlertTarget.Provider value={active ? target : undefined}>
      {children(
        active ? (
          <section
            ref={setTarget}
            className="df-scan-alerts"
            aria-label={intl.formatMessage({
              id: "defenseFactory.scan.setupErrors",
              defaultMessage: "Scan setup errors",
              description:
                "Persistent error region above the scan setup dialog actions.",
            })}
          />
        ) : null,
      )}
    </ScanSetupAlertTarget.Provider>
  );
}

export function ScanSetupAlertPortal({ children }: { children: ReactNode }) {
  const target = useContext(ScanSetupAlertTarget);
  if (target === undefined) return children;
  return target ? createPortal(children, target) : null;
}

export function ScanSetupAlert({
  children,
  action,
  fallback,
}: {
  children: ReactNode;
  action?: ReactNode;
  fallback?: ReactNode;
}) {
  const target = useContext(ScanSetupAlertTarget);
  if (target === undefined && fallback) return fallback;
  return (
    <ScanSetupAlertPortal>
      <WorkbenchState variant="inline" tone="danger" action={action}>
        {children}
      </WorkbenchState>
    </ScanSetupAlertPortal>
  );
}
