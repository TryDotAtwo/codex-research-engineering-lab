import {
  skipToken,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useCloud } from "../app-context";
import { canonicalAccessLost } from "../canonical-access";
import { securityClient } from "../client";
import { useProposedUI } from "./preview-context";
import type { components } from "@oai/aardvark-client/components";
import type { TriageNote } from "./state";

export function useContextQueryKey(repoId: string) {
  const cloud = useCloud();
  return [
    "repository-context",
    cloud.accountId,
    cloud.identity?.userId,
    repoId,
  ] as const;
}

export function useRepositoryContext(repoId: string) {
  const key = useContextQueryKey(repoId);
  const enabled = useProposedUI();
  const query = useQuery({
    queryKey: [...key, "guidance"],
    enabled: enabled && Boolean(repoId),
    queryFn: () =>
      securityClient.request({
        operation: "repository_context_get",
        parameters: { path: { repo_id: repoId } },
      }),
  });
  return { ...query, context: query.data?.additional_context ?? "" };
}

export function useSaveRepositoryContext(repoId: string) {
  const cloud = useCloud();
  const cache = useQueryClient();
  const key = useContextQueryKey(repoId);
  return useMutation({
    mutationFn: (body: { additional_context: string; version: number }) =>
      securityClient.request({
        operation: "repository_context_update",
        parameters: { path: { repo_id: repoId } },
        requestBody: body,
      }),
    onSuccess: async (data) => {
      const queryKey = [...key, "guidance"];
      await cache.cancelQueries({ queryKey, exact: true });
      cache.setQueryData(queryKey, data);
      void cache.invalidateQueries({
        queryKey: [
          "repository-threat-models",
          cloud.accountId,
          cloud.identity?.userId,
          cloud.identity?.workspaceId,
          repoId,
        ],
      });
    },
  });
}

function toTriageNote(note: components["schemas"]["TriageNote"]): TriageNote {
  return {
    id: note.id,
    version: note.version ?? 1,
    findingId:
      note.finding_type === "scan"
        ? `commit:${note.finding_id}`
        : note.finding_id,
    findingType: note.finding_type,
    title: note.finding_title,
    kind: note.kind,
    text: note.text,
    from: note.previous_value,
    to: note.value,
    enabled: note.enabled ?? true,
    updatedAt: note.updated_at,
    updatedBy: note.updated_by,
  };
}

export function useFindingTriageNotes(repoId: string, findingId: string) {
  const key = useContextQueryKey(repoId);
  const enabled = useProposedUI();
  const query = useInfiniteQuery({
    queryKey: [...key, "notes", "finding", findingId],
    enabled: enabled && Boolean(repoId),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      securityClient.request({
        operation: "triage_context_list",
        parameters: {
          path: { repo_id: repoId },
          query: { finding_id: findingId, cursor: pageParam, limit: 100 },
        },
      }),
    getNextPageParam: (page) => page.next_cursor ?? undefined,
  });
  return {
    ...query,
    notes:
      query.data?.pages.flatMap((page) => page.items.map(toTriageNote)) ?? [],
  };
}

export function useCanonicalTriageNotes(
  repoId: string,
  findingId: string,
  enabled: boolean,
) {
  const key = useContextQueryKey(repoId);
  const cache = useQueryClient();
  const deniedKey = [...key, "canonical-note-denials"];
  const { data: denied } = useQuery<string[]>({
    queryKey: deniedKey,
    queryFn: skipToken,
    gcTime: Infinity,
  });
  const query = useInfiniteQuery({
    queryKey: [...key, "notes", "canonical", findingId],
    enabled,
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam, signal }) => {
      try {
        const result = await securityClient.request({
          operation: "canonical_findings_triage_context",
          parameters: {
            path: { finding_id: findingId },
            query: { cursor: pageParam, limit: 100 },
          },
        });
        if (!signal.aborted)
          cache.setQueryData<string[]>(deniedKey, (ids) =>
            ids?.includes(findingId)
              ? ids.filter((id) => id !== findingId)
              : ids,
          );
        return result;
      } catch (error) {
        if (!signal.aborted && canonicalAccessLost(error))
          cache.setQueryData<string[]>(deniedKey, (ids = []) =>
            ids.includes(findingId) ? ids : [...ids, findingId],
          );
        throw error;
      }
    },
    getNextPageParam: (page) => page.next_cursor ?? undefined,
  });
  return {
    ...query,
    accessDenied: denied?.includes(findingId) ?? false,
    notes:
      query.data?.pages.flatMap((page) => page.items.map(toTriageNote)) ?? [],
  };
}

export function useUpdateTriageNote(
  repoId: string,
  onError?: (error: Error) => Promise<void>,
) {
  const cache = useQueryClient();
  const key = useContextQueryKey(repoId);
  return useMutation({
    mutationFn: ({ note, text }: { note: TriageNote; text: string }) =>
      securityClient.request({
        operation: "triage_context_update",
        parameters: { path: { repo_id: repoId, note_id: note.id } },
        requestBody: { version: note.version, text },
      }),
    onSuccess: () => cache.invalidateQueries({ queryKey: [...key, "notes"] }),
    onError,
  });
}
