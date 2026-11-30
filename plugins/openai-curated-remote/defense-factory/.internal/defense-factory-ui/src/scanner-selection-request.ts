import {
  scannerImportIntent,
  type ScannerImportIntent,
} from "./native-scanner-imports";

export const maxScannerSelection = 10_000;
// ScannerMemberSelection.finding_checkouts in Aardvark's scanner_intent.py.
export const maxNativeWizFindingCheckouts = 100;
export type ScannerSelectionRequest = Extract<
  ScannerImportIntent,
  { operation: "submit" }
> & { context_version: string };

export function parseStoredScannerRequest(
  value: unknown,
): ScannerSelectionRequest | undefined {
  if (!value || typeof value !== "object" || !("context_version" in value))
    return undefined;
  const { context_version, ...intent } = value;
  if (typeof context_version !== "string" || !context_version) return undefined;
  const parsed = scannerImportIntent.safeParse(intent);
  if (!parsed.success || parsed.data.operation !== "submit") return undefined;
  return { ...parsed.data, context_version };
}
