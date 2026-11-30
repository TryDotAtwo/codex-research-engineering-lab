import type { DefenseFactoryImportContext } from "./native-imports";
import {
  providerFormats,
  type FileImportRequest,
} from "./pending-import-request";
type Provider = FileImportRequest["source"]["provider"];
type Format = FileImportRequest["input"]["format"];
export function availableScannerFormats(context?: DefenseFactoryImportContext) {
  return (
    Object.entries(providerFormats) as [Provider, readonly Format[]][]
  ).flatMap(([provider, formats]) =>
    formats
      .filter(
        (format) =>
          format !== "security.findings.v1" &&
          format !== "snyk.sarif.v2_1_0" &&
          context?.formats.includes(format),
      )
      .map((format) => ({ provider, format })),
  );
}
