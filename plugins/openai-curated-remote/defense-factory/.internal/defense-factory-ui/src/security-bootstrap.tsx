import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { FormattedMessage, IntlProvider } from "react-intl";

import { CloudContext } from "./app-context";
import { connectClient } from "./client";
import type { DefenseFactoryBootstrap } from "./contract";
import { RequestState } from "./request-state";

export function SecurityBootstrap({
  className,
  children,
}: {
  className: string;
  children: (cloud: DefenseFactoryBootstrap, retry: () => void) => ReactNode;
}) {
  const {
    data: cloud,
    error,
    isPending,
    refetch,
  } = useQuery({
    queryKey: ["bootstrap"],
    queryFn: connectClient,
    staleTime: 15_000,
  });
  if (isPending || error)
    return (
      <div className={className}>
        <RequestState error={error} retry={() => refetch()}>
          <FormattedMessage
            id="defenseFactory.request.error.bootstrap"
            defaultMessage="Daybreak couldn’t be loaded."
            description="Initial loading failure before the Security workspace opens. The retry action repeats the bootstrap request."
          />
        </RequestState>
      </div>
    );
  return (
    <IntlProvider locale={cloud.locale} defaultLocale="en">
      <CloudContext.Provider value={cloud}>
        {children(cloud, () => void refetch())}
      </CloudContext.Provider>
    </IntlProvider>
  );
}
