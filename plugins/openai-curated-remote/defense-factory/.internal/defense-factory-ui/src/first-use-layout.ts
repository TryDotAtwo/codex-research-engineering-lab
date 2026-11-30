import { DEFENSE_FACTORY_ONBOARDING_MIN_SIZE } from "@oai/first-party-plugin-bridge/defense-factory";

const minWidth = `(min-width: ${DEFENSE_FACTORY_ONBOARDING_MIN_SIZE}px)`;
const minHeight = `(min-height: ${DEFENSE_FACTORY_ONBOARDING_MIN_SIZE}px)`;

export const LEGACY_ONBOARDING_DESKTOP_MEDIA = `${minWidth} and ${minHeight}`;

// Short desktop windows can scroll through Welcome. Keep the compact flow
// on touch phones whose landscape width also crosses the desktop breakpoint.
export const WELCOME_DESKTOP_MEDIA =
  `${LEGACY_ONBOARDING_DESKTOP_MEDIA}, ${minWidth} and (pointer: fine)`;
