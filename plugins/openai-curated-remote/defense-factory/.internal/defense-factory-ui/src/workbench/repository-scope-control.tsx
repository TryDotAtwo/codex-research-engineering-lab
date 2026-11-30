import { useCloud } from "../app-context";
import {
  WorkbenchButton as TriggerButton,
  WorkbenchSearchInput,
} from "./controls";
import { WorkbenchIcon } from "./icons";
import { Button } from "@oai/ds/ui/button";
import { Checkbox } from "@oai/ds/ui/checkbox";
import { Popover } from "@oai/ds/ui/popover";
import { useId, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { useLocation, useNavigate } from "react-router";
import { useCscRepositoryCatalog } from "../use-repository-catalog";
import { useRepositorySelection } from "../use-repository-selection";
import {
  repositorySelectionKey,
  writeRepositorySelection,
  type RepositorySelection,
} from "../repository-selection";
import { useDebouncedValue } from "../use-debounced-value";
import { RequestRetry } from "../ui";
import { clearPagination } from "./table-pagination";
import {
  repositoryScopeOptions,
  RepositoryScopeOptions,
} from "./repository-scope-options";

export function RepositoryScopeControl({
  variant = "toolbar",
  showSelectionSummary = true,
}: {
  variant?: "toolbar" | "breadcrumb";
  showSelectionSummary?: boolean;
}) {
  const intl = useIntl();
  const location = useLocation();
  const navigate = useNavigate();
  const cloud = useCloud();
  const inBreadcrumb = variant === "breadcrumb";
  const searchId = useId();
  const selectionDescriptionId = useId();
  const [open, setOpen] = useState(false);
  const [openCount, setOpenCount] = useState(0);
  const [search, setSearch] = useState("");
  const [selectionError, setSelectionError] = useState<unknown>();
  const debouncedSearch = useDebouncedValue(search.trim(), 300);
  const scope = useRepositorySelection();
  const membershipEnabled = cloud.securityReviewRolloutEnabled === true;
  const query = useCscRepositoryCatalog(
    debouncedSearch,
    open,
    open || scope.selected.length > 0,
  );
  // Keep selected entries visible even outside the loaded page or search results.
  const [pinnedRepositories, setPinnedRepositories] = useState<
    RepositorySelection[]
  >([]);
  const entries = new Map<string, RepositorySelection>();
  for (const repo of [
    ...(membershipEnabled ? [] : pinnedRepositories),
    ...query.repositories,
    ...scope.selected,
  ]) {
    entries.set(repositorySelectionKey(repo), repo);
  }
  const repositories = scope.selected.map(repositorySelectionKey);
  const pinnedSelections = new Set(
    pinnedRepositories.map(repositorySelectionKey),
  );
  const options = repositoryScopeOptions(
    [...entries.values()],
    cloud.githubConnections,
  ).sort((a, b) => a.label.localeCompare(b.label));
  const optionsReady = query.data != null || repositories.length > 0;
  const catalogError = !query.isPending && query.error != null;
  const term = search.trim().toLocaleLowerCase();
  const matchingOptions = options
    .filter((option) => option.label.toLocaleLowerCase().includes(term))
    .sort(
      (left, right) =>
        Number(pinnedSelections.has(right.value)) -
        Number(pinnedSelections.has(left.value)),
    );
  const selected = new Set(repositories);
  const selectedRepositoryNames = repositoryScopeOptions(
    scope.selected,
    cloud.githubConnections,
  ).map(
    (selected) =>
      options.find((option) => option.value === selected.value)?.label ??
      selected.label,
  );
  const selectionDescription = intl.formatList(selectedRepositoryNames);
  const showSelectionDescription = !inBreadcrumb && repositories.length > 1;
  const onlyRepository = repositories[0];
  const allLabel = intl.formatMessage({
    id: "codexSecurity.overview.repositories.filter.all",
    defaultMessage: "All repositories",
    description: "Repository filter option that clears repository narrowing.",
  });
  const triggerLabel = scope.error
    ? intl.formatMessage({
        id: "codexSecurity.repositories.filter.invalidSelection",
        defaultMessage: "Unavailable selection",
        description:
          "A malformed repository selection must not be presented as all repositories.",
      })
    : repositories.length === 0
      ? allLabel
      : repositories.length === 1 && onlyRepository
        ? (options.find((option) => option.value === onlyRepository)?.label ??
          onlyRepository)
        : intl.formatMessage(
            {
              id: "codexSecurity.overview.repositories.filter.count",
              defaultMessage: "{count, number} repositories",
              description:
                "Overview repository filter value when several repositories are selected.",
            },
            { count: repositories.length },
          );

  function changeSelection(next: RepositorySelection[]) {
    setSelectionError(undefined);
    try {
      const params = new URLSearchParams(
        writeRepositorySelection(location.search, next),
      );
      clearPagination(params);
      params.delete("scan_configuration_id");
      params.delete("usage_page");
      navigate({ ...location, search: params.toString() });
    } catch (error) {
      setSelectionError(error);
      return;
    }
  }
  function setRepository(repository: string, checked: boolean) {
    if (checked && repositories.length >= 100) return;
    const next = new Set(repositories);
    if (checked) next.add(repository);
    else next.delete(repository);
    changeSelection([...next].map((key) => entries.get(key)!));
  }

  function clearRepositories() {
    changeSelection([]);
  }

  const triggerAriaLabel = intl.formatMessage(
    {
      id: "codexSecurity.overview.repositories.filter.ariaLabel",
      defaultMessage: "Repositories: {selection}",
      description:
        "Accessible label for the overview repository scope control.",
    },
    { selection: triggerLabel },
  );

  return (
    <div
      className={
        inBreadcrumb
          ? "min-w-0 max-w-[min(18rem,50vw)]"
          : "min-w-0 w-full max-w-full sm:w-[180px]"
      }
    >
      <span className="sr-only">
        <FormattedMessage
          id="codexSecurity.overview.repositories.filter.label"
          defaultMessage="Repositories"
          description="Label for the Security overview repository scope filter."
        />
      </span>
      <Popover
        open={open}
        onOpenChange={(nextOpen) => {
          if (nextOpen) {
            setSearch("");
            setPinnedRepositories(scope.selected);
            setOpenCount((count) => count + 1);
          }
          setOpen(nextOpen);
        }}
      >
        <Popover.Trigger>
          {inBreadcrumb ? (
            <Button
              color="primary"
              variant="outline"
              size="lg"
              pill
              className="max-w-full bg-surface font-normal"
              aria-label={triggerAriaLabel}
              title={selectionDescription || undefined}
            >
              <span className="min-w-0 truncate">
                {repositories.length === 0 && !scope.error ? (
                  <FormattedMessage
                    id="codexSecurity.overview.repositories.filter.allShort"
                    defaultMessage="All repos"
                    description="Compact breadcrumb repository filter label when all repositories are selected."
                  />
                ) : (
                  triggerLabel
                )}
              </span>
              <WorkbenchIcon name="chevronDown" />
            </Button>
          ) : (
            <TriggerButton
              color="outlineSurface"
              size="toolbar"
              radius="small"
              className="w-full justify-between"
              aria-label={triggerAriaLabel}
              aria-describedby={
                showSelectionDescription ? selectionDescriptionId : undefined
              }
              title={selectionDescription || undefined}
            >
              <span className="min-w-0 flex-1 truncate text-start">
                {triggerLabel}
              </span>
              <WorkbenchIcon name="chevronDown" />
            </TriggerButton>
          )}
        </Popover.Trigger>
        <Popover.Content
          align={inBreadcrumb ? "start" : "end"}
          alignOffset={0}
          minWidth={260}
          width={optionsReady ? 360 : 260}
        >
          <div className="flex max-h-[min(30rem,75vh)] flex-col gap-3 p-3">
            {optionsReady ? (
              <>
                <WorkbenchSearchInput
                  id={searchId}
                  searchQuery={search}
                  onSearchQueryChange={setSearch}
                  placeholder={intl.formatMessage({
                    id: "codexSecurity.overview.repositories.filter.search",
                    defaultMessage: "Search repositories",
                    description:
                      "Placeholder in the overview repository filter search field.",
                  })}
                  label={intl.formatMessage({
                    id: "codexSecurity.overview.repositories.filter.search",
                    defaultMessage: "Search repositories",
                    description:
                      "Accessible label for the overview repository filter search field.",
                  })}
                />
                <div className="min-h-0">
                  <label className="hover:bg-token-interactive-bg-tertiary-hover flex min-h-10 w-full cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-left text-[14px] leading-5">
                    <Checkbox
                      checked={repositories.length === 0 && !scope.error}
                      onCheckedChange={clearRepositories}
                      aria-label={allLabel}
                    />
                    {allLabel}
                  </label>
                  {matchingOptions.length === 0 &&
                  (!membershipEnabled || (!query.error && !query.isPending)) ? (
                    <p
                      className="text-token-text-tertiary px-2 py-4 text-sm"
                      role="status"
                    >
                      <FormattedMessage
                        id="codexSecurity.overview.repositories.filter.empty"
                        defaultMessage="No matching repositories"
                        description="Empty state when repository filter search finds no options."
                      />
                    </p>
                  ) : (
                    <RepositoryScopeOptions
                      key={`${openCount}:${term}`}
                      options={matchingOptions}
                      selected={selected}
                      onToggle={setRepository}
                      selectionLimit={100}
                    />
                  )}
                </div>
                {repositories.length >= 100 && (
                  <p className="px-2 text-sm text-secondary" role="status">
                    <FormattedMessage
                      id="codexSecurity.repositories.filter.selectionLimit"
                      defaultMessage="You can select up to 100 repositories."
                      description="Maximum repository selection in the shared breadcrumb filter."
                    />
                  </p>
                )}
              </>
            ) : null}
            {query.discovery?.hasNextPage ? (
              <Button
                color="primary"
                variant="ghost"
                disabled={query.discovery.isFetchingNextPage}
                onClick={() => void query.discovery?.fetchNextPage()}
              >
                <FormattedMessage
                  id="codexSecurity.overview.repositories.filter.loadMore"
                  defaultMessage="Load more repositories"
                  description="Load another page of accessible repositories in the repository picker."
                />
              </Button>
            ) : null}
            {(selectionError ||
              scope.error ||
              scope.metadataError ||
              scope.selected.some((repo) => !repo.url || !repo.name)) && (
              <p className="px-2 text-sm text-secondary" role="status">
                {scope.isPending ? (
                  <FormattedMessage
                    id="codexSecurity.repositories.filter.loadingMetadata"
                    defaultMessage="Loading repository details…"
                    description="Status while resolving metadata for a selected repository."
                  />
                ) : (
                  <FormattedMessage
                    id="codexSecurity.repositories.filter.incompleteMetadata"
                    defaultMessage="Some repository details are unavailable. Your selection is preserved."
                    description="Selected repositories remain selected when their names or URLs cannot be loaded."
                  />
                )}
                <RequestRetry
                  retrying={scope.isFetching}
                  retry={() => scope.refetch()}
                />
              </p>
            )}
            {query.isPending || !query.data || query.error ? (
              <div
                className={
                  query.data
                    ? "flex flex-col items-center gap-1 border-t border-default px-2 pt-2 text-center text-[13px] leading-5 text-secondary"
                    : "flex flex-col items-center gap-1 py-1 text-center text-[13px] leading-5 text-secondary"
                }
                role="status"
                aria-busy={query.isFetching}
              >
                <p>
                  {catalogError && query.data ? (
                    <FormattedMessage
                      id="codexSecurity.overview.repositories.filter.error.refresh"
                      defaultMessage="Couldn’t refresh repositories"
                      description="Footer in the repository filter when refreshing fails. Previously loaded options remain available."
                    />
                  ) : catalogError ? (
                    <FormattedMessage
                      id="codexSecurity.overview.repositories.filter.error.initial"
                      defaultMessage="Couldn’t load repository filters"
                      description="Empty state inside the repository picker when its options fail to load. This is not a failure of the findings or overview data behind the picker."
                    />
                  ) : (
                    <FormattedMessage
                      id="codexSecurity.overview.repositories.filter.loading"
                      defaultMessage="Loading repositories…"
                      description="Status in the overview repository filter while its authorized options load."
                    />
                  )}
                </p>
                {catalogError ? (
                  <RequestRetry
                    retrying={query.isFetching}
                    retry={() => query.refetch()}
                  />
                ) : null}
              </div>
            ) : null}
          </div>
        </Popover.Content>
      </Popover>
      {showSelectionDescription && (
        <p
          id={selectionDescriptionId}
          className={
            showSelectionSummary
              ? "mt-2 line-clamp-2 text-xs text-secondary wrap-anywhere sm:sr-only"
              : "sr-only"
          }
        >
          {selectionDescription}
        </p>
      )}
    </div>
  );
}
