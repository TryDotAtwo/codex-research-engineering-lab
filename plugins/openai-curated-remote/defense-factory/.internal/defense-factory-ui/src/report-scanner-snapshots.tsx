import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useContext, useId, useRef, useState } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import {
  DefenseFactoryRequestError,
  readScannerImportCapabilities,
  readScannerProjects,
  readSnykOrganizations,
  type ScannerSnapshot,
} from "./client";
import {
  ScannerFindingPicker,
  ScannerProjectReadError,
} from "./report-scanner-findings";
import { ScannerCanSubmit, useScannerAccessBlock } from "./scanner-read-policy";
import type { PrivateImportIdentity } from "./private-import-scope";
import { repositoryLabel } from "./ui";
import { RepositoryScannerImport } from "./repository-scanner-import";
import { WorkbenchButton } from "./workbench/controls";

const signedRead = {
  retry: false,
  gcTime: 0,
  staleTime: 0,
  refetchOnMount: "always",
  refetchOnWindowFocus: true,
} as const;

const projectListUnavailable = defineMessage({
  id: "defenseFactory.scanner.projectListUnavailable",
  defaultMessage: "Couldn’t load the {provider} project list.",
});

const endorProjectListErrors = new Map(
  Object.entries(
    defineMessages({
      credential_rejected: {
        id: "defenseFactory.endor.projectListCredentialRejected",
        defaultMessage:
          "Endor Labs rejected the credential for this connection. Check the saved credentials in Settings.",
      },
      provider_access_denied: {
        id: "defenseFactory.endor.projectListAccessDenied",
        defaultMessage:
          "Endor Labs denied access to the project list. Check that the connected account can list projects in this namespace.",
      },
      unverifiable_provider_response: {
        id: "defenseFactory.endor.projectListResponseInvalid",
        defaultMessage:
          "Codex Security couldn’t verify the response from Endor Labs.",
      },
      connection_unavailable: {
        id: "defenseFactory.endor.projectListConnectionUnavailable",
        defaultMessage:
          "Codex Security couldn’t read the saved Endor Labs connection.",
      },
      request_too_large: {
        id: "defenseFactory.endor.projectListTooLarge",
        defaultMessage:
          "The Endor Labs project list is too large to load. You can import findings from an exported report instead.",
      },
    }),
  ),
);

export function ScannerProjectAccess({
  canFilterWiz = false,
  checkingAccount = false,
  provider,
  scope,
  link,
}: {
  canFilterWiz?: boolean;
  checkingAccount?: boolean;
  provider: ScannerSnapshot["provider"];
  scope: PrivateImportIdentity;
  link: string;
}) {
  const providerName = { endor: "Endor Labs", snyk: "Snyk", wiz: "Wiz" }[
    provider
  ];
  const discoveryAllowsSubmit =
    useContext(ScannerCanSubmit) ?? provider === "endor";
  const [org, setOrg] = useState("");
  const [project, setProject] = useState("");
  const [repositorySelection, setRepositorySelection] = useState("");
  const repositoryKey = JSON.stringify([scope, provider, link, org]);
  const repositoryMode = repositorySelection === repositoryKey;

  const [cursors, setCursors] = useState<string[]>([]);
  const cursor = cursors.at(-1);
  const access = useQuery({
    ...signedRead,
    queryKey: ["scanner-browse", scope, provider, link],
    queryFn: () => readScannerImportCapabilities(provider, link),
  });
  const browse =
    access.data?.can_browse === true &&
    access.isFetchedAfterMount &&
    (provider === "wiz" || !access.isFetching) &&
    !access.isError;
  const checkingBrowse = checkingAccount || access.isFetching;
  const organizations = useQuery({
    ...signedRead,
    enabled: browse && provider === "snyk",
    queryKey: ["scanner-organizations", scope, link],
    queryFn: () => readSnykOrganizations(link),
  });
  const orgs =
    organizations.isFetchedAfterMount &&
    !organizations.isFetching &&
    !organizations.isError
      ? (organizations.data?.organizations ?? [])
      : [];
  const canReadProjects =
    browse && (provider !== "snyk" || orgs.some((x) => x.id === org));
  const projects = useQuery({
    ...signedRead,
    enabled:
      canReadProjects && !checkingBrowse && !canFilterWiz && !repositoryMode,
    queryKey: ["scanner-projects", scope, provider, link, org, cursor],
    queryFn: () =>
      readScannerProjects(provider, link, cursor, org || undefined),
  });
  const checkingWizProject =
    provider === "wiz" && (checkingBrowse || projects.isFetching);
  const page =
    canReadProjects &&
    projects.isFetchedAfterMount &&
    (provider === "wiz" || !projects.isFetching) &&
    !projects.isError
      ? projects.data
      : undefined;
  const projectListError =
    provider === "endor" &&
    projects.error instanceof DefenseFactoryRequestError &&
    projects.error.code
      ? endorProjectListErrors.get(projects.error.code)
      : undefined;
  const chosen = page?.projects.find((x) => x.id === project);
  const next = page?.next_cursor;
  if (useScannerAccessBlock(access.error, organizations.error, projects.error))
    return null;
  if (access.isError || organizations.isError)
    return (
      <ScannerProjectReadError error={access.error ?? organizations.error} />
    );
  if (access.isPending || (access.isFetching && !browse))
    return (
      <p role="status">
        <FormattedMessage
          id="defenseFactory.wiz.checking"
          defaultMessage="Checking access…"
        />
      </p>
    );
  if (!browse)
    return (
      <p role="status">
        <FormattedMessage
          id="defenseFactory.scanner.cannotBrowse"
          defaultMessage="This connection cannot browse scanner projects."
        />
      </p>
    );
  if (
    provider === "snyk" &&
    organizations.isFetchedAfterMount &&
    !organizations.isFetching &&
    !orgs.length
  )
    return (
      <p role="status" className="text-sm text-secondary">
        <FormattedMessage
          id="defenseFactory.snyk.emptyOrganizations"
          defaultMessage="No organizations are available to this account."
        />
      </p>
    );
  if (canFilterWiz && provider === "wiz")
    return (
      <WizProjectPicker
        scope={scope}
        link={link}
        checkingBrowse={checkingBrowse}
      />
    );
  return (
    <div className="flex w-full min-w-0 flex-col items-start gap-4">
      {provider === "snyk" && (
        <label data-scanner-selection className="df-scanner-field text-sm">
          <FormattedMessage
            id="defenseFactory.snyk.organization"
            defaultMessage="Snyk organization"
          />
          <select
            value={orgs.some((x) => x.id === org) ? org : ""}
            disabled={
              organizations.isFetching || !organizations.isFetchedAfterMount
            }
            onChange={(e) => {
              setOrg(e.target.value);
              setProject("");
              setCursors([]);
            }}
          >
            <option value="">
              <FormattedMessage
                id="defenseFactory.scanner.chooseOrg"
                defaultMessage="Choose an organization"
              />
            </option>
            {orgs.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {discoveryAllowsSubmit &&
        canReadProjects &&
        access.data?.can_import_repository &&
        provider !== "wiz" &&
        (repositoryMode ? (
          <RepositoryScannerImport
            key={repositoryKey}
            scope={scope}
            provider={provider}
            link={link}
            org={org}
            onClose={() => setRepositorySelection("")}
          />
        ) : (
          <WorkbenchButton
            onClick={() => setRepositorySelection(repositoryKey)}
          >
            <FormattedMessage
              id="defenseFactory.repositoryImport.open"
              defaultMessage="Import all for a repository"
            />
          </WorkbenchButton>
        ))}
      {!repositoryMode && (
        <>
          {canReadProjects && projects.isError && (
            <>
              <p role="status">
                <FormattedMessage
                  {...(projectListError ?? projectListUnavailable)}
                  values={{ provider: providerName }}
                />
              </p>
              <WorkbenchButton
                color="outlineSurface"
                disabled={checkingBrowse || projects.isFetching}
                onClick={() => void projects.refetch()}
              >
                <FormattedMessage
                  id="defenseFactory.wiz.retryProjects"
                  defaultMessage="Retry project list"
                />
              </WorkbenchButton>
            </>
          )}
          {canReadProjects &&
            !projects.isError &&
            (page?.projects.length === 0 ? (
              <p
                data-scanner-selection
                role="status"
                className="text-sm text-secondary"
              >
                <FormattedMessage
                  id="defenseFactory.scanner.emptyProjects"
                  defaultMessage="{scope, select, page {No projects on this page.} organization {No projects are available in this organization.} other {No projects are available to this account.}}"
                  values={{
                    scope:
                      cursor || next
                        ? "page"
                        : provider === "snyk"
                          ? "organization"
                          : "account",
                  }}
                />
              </p>
            ) : (
              <label
                data-scanner-selection
                className="df-scanner-field text-sm"
              >
                <FormattedMessage
                  id="defenseFactory.scanner.projectLabel"
                  defaultMessage="{provider} project"
                  values={{ provider: providerName }}
                />
                <select
                  value={chosen?.id ?? ""}
                  disabled={!page || checkingWizProject}
                  onChange={(e) => setProject(e.target.value)}
                >
                  <option value="">
                    <FormattedMessage
                      id="defenseFactory.scanner.chooseProject"
                      defaultMessage="Choose a project"
                    />
                  </option>
                  {page?.projects.map((x) => (
                    <option key={x.id} value={x.id} title={x.name}>
                      {provider === "endor" &&
                      x.name.startsWith("https://github.com/")
                        ? repositoryLabel(x.name)
                        : x.name}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          {!!cursors.length && (
            <WorkbenchButton
              data-scanner-selection
              disabled={checkingWizProject}
              onClick={() => {
                setProject("");
                setCursors(cursors.slice(0, -1));
              }}
            >
              <FormattedMessage
                id="defenseFactory.wiz.previous"
                defaultMessage="Previous projects"
              />
            </WorkbenchButton>
          )}
          {next && !cursors.includes(next) && (
            <WorkbenchButton
              data-scanner-selection
              disabled={checkingWizProject}
              onClick={() => {
                setProject("");
                setCursors([...cursors, next]);
              }}
            >
              <FormattedMessage
                id="defenseFactory.wiz.next"
                defaultMessage="More projects"
              />
            </WorkbenchButton>
          )}
          {chosen && (
            <ScannerFindingPicker
              key={JSON.stringify([scope, provider, link, org, chosen.id])}
              scope={scope}
              target={{ provider, link_id: link, project_id: chosen.id }}
              projectName={chosen.name}
              checkingProjectAccess={checkingWizProject}
            />
          )}
        </>
      )}
    </div>
  );
}

function WizProjectPicker({
  scope,
  link,
  checkingBrowse,
}: {
  checkingBrowse: boolean;
  scope: PrivateImportIdentity;
  link: string;
}) {
  const chooser = useRef<HTMLDetailsElement>(null);
  const [search, setSearch] = useState("");
  const [opened, setOpened] = useState(false);
  const [projectId, setProjectId] = useState("");
  const query = useInfiniteQuery({
    ...signedRead,
    enabled: opened && !checkingBrowse,
    queryKey: ["wiz-project-picker", scope, link],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => readScannerProjects("wiz", link, pageParam),
    getNextPageParam: (page, _pages, _cursor, cursors) =>
      page.next_cursor && !cursors.includes(page.next_cursor)
        ? page.next_cursor
        : undefined,
  });
  if (useScannerAccessBlock(query.error)) return null;
  if (query.isError)
    return (
      <div className="df-wiz-read-error">
        <ScannerProjectReadError error={query.error} />
        <WorkbenchButton
          color="outlineSurface"
          disabled={checkingBrowse || query.isFetching}
          onClick={() =>
            void (query.isFetchNextPageError
              ? query.fetchNextPage()
              : query.refetch())
          }
        >
          <FormattedMessage
            id="defenseFactory.wiz.retryProjects"
            defaultMessage="Retry project list"
          />
        </WorkbenchButton>
      </div>
    );
  const projects = query.isFetchedAfterMount
    ? Array.from(
        new Map(
          query.data?.pages.flatMap((page) =>
            page.projects.map((row) => [row.id, row] as const),
          ),
        ).values(),
      )
    : [];
  const chosen = projects.find((row) => row.id === projectId);
  const checkingProjectAccess =
    checkingBrowse || (query.isFetching && !query.isFetchingNextPage);
  const visible = projects.filter((row) =>
    row.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
  );
  function close() {
    if (!chooser.current) return;
    chooser.current.open = false;
    chooser.current.querySelector("summary")?.focus();
  }
  return (
    <>
      <details
        ref={chooser}
        onToggle={(event) => {
          if (event.currentTarget.open) setOpened(true);
        }}
        data-scanner-selection
        className="df-wiz-picker"
        onKeyDown={(event) => {
          if (event.key === "Escape" && chooser.current?.open) {
            event.preventDefault();
            event.stopPropagation();
            close();
          }
        }}
      >
        <summary>
          {chosen?.name ?? (
            <FormattedMessage
              id="defenseFactory.scanner.chooseProject"
              defaultMessage="Choose a project"
            />
          )}
        </summary>
        <div className="df-wiz-picker-content">
          <label className="df-scanner-field">
            <FormattedMessage
              id="defenseFactory.wiz.searchProjects"
              defaultMessage="Search loaded projects"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          {!query.isFetching && !visible.length && (
            <p role="status">
              <FormattedMessage
                id="defenseFactory.wiz.noMatchingProjects"
                defaultMessage="No matching projects."
              />
            </p>
          )}
          <ul>
            {visible.map((row) => (
              <li key={row.id}>
                <button
                  type="button"
                  aria-pressed={row.id === projectId}
                  disabled={checkingProjectAccess}
                  onClick={() => {
                    setProjectId(row.id);
                    setSearch("");
                    close();
                  }}
                >
                  {row.name}
                </button>
              </li>
            ))}
          </ul>
          {query.isFetching && (
            <p role="status">
              <FormattedMessage
                id="defenseFactory.wiz.loadingProjects"
                defaultMessage="Loading projects…"
              />
            </p>
          )}
          {query.hasNextPage && (
            <WorkbenchButton
              color="ghostSecondary"
              size="compact"
              disabled={checkingBrowse || query.isFetching}
              onClick={() => void query.fetchNextPage()}
            >
              <FormattedMessage
                id="defenseFactory.wiz.next"
                defaultMessage="More projects"
              />
            </WorkbenchButton>
          )}
        </div>
      </details>
      {chosen ? (
        <WizProjectPreview
          key={chosen.id}
          scope={scope}
          link={link}
          project={chosen}
          checkingProjectAccess={checkingProjectAccess}
        />
      ) : (
        <WorkbenchButton data-scanner-selection disabled>
          <FormattedMessage
            id="defenseFactory.wiz.previewFiltered"
            defaultMessage="Preview findings"
          />
        </WorkbenchButton>
      )}
    </>
  );
}

export function WizProjectPreview({
  checkingProjectAccess = false,
  repository,
  scope,
  link,
  project,
}: {
  checkingProjectAccess?: boolean;
  repository?: { tenant_id: string; repository_id: string };
  scope: PrivateImportIdentity;
  link: string;
  project: { id: string; name: string };
}) {
  const intl = useIntl();
  const filters = useRef<HTMLDetailsElement>(null);
  const severityId = useId();
  const fixId = useId();
  const levels = ["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const;
  const [severity, setSeverity] = useState<(typeof levels)[number]>();
  const [fix, setFix] = useState("");
  const [cve, setCve] = useState("");
  const invalidCve = !!cve && !/^CVE-[0-9]{4}-[0-9]{4,12}$/.test(cve);
  const [preview, setPreview] = useState<ScannerSnapshot>();
  const activeFilters = [
    severity,
    fix === "yes"
      ? intl.formatMessage({
          id: "defenseFactory.wiz.withFix",
          defaultMessage: "Has a fix",
        })
      : fix === "no"
        ? intl.formatMessage({
            id: "defenseFactory.wiz.withoutFix",
            defaultMessage: "No known fix",
          })
        : undefined,
    cve,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="df-wiz-preview">
      <details ref={filters} data-scanner-selection className="df-wiz-filters">
        <summary>
          <FormattedMessage
            id="defenseFactory.wiz.filterCount"
            defaultMessage="{count, plural, =0 {Filters} other {Filters (#)}}"
            values={{
              count: Number(!!severity) + Number(!!fix) + Number(!!cve),
            }}
          />
          {activeFilters && (
            <span className="df-wiz-filter-summary text-secondary">
              {" "}
              · {activeFilters}
            </span>
          )}
        </summary>
        <div className="df-wiz-filter-fields">
          <div className="df-scanner-field">
            <label htmlFor={severityId}>
              <FormattedMessage
                id="defenseFactory.wiz.severity"
                defaultMessage="Severity"
              />
            </label>
            <select
              id={severityId}
              value={severity ?? ""}
              onChange={(e) => {
                setSeverity(levels.find((level) => level === e.target.value));
                setPreview(undefined);
              }}
            >
              <option value="">
                <FormattedMessage
                  id="defenseFactory.wiz.anySeverity"
                  defaultMessage="All severities"
                />
              </option>
              {levels.map((level) => (
                <option key={level} value={level}>
                  {level}
                </option>
              ))}
            </select>
          </div>
          <div className="df-scanner-field">
            <label htmlFor={fixId}>
              <FormattedMessage
                id="defenseFactory.wiz.fixAvailable"
                defaultMessage="Fix availability"
              />
            </label>
            <select
              id={fixId}
              value={fix}
              onChange={(e) => {
                setFix(e.target.value);
                setPreview(undefined);
              }}
            >
              <option value="">
                <FormattedMessage
                  id="defenseFactory.wiz.anyFix"
                  defaultMessage="Any"
                />
              </option>
              <option value="yes">
                <FormattedMessage
                  id="defenseFactory.wiz.withFix"
                  defaultMessage="Has a fix"
                />
              </option>
              <option value="no">
                <FormattedMessage
                  id="defenseFactory.wiz.withoutFix"
                  defaultMessage="No known fix"
                />
              </option>
            </select>
          </div>
          <label className="df-scanner-field">
            <FormattedMessage
              id="defenseFactory.wiz.cve"
              defaultMessage="CVE (optional)"
            />
            <input
              aria-invalid={invalidCve}
              aria-describedby={invalidCve ? "wiz-cve-help" : undefined}
              value={cve}
              placeholder="CVE-2026-12345"
              onChange={(e) => {
                setCve(e.target.value.trim().toUpperCase());
                setPreview(undefined);
              }}
            />
          </label>
        </div>
      </details>
      {invalidCve && (
        <p id="wiz-cve-help" role="status">
          <FormattedMessage
            id="defenseFactory.wiz.cveHelp"
            defaultMessage="Enter a CVE ID, such as CVE-2026-12345."
          />
        </p>
      )}
      {!preview && (
        <WorkbenchButton
          data-scanner-selection
          disabled={invalidCve || checkingProjectAccess}
          onClick={() => {
            if (filters.current) {
              filters.current.open = false;
              filters.current.querySelector("summary")?.focus();
            }
            setPreview({
              provider: "wiz",
              link_id: link,
              project_id: project.id,
              ...(repository || cve || severity || fix
                ? {
                    wiz_filters: {
                      ...(repository ? { repository } : {}),
                      ...(cve ? { vulnerability_external_id: cve } : {}),
                      ...(severity ? { severity } : {}),
                      ...(fix ? { has_fix: fix === "yes" } : {}),
                    },
                  }
                : {}),
            });
          }}
        >
          <FormattedMessage
            id="defenseFactory.wiz.previewFiltered"
            defaultMessage="Preview findings"
          />
        </WorkbenchButton>
      )}
      {preview && (
        <ScannerFindingPicker
          scope={scope}
          target={preview}
          projectName={project.name}
          checkingProjectAccess={checkingProjectAccess}
        />
      )}
    </div>
  );
}
