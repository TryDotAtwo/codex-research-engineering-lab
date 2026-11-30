export function scanBackgroundLocation(
  pathname: string,
  state: unknown,
  collectionForPath?: (path: string) => string | undefined,
) {
  const importRoute =
    pathname === "/imports/new" ||
    /^\/imports\/activity(?:\/[^/]+)?\/?$/.test(pathname);
  if (
    (pathname !== "/scans/new" && !importRoute) ||
    !state ||
    typeof state !== "object" ||
    !("backgroundLocation" in state)
  ) {
    return undefined;
  }
  const background = state.backgroundLocation;
  if (
    !background ||
    typeof background !== "object" ||
    !("pathname" in background) ||
    typeof background.pathname !== "string"
  ) {
    return undefined;
  }
  const backgroundPathname = background.pathname.replace(/\/+$/, "");
  if (
    importRoute &&
    backgroundPathname !== "/app-settings/integrations" &&
    backgroundPathname !== "/scans" &&
    backgroundPathname !== "/findings"
  ) {
    return undefined;
  }
  if (!(
    /^\/(?:repositories|app-settings)(?:\/|$)/.test(backgroundPathname) ||
    (pathname === "/scans/new" && backgroundPathname === "/welcome") ||
    backgroundPathname === "/overview" ||
    backgroundPathname === "/findings" ||
    backgroundPathname === "/scans" ||
    Boolean(collectionForPath?.(backgroundPathname)) ||
    /^\/findings\/raw\/[^/]+$/.test(backgroundPathname) ||
    /^\/(?:findings|canonical-findings|finding-sources|fixes|scans)\/(?!new$)[^/]+$/.test(
      backgroundPathname,
    ) ||
    [
      "/imports",
      "/import",
      "/fixes",
      "/usage",
      "/prioritization",
      "/billing-opt-in",
      "/archives",
    ].includes(backgroundPathname) ||
    /^\/runs\/[^/]+$/.test(backgroundPathname)
  )) {
    return undefined;
  }
  return {
    pathname: background.pathname,
    search:
      "search" in background && typeof background.search === "string"
        ? background.search
        : "",
    hash:
      "hash" in background && typeof background.hash === "string"
        ? background.hash
        : "",
    key:
      "key" in background && typeof background.key === "string"
        ? background.key
        : "default",
    state: "state" in background ? background.state : null,
  };
}
