import { documentScanLight20 } from "@oai/icons/document-scan-light-20";
import { pluginLight20 } from "@oai/icons/plugin-light-20";
import { branchLight20 } from "@oai/icons/branch-light-20";
import { arrowUturnLeftLight16 } from "@oai/icons/arrow-uturn-left-light-16";
import { arrowRotateCounterclockwiseLight16 } from "@oai/icons/arrow-rotate-counterclockwise-light-16";
import { chevronDownSmLight16 } from "@oai/icons/chevron-down-sm-light-16";
import { chevronDownMdRegular16 } from "@oai/icons/chevron-down-md-regular-16";
import { sidebarLight16 } from "@oai/icons/sidebar-light-16";
import { rectangleViewSplitRegular16 } from "@oai/icons/rectangle-view-split-regular-16";
import { pullRequestOpenBadgePlusLight16 } from "@oai/icons/pull-request-open-badge-plus-light-16";
import { playLight20 } from "@oai/icons/play-light-20";
import { chevronRightSmLight16 } from "@oai/icons/chevron-right-sm-light-16";
import { chevronLeftSmLight16 } from "@oai/icons/chevron-left-sm-light-16";
import { chevronRightMdRegular16 } from "@oai/icons/chevron-right-md-regular-16";
import { chevronLeftMdRegular16 } from "@oai/icons/chevron-left-md-regular-16";
import { gearLight16 } from "@oai/icons/gear-light-16";
import { githubLogoRegular24 } from "@oai/icons/github-logo-regular-24";
import { squareAndArrowUpRightLight16 } from "@oai/icons/square-and-arrow-up-right-light-16";
import { arrowDownOpenBaseLight20 } from "@oai/icons/arrow-down-open-base-light-20";
import { arrowDownLineHorizontalLight16 } from "@oai/icons/arrow-down-line-horizontal-light-16";
import { xmarkMdLight16 } from "@oai/icons/xmark-md-light-16";
import { xmarkMdLight20 } from "@oai/icons/xmark-md-light-20";
import { githubLogoBold16 } from "@oai/icons/github-logo-bold-16";
import { personLight16 } from "@oai/icons/person-light-16";
import { cloudLight16 } from "@oai/icons/cloud-light-16";
import { branchLight16 } from "@oai/icons/branch-light-16";
import { documentLight20 } from "@oai/icons/document-light-20";
import { folderLight20 } from "@oai/icons/folder-light-20";
import { folderLight16 } from "@oai/icons/folder-light-16";
import { creditsLight24 } from "@oai/icons/credits-light-24";
import { codeRegular16 } from "@oai/icons/code-regular-16";
import { listBulletpointRegular20 } from "@oai/icons/list-bulletpoint-regular-20";

import { laptopConnectorLight16 } from "@oai/icons/laptop-connector-light-16";
import { plusLgRegular20 } from "@oai/icons/plus-lg-regular-20";
import { plusSmLight16 } from "@oai/icons/plus-sm-light-16";
import { plusMdRegular20 } from "@oai/icons/plus-md-regular-20";
import { circleInfoLight24 } from "@oai/icons/circle-info-light-24";

import { sparklesRegular20 } from "@oai/icons/sparkles-regular-20";

const icons = {
  documentScan: documentScanLight20,
  plugin: pluginLight20,
  welcomeBranch: branchLight20,
  sparkles: sparklesRegular20,
  environment: laptopConnectorLight16,
  plus: plusSmLight16,
  newScan: plusMdRegular20,
  info: circleInfoLight24,
  plusLarge: plusLgRegular20,
  refresh: arrowRotateCounterclockwiseLight16,
  undo: arrowUturnLeftLight16,
  chevronDown: chevronDownSmLight16,
  chevronDownMd: chevronDownMdRegular16,
  createPr: pullRequestOpenBadgePlusLight16,
  sidebar: sidebarLight16,
  splitView: rectangleViewSplitRegular16,
  play: playLight20,
  back: chevronLeftSmLight16,
  forward: chevronRightSmLight16,
  nextCard: chevronRightMdRegular16,
  previousCard: chevronLeftMdRegular16,
  settings: gearLight16,
  github: githubLogoRegular24,
  externalLink: squareAndArrowUpRightLight16,
  download: arrowDownLineHorizontalLight16,
  import: arrowDownOpenBaseLight20,
  close: xmarkMdLight16,
  closePanel: xmarkMdLight20,
  githubSmall: githubLogoBold16,
  user: personLight16,
  cloud: cloudLight16,
  branch: branchLight16,
  document: documentLight20,
  folder: folderLight20,
  folderSmall: folderLight16,
  credits: creditsLight24,
  code: codeRegular16,
  findings: listBulletpointRegular20,
};

// Same artwork as codex/codex-apps/webview/src/icons/daybreak.svg, kept
// plugin-local so this resource does not depend on the desktop application.
export function WorkbenchDaybreakIcon({ size = 20 }: { size?: number } = {}) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      className="df-daybreak-icon shrink-0"
    >
      <path
        d="M17.4811 9.64068C17.817 9.50499 18.2007 9.6691 18.3366 10.0049C18.4719 10.3407 18.309 10.7226 17.9733 10.8585L16.4294 11.4835C16.0934 11.6194 15.7099 11.4571 15.5739 11.1211C15.4384 10.7853 15.6005 10.4016 15.9362 10.2657L17.4811 9.64068ZM1.72819 9.8692C1.86961 9.53549 2.25581 9.37914 2.58952 9.52056L4.1237 10.171C4.45703 10.3125 4.61262 10.6978 4.47135 11.0313C4.32985 11.3647 3.94456 11.5212 3.611 11.3799L2.07682 10.7305C1.7433 10.5892 1.58717 10.2028 1.72819 9.8692ZM12.6481 5.45025C12.7895 5.11668 13.1748 4.96039 13.5085 5.10162C13.8418 5.2431 13.9982 5.62845 13.8571 5.96197L13.2067 7.49713C13.0652 7.83032 12.6798 7.98582 12.3464 7.84478C12.0126 7.70336 11.8563 7.31716 11.9977 6.98345L12.6481 5.45025ZM6.6276 5.04791C6.96346 4.91198 7.34698 5.07448 7.48307 5.41021L8.10807 6.95513C8.24403 7.29108 8.0817 7.67462 7.74577 7.8106C7.40987 7.94654 7.02634 7.78412 6.8903 7.4483L6.2653 5.90338C6.12938 5.56743 6.29167 5.18387 6.6276 5.04791Z"
        fill="currentColor"
      />
      <path
        d="M10.001 10.255C12.4161 10.2558 14.3745 12.2149 14.375 14.63H5.625C5.62553 12.2144 7.58523 10.255 10.001 10.255Z"
        fill="currentColor"
      />
      <rect
        x="1.875"
        y="14.005"
        width="16.25"
        height="1.25"
        rx="0.625"
        fill="currentColor"
      />
    </svg>
  );
}

/** Decorative controls keep the same artwork without the host's icon renderer. */
export function WorkbenchIcon({ name }: { name: keyof typeof icons }) {
  const icon = icons[name];
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={icon.canvas.width}
      height={icon.canvas.height}
      viewBox={icon.canvas.viewBox}
      fill="currentColor"
      style={{
        width: icon.canvas.width,
        height: icon.canvas.height,
        flexShrink: 0,
      }}
      // Only these static @oai/icons presets supply SVG markup.
      dangerouslySetInnerHTML={{ __html: icon.body }}
    />
  );
}
