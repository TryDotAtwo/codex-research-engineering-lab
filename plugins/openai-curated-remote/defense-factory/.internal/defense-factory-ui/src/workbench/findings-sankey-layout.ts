import type { FindingStatus } from "./types";
import type { FindingDistribution } from "./findings-summary";

type SankeyNode = {
  key: string;
  label: string;
  count: number;
  x: number;
  y: number;
  height: number;
  color: string;
};

const statusOrder: FindingStatus[] = [
  "fixed",
  "in_progress",
  "triaged",
  "new",
  "wontfix",
  "duplicate",
  "false_positive",
];

// Bands show relative counts, not movement between states.
// Sample a smooth curve for CSS, independent of the host's chart runtime.
function ribbon(
  source: SankeyNode,
  target: SankeyNode,
  from: number,
  to: number,
  thickness: number,
  height: number,
) {
  const edge = (offset: number, reverse: boolean) =>
    Array.from({ length: 25 }, (_, index) => {
      const t = (reverse ? 24 - index : index) / 24;
      const ease = t * t * (3 - 2 * t);
      return `${source.x + (target.x - source.x) * t}% ${
        ((from + (to - from) * ease + offset) / height) * 100
      }%`;
    });
  return `polygon(${[...edge(0, false), ...edge(thickness, true)].join(",")})`;
}

export function getFindingsSankeyLayout(
  distribution: FindingDistribution,
  labels: {
    root: string;
    severities: Array<{ key: string; label: string }>;
    status: (status: FindingStatus) => string;
  },
) {
  const groups = labels.severities
    .map(({ key, label }) => ({
      key,
      label,
      counts: distribution.filter((item) => item.criticality === key),
    }))
    .map((group) => ({
      ...group,
      count: group.counts.reduce((total, item) => total + item.count, 0),
    }))
    .filter(({ count }) => count > 0);
  const statuses = statusOrder
    .map((key) => ({
      key,
      count: distribution.reduce(
        (total, item) => total + (item.status === key ? item.count : 0),
        0,
      ),
    }))
    .filter(({ count }) => count > 0);
  // A small result should not reserve space for statuses it does not contain.
  const height = Math.max(
    120,
    Math.max(groups.length, statuses.length) * 48 + 24,
  );
  // Leave room for readable two-line labels even for a one-finding node.
  const total = distribution.reduce((sum, item) => sum + item.count, 0);
  const largestNode = Math.max(
    0,
    ...groups.map(({ count }) => count),
    ...statuses.map(({ count }) => count),
  );
  const unit = total > 0 ? Math.min(96 / total, 40 / largestNode) : 0;
  // Reserve the minimum width in the nodes too, so small flows do not overlap.
  const thicknesses = groups.map(({ counts }) =>
    statuses.map(({ key: status }) => {
      const count = counts.reduce(
        (sum, item) => sum + (item.status === status ? item.count : 0),
        0,
      );
      return count > 0 ? Math.max(2, count * unit) : 0;
    }),
  );
  const severityHeights = thicknesses.map((row) =>
    row.reduce((sum, thickness) => sum + thickness, 0),
  );
  const statusHeights = statuses.map((_, index) =>
    thicknesses.reduce((sum, row) => sum + row[index], 0),
  );
  const totalHeight = severityHeights.reduce((sum, value) => sum + value, 0);
  const root: SankeyNode = {
    key: "findings",
    label: labels.root,
    count: total,
    x: 0,
    y: (height - totalHeight) / 2,
    height: totalHeight,
    color: "var(--df-chart-neutral)",
  };
  function makeNode(
    key: string,
    label: string,
    count: number,
    nodeHeight: number,
    x: number,
    index: number,
    length: number,
    color: string,
  ): SankeyNode {
    const center =
      length === 1 ? height / 2 : 28 + (index * (height - 56)) / (length - 1);
    return {
      key,
      label,
      count,
      x,
      y: center - nodeHeight / 2,
      height: nodeHeight,
      color,
    };
  }
  const severityNodes = groups.map(({ key, label, count }, index) =>
    makeNode(
      key,
      label,
      count,
      severityHeights[index],
      50,
      index,
      groups.length,
      key === "critical"
        ? "var(--df-chart-red)"
        : key === "high"
          ? "var(--df-chart-orange)"
          : key === "medium"
            ? "var(--df-chart-yellow)"
            : key === "low"
              ? "var(--df-chart-blue)"
              : "var(--df-chart-neutral)",
    ),
  );
  const statusNodes = statuses.map(({ key, count }, index) =>
    makeNode(
      key,
      labels.status(key),
      count,
      statusHeights[index],
      // All outcomes end at the plot's right edge, even with one status.
      100,
      index,
      statuses.length,
      key === "fixed"
        ? "var(--df-chart-green)"
        : key === "in_progress"
          ? "var(--df-chart-blue)"
          : "var(--df-chart-neutral)",
    ),
  );
  const bands: Array<{
    key: string;
    clipPath: string;
    fromColor: string;
    toColor: string;
  }> = [];
  const targetOffsets = statusNodes.map(() => 0);
  let rootOffset = 0;
  groups.forEach(({ key }, index) => {
    const source = severityNodes[index];
    bands.push({
      key,
      clipPath: ribbon(
        root,
        source,
        root.y + rootOffset,
        source.y,
        source.height,
        height,
      ),
      fromColor: root.color,
      toColor: source.color,
    });
    rootOffset += source.height;
    let sourceOffset = 0;
    statuses.forEach(({ key: status }, targetIndex) => {
      const thickness = thicknesses[index][targetIndex];
      if (!thickness) return;
      const target = statusNodes[targetIndex];
      bands.push({
        key: `${key}:${status}`,
        clipPath: ribbon(
          source,
          target,
          source.y + sourceOffset,
          target.y + targetOffsets[targetIndex],
          thickness,
          height,
        ),
        fromColor: source.color,
        toColor: target.color,
      });
      sourceOffset += thickness;
      targetOffsets[targetIndex] += thickness;
    });
  });
  return { groups, statuses, height, root, severityNodes, statusNodes, bands };
}
