import clsx from "clsx";
import { WorkbenchDaybreakIcon, WorkbenchIcon } from "./workbench/icons";

import type { FindingProvider } from "./workbench/finding-source-types";

const imageUrls = {
  snyk: new URL("./workbench/assets/snyk-symbol.svg", import.meta.url).href,
  wiz: new URL("./workbench/assets/wiz-composer-icon.svg", import.meta.url)
    .href,
};

export function ScannerProviderMark({
  provider,
  compact = false,
  className,
}: {
  provider: FindingProvider | "github" | "codex_cloud";
  compact?: boolean;
  className?: string;
}) {
  const size = compact ? "size-4" : "size-6";
  return (
    <span
      aria-hidden="true"
      className={clsx(
        "inline-flex shrink-0 items-center justify-center border border-token-border-light",
        compact ? "size-5 rounded" : "size-9 rounded-lg",
        className,
      )}
    >
      {provider === "codex_cloud" ? (
        <WorkbenchDaybreakIcon size={compact ? 16 : 24} />
      ) : provider === "github" ? (
        <WorkbenchIcon name={compact ? "githubSmall" : "github"} />
      ) : provider === "endor" ? (
        // Endor Labs' digital symbol uses the same paths in its black and white variants.
        <svg className={size} viewBox="55 79 77 90" fill="currentColor">
          <path d="M88.28,132.23h26.38v-19.79h-26.38v-9.84h40.45v-20.03h-64.08v49.68h23.63Z" />
          <path d="M128.74,143.18h-40.39v20.03h40.39v-20.03Z" />
          <path
            fill="#26d07c"
            d="M82.2,153.2c0-6.55-5.3-11.86-11.86-11.86s-11.85,5.3-11.85,11.86,5.3,11.86,11.85,11.86h.01c6.55,0,11.86-5.32,11.86-11.86h-.01Z"
          />
        </svg>
      ) : (
        <img alt="" className={size} src={imageUrls[provider]} />
      )}
    </span>
  );
}
