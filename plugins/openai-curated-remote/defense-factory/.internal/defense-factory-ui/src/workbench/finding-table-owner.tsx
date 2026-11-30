import { Avatar } from "@oai/ds/ui/avatar";
import { useCallback, useState } from "react";
import { FormattedMessage } from "react-intl";

import { useCloud } from "../app-context";
import { useCanonicalFindingAssignment } from "../canonical-finding-assignment";
import { FindingMetadataRow } from "./finding-detail-layout";
import { WorkbenchSkeleton } from "./layout";
import type { Finding } from "./types";

export function TableOwner({
  assignment,
}: {
  assignment: Finding["assignment"];
}) {
  const label = assignment?.assignee?.name || assignment?.assignee?.email;
  if (!label) {
    return (
      <span className="text-secondary">
        {assignment?.assignee_id ? (
          <OwnerUnavailable />
        ) : (
          <FormattedMessage
            id="defenseFactory.finding.metadata.unassigned"
            defaultMessage="Unassigned"
            description="No person is currently assigned to this finding."
          />
        )}
      </span>
    );
  }
  return (
    <span
      className="inline-flex max-w-36 items-center gap-2 text-default"
      title={assignment?.assignee?.email || label}
    >
      <span aria-hidden="true">
        <Avatar size={24} color="discovery" name={label} />
      </span>
      <span className="truncate">{label}</span>
    </span>
  );
}

export function ReportedFindingOwner({
  assignment,
}: {
  assignment: Finding["assignment"];
}) {
  if (!assignment) return null;
  return (
    <FindingMetadataRow
      label={
        <FormattedMessage
          id="defenseFactory.finding.reportedOwner"
          defaultMessage="Reported owner"
          description="Owner recorded on the original finding."
        />
      }
    >
      <TableOwner assignment={assignment} />
    </FindingMetadataRow>
  );
}

function OwnerUnavailable() {
  return (
    <FormattedMessage
      id="defenseFactory.canonical.assignmentUnavailable"
      defaultMessage="Owner unavailable"
      description="Assignment cannot be read."
    />
  );
}

function VisibleCanonicalOwner({ id }: { id: string }) {
  const { query, accessDenied } = useCanonicalFindingAssignment(id);
  if (accessDenied || query.isError) return <OwnerUnavailable />;
  if (!query.isFetchedAfterMount || !query.data) {
    return <WorkbenchSkeleton className="h-5 w-20" />;
  }
  return <TableOwner assignment={query.data.assignment} />;
}

export function CanonicalTableOwner({ id }: { id: string }) {
  const cloud = useCloud();
  const [visible, setVisible] = useState(false);
  // Canonical ownership needs a separate authorized read. Defer it until
  // the row comes into view so opening a page doesn't fetch every owner.
  const observe = useCallback((element: HTMLSpanElement | null) => {
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        observer.disconnect();
        setVisible(true);
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <span
      ref={observe}
      className="inline-flex min-w-0 items-center text-secondary"
    >
      {!cloud.canonicalAssignmentAvailable ? (
        <OwnerUnavailable />
      ) : visible ? (
        <VisibleCanonicalOwner id={id} />
      ) : (
        <WorkbenchSkeleton className="h-5 w-20" />
      )}
    </span>
  );
}
