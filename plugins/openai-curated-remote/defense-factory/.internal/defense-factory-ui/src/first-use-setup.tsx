import { Pencil } from "@oai/ds/icons/pencil";
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { FormattedMessage } from "react-intl";

import { WorkbenchButton } from "./workbench/controls";
import { WorkbenchIcon } from "./workbench/icons";
import "./first-scan-form.css";

export function FirstUseSetupHeader({
  greeting,
  title,
  description,
}: {
  greeting: ReactNode;
  title: ReactNode;
  description: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);
  return (
    <header className="df-first-use-heading">
      <p>{greeting}</p>
      <h1 tabIndex={-1} ref={heading}>
        {title}
      </h1>
      <p>{description}</p>
    </header>
  );
}

export function FirstUseGitHubProvider({
  description,
  connecting,
  onConnect,
  onBack,
  children,
}: {
  description: ReactNode;
  connecting: boolean;
  onConnect: () => void;
  onBack: () => void;
  children?: ReactNode;
}) {
  return (
    <div className="df-first-use-provider">
      <h2>
        <WorkbenchIcon name="githubSmall" /> GitHub
      </h2>
      <p>{description}</p>
      {children}
      <div className="df-first-use-provider-actions">
        <WorkbenchButton
          color="outlineSurface"
          radius="full"
          disabled={connecting}
          onClick={onBack}
        >
          <FormattedMessage
            id="security.firstScan.back"
            defaultMessage="Back"
            description="Return to the first-use choices."
          />
        </WorkbenchButton>
        <WorkbenchButton radius="full" loading={connecting} onClick={onConnect}>
          <FormattedMessage
            id="defenseFactory.plugin.connectGithub"
            defaultMessage="Connect GitHub"
            description="Open GitHub connection setup."
          />
        </WorkbenchButton>
      </div>
    </div>
  );
}

/** Present the real Cloud environment picker on demand within first-use scan setup. */
export function FirstUseEnvironmentDetails({
  summary,
  children,
}: {
  summary: string;
  children: ReactNode;
}) {
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="df-first-use-environment">
      <button
        type="button"
        className="df-first-use-environment-summary"
        aria-expanded={expanded}
        aria-controls={id}
        onClick={() => setExpanded(!expanded)}
      >
        <FormattedMessage
          id="defenseFactory.plugin.configSummaryCollapsed"
          defaultMessage="Environment: {name}"
          description="Collapsed environment settings."
          values={{ name: summary }}
        />
        <Pencil aria-hidden className="size-3.5 shrink-0" />
      </button>
      <div
        id={id}
        hidden={!expanded}
        className="df-first-use-environment-editor"
      >
        {children}
      </div>
    </div>
  );
}
