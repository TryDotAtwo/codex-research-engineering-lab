import { useLayoutEffect, useId, useRef, useState, type ReactNode } from "react";
import { FormattedList, FormattedMessage } from "react-intl";
import { useNavigate } from "react-router";

import { useCloud } from "./app-context";
import { useBillingPlanAccess } from "./billing-plan-access";
import { FirstScanHorizon } from "./first-scan-horizon";
import { canSetUpFirstUseReviews } from "./first-use-review-setup";
import { canOpenReportImports } from "./private-import-scope";
import { WorkbenchButton } from "./workbench/controls";
import { WorkbenchIcon } from "./workbench/icons";
import "./first-scan-journey.css";

export type FirstUseAction = "scan" | "reviews";

export function FirstScanJourney({
  stage,
  reviewSelectionCount,
  onSelect,
  onBack,
  onDefer,
  children,
}: {
  stage: "choices" | "setup" | "receipt";
  reviewSelectionCount: number;
  onSelect: (action: FirstUseAction) => void;
  onBack: () => void;
  onDefer: () => void;
  children: (back: () => void) => ReactNode;
}) {
  const cloud = useCloud();
  const navigate = useNavigate();
  const { canStartScan } = useBillingPlanAccess();
  const labels = useId();
  const choices = useRef<HTMLDivElement>(null);
  const horizon = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const [lastChoice, setLastChoice] = useState<FirstUseAction | null>(null);
  const [initialStage] = useState(stage);
  const opening = useRef<{
    top: number;
    width: number;
    zoom: string;
  } | null>(null);
  const choosing = stage === "choices";

  function measureHorizon() {
    const frame = horizon.current;
    const art = frame?.querySelector("svg");
    if (frame && art) {
      const bounds = frame.getBoundingClientRect();
      opening.current = {
        top: bounds.top,
        width: bounds.width,
        zoom: getComputedStyle(art).transform,
      };
    }
  }
  function select(action: FirstUseAction) {
    setLastChoice(action);
    measureHorizon();
    onSelect(action);
  }
  useLayoutEffect(() => {
    if (choosing) {
      const button = choices.current?.querySelector<HTMLButtonElement>(
        `[data-action="${lastChoice}"]`,
      );
      (button ?? title.current)?.focus({ preventScroll: true });
    }
    const frame = horizon.current;
    const art = frame?.querySelector("svg");
    const from = opening.current;
    opening.current = null;
    if (!frame || !art || !from?.width) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const bounds = frame.getBoundingClientRect();
    if (!bounds.width || reducedMotion.matches) return;
    // Snapshot both transforms so Back can reverse a glide already in flight.
    const travel = from.top - bounds.top;
    const scale = from.width / bounds.width;
    const timing = { duration: 540, easing: "cubic-bezier(.22,.7,.18,1)" };
    const descent = frame.animate(
      { transform: [`translateY(${travel}px) scale(${scale})`, "none"] },
      timing,
    );
    const approach = art.animate(
      { transform: [from.zoom, getComputedStyle(art).transform] },
      timing,
    );
    function settle() {
      descent.cancel();
      approach.cancel();
    }
    reducedMotion.addEventListener("change", settle);
    return () => {
      reducedMotion.removeEventListener("change", settle);
      settle();
    };
  }, [choosing, lastChoice]);

  return (
    <section className="df-first-scan-journey" data-stage={stage}>
      <div className="df-first-scan-panel">
        {choosing ? (
          <div
            className="df-first-scan-intro"
            data-returning={lastChoice ? "" : undefined}
          >
            <p className="df-first-scan-greeting">
              <FormattedMessage
                id="security.firstScan.welcome"
                defaultMessage="Welcome to Daybreak"
                description="Eyebrow on the Daybreak first-use screen."
              />
            </p>
            <h1 className="df-first-scan-title" ref={title} tabIndex={-1}>
              <FormattedMessage
                id="security.firstScan.setupGoal"
                defaultMessage="Setup your defense factory"
                description="Headline above the Security Cloud first-use actions."
              />
            </h1>
            <div className="df-first-scan-actions" ref={choices}>
              {canSetUpFirstUseReviews(cloud) && (
                <button
                  type="button"
                  data-action="reviews"
                  className="df-first-scan-card"
                  aria-labelledby={labels + "-reviews"}
                  aria-describedby={labels + "-reviews-description"}
                  onClick={() => select("reviews")}
                >
                  <WorkbenchIcon name="welcomeBranch" />
                  <span className="df-first-scan-card-copy">
                    <strong id={labels + "-reviews"}>
                      <FormattedMessage
                        id="security.firstScan.reviews"
                        defaultMessage="Set up PR reviews"
                        description="Start configuring automatic pull request reviews."
                      />
                    </strong>
                    <span id={labels + "-reviews-description"}>
                      <FormattedMessage
                        id="security.firstScan.reviews.body"
                        defaultMessage="Catch risky changes before you merge."
                        description="Description of the review settings action."
                      />
                    </span>
                  </span>
                </button>
              )}
              {canStartScan && (
                <button
                  type="button"
                  data-action="scan"
                  className="df-first-scan-card"
                  aria-labelledby={labels + "-scan"}
                  aria-describedby={labels + "-scan-description"}
                  onClick={() => select("scan")}
                >
                  <WorkbenchIcon name="documentScan" />
                  <span className="df-first-scan-card-copy">
                    <strong id={labels + "-scan"}>
                      <FormattedMessage
                        id="security.firstScan.cyberModels"
                        defaultMessage="Scan with our cyber models"
                        description="Start first-scan setup without executing a scan."
                      />
                    </strong>
                    <span id={labels + "-scan-description"}>
                      <FormattedMessage
                        id="security.firstScan.repository.body"
                        defaultMessage="Find vulnerabilities in existing code."
                        description="Description of scanning a repository."
                      />
                    </span>
                  </span>
                </button>
              )}
              {canOpenReportImports(cloud) && (
                <button
                  type="button"
                  data-action="tools"
                  className="df-first-scan-card"
                  aria-labelledby={labels + "-tools"}
                  aria-describedby={labels + "-tools-description"}
                  onClick={() => void navigate("/app-settings/integrations")}
                >
                  <WorkbenchIcon name="plugin" />
                  <span className="df-first-scan-card-copy">
                    <strong id={labels + "-tools"}>
                      <FormattedMessage
                        id="security.firstScan.tools"
                        defaultMessage="Connect your tools"
                        description="Open integrations in Security settings."
                      />
                    </strong>
                    <span id={labels + "-tools-description"}>
                      <FormattedMessage
                        id="security.firstScan.tools.body"
                        defaultMessage="Import findings from Snyk, Endor Labs, or Wiz."
                        description="Description of connecting security tools."
                      />
                    </span>
                  </span>
                </button>
              )}
            </div>
            <WorkbenchButton
              className="mt-3"
              color="ghostSecondary"
              size="compact"
              radius="full"
              onClick={onDefer}
            >
              <FormattedMessage
                id="security.firstScan.skipForNow"
                defaultMessage="Skip for now"
                description="Defer first-use setup and open the Security overview."
              />
            </WorkbenchButton>
          </div>
        ) : (
          children(() => {
            measureHorizon();
            onBack();
          })
        )}
      </div>
      <div
        ref={horizon}
        className="df-first-scan-horizon"
        data-opening={
          choosing && initialStage === "choices" && !lastChoice ? "" : undefined
        }
        aria-hidden="true"
      >
        <FirstScanHorizon
          choices={choices}
          interactive={choosing}
          reviewSelectionCount={reviewSelectionCount}
        />
      </div>
    </section>
  );
}

export function FirstUseReviewConfirmation({
  repositories,
  onStartScan,
  onViewOverview,
}: {
  repositories: string[];
  onStartScan: () => void;
  onViewOverview: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const { canStartScan } = useBillingPlanAccess();
  useLayoutEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [repositories]);
  return (
    <div className="df-first-scan-receipt">
      <h1 ref={heading} tabIndex={-1} className="df-first-scan-title">
        <FormattedMessage
          id="security.firstScan.reviewsOn"
          defaultMessage="PR security reviews are on"
          description="Confirmation after PR review enablement."
        />
      </h1>
      <p className="df-first-scan-receipt-description">
        <FormattedMessage
          id="security.firstScan.enabledRepositories"
          defaultMessage="Codex Security will review new pull requests from workspace members in {repository}."
          description="Explains which repositories now have PR reviews."
          values={{
            repository: (
              <strong>
                {repositories.length <= 2 ? (
                  <FormattedList value={repositories} type="conjunction" />
                ) : (
                  <FormattedMessage
                    id="security.firstScan.repositoryCount"
                    defaultMessage="{first} and {count, plural, one {# other repository} other {# other repositories}}"
                    description="Names the first enabled repository and counts the remainder."
                    values={{
                      first: repositories[0],
                      count: repositories.length - 1,
                    }}
                  />
                )}
              </strong>
            ),
          }}
        />
      </p>
      <div className="df-first-scan-receipt-actions">
        {canStartScan && (
          <WorkbenchButton radius="full" onClick={onStartScan}>
            <FormattedMessage
              id="security.firstScan.scanAfterReviews"
              defaultMessage="Start first scan"
              description="Open manual scan setup after enabling PR reviews."
            />
          </WorkbenchButton>
        )}
        <WorkbenchButton
          color={canStartScan ? "outlineSurface" : "primary"}
          radius="full"
          onClick={onViewOverview}
        >
          <FormattedMessage
            id="security.firstScan.goToOverview"
            defaultMessage="Go to overview"
            description="Leave setup and open the normal Security dashboard."
          />
          <span aria-hidden="true">→</span>
        </WorkbenchButton>
      </div>
    </div>
  );
}
