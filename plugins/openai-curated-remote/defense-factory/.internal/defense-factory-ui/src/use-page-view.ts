import { useEffect, useRef } from "react";
import { useLocation } from "react-router";
import { useCloud } from "./app-context";
import { onboardingAttempt, type PageViewData } from "./analytics";
import { logSecurityEvent } from "./client";

/** Loaded metadata and query refreshes do not start a new visit. */
export function usePageView(data: PageViewData | null, visitKey: string) {
  const cloud = useCloud();
  const location = useLocation();
  const key = JSON.stringify([
    location.pathname,
    visitKey,
    cloud.accountId,
    cloud.identity?.userId,
  ]);
  const visit = useRef({ key, logged: false });
  useEffect(() => {
    if (visit.current.key !== key) visit.current = { key, logged: false };
    if (!data || visit.current.logged) return;
    visit.current.logged = true;
    logSecurityEvent({
      name: "CodexSecurityPageViewed",
      data: { ...data, onboardingAttemptId: onboardingAttempt(cloud)?.id },
    });
  }, [key, data, cloud]);
}
