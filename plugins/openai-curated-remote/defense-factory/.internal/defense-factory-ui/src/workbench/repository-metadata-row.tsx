import type { ReactNode } from "react";

import { workbenchStyles } from "./styles";

export function RepositoryMetadataRow({
  label,
  value,
}: {
  label: string;
  value: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <dt className="text-token-text-secondary text-[12px] leading-[18px] uppercase">
        {label}
      </dt>
      <dd className={`${workbenchStyles.metadataValue} min-w-0 break-words`}>
        {value}
      </dd>
    </div>
  );
}
