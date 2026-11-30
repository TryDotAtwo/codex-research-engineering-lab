import { Pencil } from "@oai/ds/icons/pencil";
import { Search } from "@oai/ds/icons/search";
import { Button } from "@oai/ds/ui/button";
import { Input } from "@oai/ds/ui/input";
import { Menu } from "@oai/ds/ui/menu";
import { Tooltip } from "@oai/ds/ui/tooltip";
import { useId, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import type { RepositoryEnvironmentConfigs } from "./repository-connector";
import { WorkbenchIcon } from "./workbench/icons";

export type ConfigSelection =
  | { mode: "automatic" }
  | { mode: "existing"; id: string }
  | { mode: "new" };

export function ScanEnvironmentConfigField({
  catalog,
  selection,
  onChange,
  disabled,
  generationEnabled = false,
}: {
  catalog: RepositoryEnvironmentConfigs;
  selection: ConfigSelection;
  onChange: (selection: ConfigSelection) => void;
  disabled: boolean;
  generationEnabled?: boolean;
}) {
  const intl = useIntl();
  const descriptionId = useId();
  const configDescriptionId = useId();
  const settingsId = useId();
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState("");
  const selected = catalog.environments.find(
    (item) =>
      item.id ===
      (selection.mode === "existing"
        ? selection.id
        : selection.mode === "automatic"
        ? catalog.automatic_environment_id
        : undefined),
  );
  const missing = selection.mode === "existing" && !selected;
  const configDescription = selected?.description?.trim();
  const description = missing ? (
    <FormattedMessage
      id="defenseFactory.plugin.configMissing"
      defaultMessage="This environment is no longer available. Choose another environment."
      description="A selected config disappeared from the authorized catalog."
    />
  ) : null;
  const automatic = selection.mode === "automatic" && !!selected;
  const newEnvironmentHelp =
    generationEnabled === true ? (
      <FormattedMessage
        id="defenseFactory.plugin.configPreparedBeforeScanHelp"
        defaultMessage="We’ll prepare a reusable environment with your repository’s dependencies before starting your scan."
        description="Describes the intended flow: prepare reusable setup before the scan begins."
      />
    ) : (
      <FormattedMessage
        id="defenseFactory.plugin.configDefaultWorkspaceHelp"
        defaultMessage="We’ll create a basic environment when you start the scan."
        description="Generation is disabled or unknown; existing matching environments and the basic fallback remain available."
      />
    );
  const automaticHelp = (
    <FormattedMessage
      id="defenseFactory.plugin.configAutomaticallySelectedHelp"
      defaultMessage="Selected automatically for this repository"
      description="Explains why this existing environment was selected."
    />
  );

  const newLabel = intl.formatMessage({
    id: "defenseFactory.plugin.configNewTrigger",
    defaultMessage: "New environment",
    description:
      "Compact label for creating a default environment at scan start.",
  });
  const chooseLabel = intl.formatMessage({
    id: "defenseFactory.plugin.configChoose",
    defaultMessage: "Choose environment",
    description:
      "Placeholder when the previously selected environment is unavailable.",
  });
  const searchLabel = intl.formatMessage({
    id: "defenseFactory.plugin.configSearch",
    defaultMessage: "Search environments…",
    description: "Search within environments matching the selected repository.",
  });
  const triggerLabel = selected?.name ?? (missing ? chooseLabel : newLabel);
  const filtered = catalog.environments.filter((item) =>
    item.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
  );

  if (catalog.environments.length === 0 && !missing) {
    return (
      <div className="df-scan-environment-setup" role="note">
        <WorkbenchIcon name="sparkles" />
        <div>
          <p className="df-scan-environment-setup-title">
            <FormattedMessage
              id="defenseFactory.plugin.automaticScanSetupTitle"
              defaultMessage="New environment"
              description="Introduces environment behavior when no compatible config is listed."
            />
          </p>
          <p className="df-scan-environment-help">{newEnvironmentHelp}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="df-scan-environment">
      {!expanded ? (
        <Button
          color="secondary"
          variant="ghost"
          size="sm"
          pill={false}
          className="df-scan-environment-summary"
          disabled={disabled}
          aria-expanded={expanded}
          aria-controls={settingsId}
          onClick={() => setExpanded(!expanded)}
        >
          <span>
            <FormattedMessage
              id="defenseFactory.plugin.configSummaryCollapsed"
              defaultMessage="Environment: {name}"
              description="Collapsed environment settings."
              values={{ name: triggerLabel }}
            />
          </span>
          {automatic ? (
            <span className="df-scan-environment-auto">
              <FormattedMessage
                id="defenseFactory.plugin.configAutoSelected"
                defaultMessage="(Auto-selected)"
                description="Indicates the system selected this environment, separate from its name."
              />
            </span>
          ) : null}
          <Pencil aria-hidden className="size-4 shrink-0" />
        </Button>
      ) : null}
      {expanded ? (
        <div id={settingsId} className="df-scan-repository-settings">
          <div className="df-scan-setting-label flex items-center justify-between">
            <FormattedMessage
              id="defenseFactory.plugin.environmentLabel"
              defaultMessage="Environment"
              description="Environment selector label."
            />
            <Button
              color="secondary"
              variant="ghost"
              size="sm"
              onClick={() => setExpanded(false)}
            >
              <FormattedMessage
                id="defenseFactory.plugin.configDone"
                defaultMessage="Done"
                description="Collapse environment settings after reviewing the selection."
              />
            </Button>
          </div>
          <Menu onClose={() => setQuery("")}>
            <Menu.Trigger>
              <Tooltip
                content={configDescription || null}
                contentClassName="df-scan-environment-description-tooltip"
              >
                <Button
                  color="secondary"
                  variant="outline"
                  size="lg"
                  pill={false}
                  className="df-scan-environment-trigger"
                  aria-label={intl.formatMessage(
                    {
                      id: "defenseFactory.plugin.scanSetupTrigger",
                      defaultMessage: "Scan setup: {name}",
                      description:
                        "Quiet summary of the environment used for the repository scan.",
                    },
                    { name: triggerLabel },
                  )}
                  aria-describedby={
                    [
                      description || automatic || !selected
                        ? descriptionId
                        : null,
                      configDescription ? configDescriptionId : null,
                    ]
                      .filter(Boolean)
                      .join(" ") || undefined
                  }
                  disabled={disabled}
                >
                  <span className="df-scan-environment-menu-choice min-w-0 flex-1 text-left">
                    <WorkbenchIcon name="cloud" />
                    <span className="min-w-0 flex-1">
                      <span className="df-scan-environment-option-text">
                        <span className="df-scan-environment-option-name">
                          {triggerLabel}
                        </span>
                        {configDescription ? (
                          <span
                            id={configDescriptionId}
                            className="df-scan-environment-description"
                          >
                            {configDescription}
                          </span>
                        ) : null}
                        {automatic ? (
                          <span className="df-scan-environment-auto-badge">
                            <FormattedMessage
                              id="defenseFactory.plugin.configAutoSelectedBadge"
                              defaultMessage="Auto-selected"
                              description="Compact badge indicating that this environment was selected for the repository automatically."
                            />
                          </span>
                        ) : null}
                      </span>
                      {automatic ? (
                        <span id={descriptionId} className="sr-only">
                          {automaticHelp}
                        </span>
                      ) : !selected && !missing ? (
                        <span
                          id={descriptionId}
                          className="df-scan-environment-help df-scan-environment-trigger-help block"
                        >
                          {newEnvironmentHelp}
                        </span>
                      ) : null}
                    </span>
                  </span>
                  <WorkbenchIcon name="chevronDown" />
                </Button>
              </Tooltip>
            </Menu.Trigger>
            <Menu.Content
              align="start"
              width={320}
              className="df-scan-environment-menu"
              maxHeight={360}
            >
              <div className="df-scan-environment-search">
                <Input
                  autoFocus
                  size="sm"
                  startAdornment={<Search />}
                  aria-label={searchLabel}
                  placeholder={searchLabel}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => {
                    // Text entry must not trigger menu typeahead; Down enters its roving focus.
                    if (event.key === "ArrowDown") {
                      event.preventDefault();
                      event.currentTarget
                        .closest('[role="menu"]')
                        ?.querySelector<HTMLElement>('[role="menuitemradio"]')
                        ?.focus();
                    }
                    if (event.key !== "Escape" && event.key !== "Tab")
                      event.stopPropagation();
                  }}
                />
              </div>
              <Menu.Separator />
              <Menu.RadioGroup
                value={
                  selected ? "existing:" + selected.id : missing ? "" : "new"
                }
                onChange={(value) =>
                  onChange(
                    value === "new"
                      ? { mode: "new" }
                      : {
                          mode: "existing",
                          id: value.slice("existing:".length),
                        },
                  )
                }
              >
                {filtered.map((item) => (
                  <Tooltip
                    key={item.id}
                    content={item.description?.trim() || null}
                    contentClassName="df-scan-environment-description-tooltip"
                  >
                    <Menu.RadioItem
                      value={"existing:" + item.id}
                      indicatorVariant="checkmark"
                      aria-label={item.name}
                      aria-describedby={
                        item.description?.trim()
                          ? `${settingsId}-${item.id}`
                          : undefined
                      }
                    >
                      <span className="df-scan-environment-menu-choice">
                        <WorkbenchIcon name="cloud" />
                        <span className="df-scan-environment-option-text">
                          <span className="df-scan-environment-option-name">
                            {item.name}
                          </span>
                          {item.description?.trim() ? (
                            <span
                              id={`${settingsId}-${item.id}`}
                              className="df-scan-environment-description"
                            >
                              {item.description.trim()}
                            </span>
                          ) : null}
                        </span>
                      </span>
                    </Menu.RadioItem>
                  </Tooltip>
                ))}
                {query && filtered.length === 0 ? (
                  <div className="df-scan-environment-no-results" role="status">
                    <FormattedMessage
                      id="defenseFactory.plugin.configNoSearchResults"
                      defaultMessage="No matching environments"
                      description="No environment names match the menu search."
                    />
                  </div>
                ) : null}
                {filtered.length > 0 || query ? <Menu.Separator /> : null}
                <Menu.RadioItem value="new" indicatorVariant="checkmark">
                  <span className="df-scan-environment-menu-choice">
                    <WorkbenchIcon name="plus" />
                    <span className="min-w-0">
                      <FormattedMessage
                        id="defenseFactory.plugin.configCreate"
                        defaultMessage="Create a new environment"
                        description="Choose to create a default environment config when starting the scan."
                      />
                      <span className="df-scan-environment-help block">
                        {newEnvironmentHelp}
                      </span>
                    </span>
                  </span>
                </Menu.RadioItem>
              </Menu.RadioGroup>
            </Menu.Content>
          </Menu>
          <p className="df-scan-environment-help">
            <FormattedMessage
              id="defenseFactory.plugin.scanEnvironmentPurpose"
              defaultMessage="Use a saved environment or create one when the scan starts. Your team’s tools and dependencies can help Codex verify findings and test fixes."
              description="Explains the environment picker when someone opens scan setup."
            />
          </p>
        </div>
      ) : null}
      {description ? (
        <p
          id={descriptionId}
          role={missing ? "alert" : undefined}
          className="df-scan-environment-help"
        >
          {description}
        </p>
      ) : null}
    </div>
  );
}
