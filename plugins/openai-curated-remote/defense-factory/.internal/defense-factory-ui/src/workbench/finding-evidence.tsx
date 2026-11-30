import { useLocation } from "react-router";
import { useFindingDetailUrls } from "../use-finding-detail-urls";
import { useCanonicalFindingResolution } from "../use-canonical-finding-resolution";
import { useState } from "react";
import { FormattedMessage } from "react-intl";

import { useFindingDetailDesign } from "../app-context";
import {
  FindingDesignHeading,
  FindingDesignMetadata,
} from "./finding-detail-design";
import type { DefenseFactoryResponse } from "../contract";
import type { RepositoryEvidenceModel } from "./repository-evidence";
import { useFindingPatch } from "../patch-model";
import {
  CommitFindingPatch,
  CommitFindingReport,
  CommitFindingSourceMetadata,
  CommitFindingViewToggle,
  isFindingPatchPending,
} from "./commit-finding-content";
import {
  RepositoryFindingReport,
  RepositoryScanLink,
  RepositoryFindingSourceMetadata,
} from "./repository-finding-detail";
import {
  FindingDetailHeading,
  FindingDetailLayout,
  FindingDetailToolbar,
  FindingMetadataRow,
} from "./finding-detail-layout";
import { FindingSeverityBadge, FindingStatusBadge } from "./finding-badges";
import { WorkbenchLink } from "./controls";
import { ReportedFindingOwner } from "./finding-table-owner";

type Finding = DefenseFactoryResponse<"findings_get">;

type FindingEvidenceProps = {
  finding: Finding;
  refreshFinding: () => Promise<unknown>;
};

export function FindingEvidenceReport({
  finding,
  refreshFinding,
  preparedEvidence,
}: FindingEvidenceProps & { preparedEvidence?: RepositoryEvidenceModel }) {
  return finding.commit_detail ? (
    <CommitEvidence
      key={finding.id}
      finding={finding.commit_detail}
      refreshFinding={refreshFinding}
    />
  ) : (
    <RepositoryFindingReport
      finding={finding}
      preparedEvidence={preparedEvidence}
      evidence={
        finding.repository_evidence ?? finding.pull_request_review_evidence
      }
    />
  );
}

function CommitEvidence({
  finding,
  refreshFinding,
}: {
  finding: NonNullable<Finding["commit_detail"]>;
  refreshFinding: () => Promise<unknown>;
}) {
  const [showPatch, setShowPatch] = useState(false);
  const patch = useFindingPatch(finding, showPatch, refreshFinding);
  return (
    <div className="space-y-6">
      <CommitFindingViewToggle
        showPatch={showPatch}
        onShowReport={() => setShowPatch(false)}
        onShowPatch={() => setShowPatch(true)}
        patchAvailable={
          Boolean(finding.proposed_patch) || isFindingPatchPending(finding)
        }
      />
      {showPatch ? (
        <CommitFindingPatch
          finding={finding}
          canRequestFix={false}
          content={patch}
        />
      ) : (
        <CommitFindingReport finding={finding} />
      )}
    </div>
  );
}

export function FindingEvidenceMetadata({ finding }: { finding: Finding }) {
  return (
    <dl className="df-finding-metadata">
      {finding.commit_detail ? (
        <CommitFindingSourceMetadata finding={finding.commit_detail} />
      ) : (
        <RepositoryFindingSourceMetadata
          finding={finding}
          showLocations={false}
        />
      )}
    </dl>
  );
}

export function OriginalFindingEvidence({
  finding,
  refreshFinding,
}: FindingEvidenceProps) {
  const design = useFindingDetailDesign();
  const location = useLocation();
  const { canonicalFindingUrl } = useFindingDetailUrls();
  const resolution = useCanonicalFindingResolution(finding.id, design);
  const parentId =
    design &&
    resolution.isFetchedAfterMount &&
    !resolution.error &&
    resolution.data?.canonical_finding_id;
  return (
    <section
      className={`df-finding-detail df-finding-detail-modern${design ? " df-finding-detail-design" : ""}`}
    >
      <FindingDetailToolbar
        title={finding.title}
        parent={
          design
            ? {
                label: (
                  <FormattedMessage
                    id="defenseFactory.finding.rawBreadcrumb"
                    defaultMessage="Raw"
                    description="Breadcrumb identifying the original observation page."
                  />
                ),
              }
            : undefined
        }
        actions={
          design && (
            <>
              {parentId && (
                <WorkbenchLink
                  color="outlineSurface"
                  to={{
                    pathname: canonicalFindingUrl(parentId),
                    search: location.search,
                    hash: location.hash,
                  }}
                  state={location.state}
                >
                  <FormattedMessage
                    id="defenseFactory.finding.viewCanonical"
                    defaultMessage="View canonical finding"
                    description="Open the canonical finding linked to this original observation."
                  />
                </WorkbenchLink>
              )}
              <RepositoryScanLink finding={finding} />
            </>
          )
        }
      />
      <FindingDetailLayout
        heading={
          design ? (
            <FindingDesignHeading finding={finding} observation={finding} />
          ) : (
            <FindingDetailHeading
              title={finding.title}
              status={finding.status}
              updatedAt={finding.updated_at}
            />
          )
        }
        primaryProperties={
          <dl className="df-finding-metadata">
            <FindingMetadataRow
              label={
                <FormattedMessage
                  id="defenseFactory.canonical.originalSeverity"
                  defaultMessage="Reported severity"
                  description="Severity of this original observation, not the canonical issue."
                />
              }
            >
              <FindingSeverityBadge
                severity={finding.criticality}
                density="compact"
              />
            </FindingMetadataRow>
            <ReportedFindingOwner assignment={finding.assignment} />
            {design && (
              <FindingMetadataRow
                label={
                  <FormattedMessage
                    id="defenseFactory.canonical.originalStatus"
                    defaultMessage="Reported status"
                    description="Status of the saved original observation, not the canonical finding."
                  />
                }
              >
                <FindingStatusBadge status={finding.status} density="compact" />
              </FindingMetadataRow>
            )}
          </dl>
        }
        properties={
          design ? (
            <FindingDesignMetadata finding={finding} observation={finding} />
          ) : (
            <FindingEvidenceMetadata finding={finding} />
          )
        }
      >
        <FindingEvidenceReport
          finding={finding}
          refreshFinding={refreshFinding}
        />
      </FindingDetailLayout>
    </section>
  );
}
