import { DefenseFactoryRequestError } from "./client";

export function canonicalAccessLost(error: unknown) {
  return (
    error instanceof DefenseFactoryRequestError &&
    ([401, 403, 404].includes(error.status ?? 0) ||
      ["not_found", "permission_denied", "unauthenticated"].includes(
        error.category ?? "",
      ))
  );
}
