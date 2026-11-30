import { createContext, useContext, useEffect } from "react";
import { DefenseFactoryRequestError } from "./client";

type ScannerBlock =
  | "approval_policy_unavailable"
  | "host_approval_required"
  | "grant_attestation_unavailable"
  | "private_admission_unavailable";

export function scannerAccessBlock(error: unknown): ScannerBlock | undefined {
  if (!(error instanceof DefenseFactoryRequestError) || error.status !== 412)
    return;
  switch (error.code) {
    case "grant_revision_unavailable":
      return "grant_attestation_unavailable";
    case "grant_attestation_unavailable":
    case "private_admission_unavailable":
    case "approval_policy_unavailable":
    case "host_approval_required":
      return error.code;
  }
}
export const ScannerAccessBlocked = createContext<
  (block: ScannerBlock) => void
>(() => {});
export const ScannerAccountExpired = createContext<(() => void) | null>(null);
export const ScannerCanSubmit = createContext<boolean | undefined>(undefined);

export function useScannerAccessBlock(...errors: unknown[]) {
  const report = useContext(ScannerAccessBlocked);
  const onExpired = useContext(ScannerAccountExpired);
  const expired = errors.some(
    (error) =>
      error instanceof DefenseFactoryRequestError &&
      (error.status === 409 || error.status === 412) &&
      error.code === "reauth_required",
  );
  useEffect(() => {
    if (expired) onExpired?.();
  }, [expired, onExpired]);
  const block = errors
    .map(scannerAccessBlock)
    .find((reason) => reason !== undefined);
  useEffect(() => {
    if (block) report(block);
  }, [block, report]);
  return !!block || (expired && !!onExpired);
}
