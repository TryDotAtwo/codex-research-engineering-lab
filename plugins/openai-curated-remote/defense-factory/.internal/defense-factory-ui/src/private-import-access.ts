import type { DefenseFactoryBootstrap } from "./contract";

export function canOpenReportImports(cloud: DefenseFactoryBootstrap): boolean {
  return (
    cloud.privateImportedFindingsEnabled === true &&
    !!cloud.identity?.userId &&
    !!cloud.identity.workspaceId &&
    cloud.identity.accountId === cloud.accountId
  );
}
