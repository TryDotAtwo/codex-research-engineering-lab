import { useLayoutEffect, useRef } from "react";
import type { Location, NavigateFunction } from "react-router";

type ScrollPosition = { left: number; top: number };

type ScrollLocation = Pick<Location, "key" | "pathname" | "search" | "state">;

// A same-page disclosure change can replace route state without starting a
// new scroll position. Links carry this entry back only to its original URL.
export function workbenchScrollEntry(location: ScrollLocation) {
  const path = location.pathname + location.search;
  const saved = location.state?.workbenchScrollEntry;
  return {
    path,
    key:
      saved?.path === path && typeof saved.key === "string"
        ? saved.key
        : location.key,
  };
}

export function replaceWorkbenchState(
  location: Location,
  navigate: NavigateFunction,
  updates: Record<string, unknown>,
) {
  void navigate(
    {
      pathname: location.pathname,
      search: location.search,
      hash: location.hash,
    },
    {
      replace: true,
      state: {
        ...location.state,
        ...updates,
        workbenchScrollEntry: workbenchScrollEntry(location),
      },
    },
  );
}

export function useWorkbenchScrollRestoration(location: ScrollLocation) {
  const contentRef = useRef<HTMLElement>(null);
  const positions = useRef(new Map<string, ScrollPosition>());
  // Fresh navigation starts at the top; Back/Forward restores that history
  // entry. Keying by URL also restores stale offsets when switching tabs.
  const { key } = workbenchScrollEntry(location);

  useLayoutEffect(() => {
    const content = contentRef.current;
    if (!content) return;

    const target = positions.current.get(key) ?? { left: 0, top: 0 };
    let position = target;
    let restoring = true;
    const observer = new ResizeObserver(() => restore());

    function restore() {
      window.scrollTo({ ...target, behavior: "instant" });
      if (
        Math.abs(window.scrollY - target.top) < 1 &&
        Math.abs(window.scrollX - target.left) < 1
      ) {
        restoring = false;
        observer.disconnect();
      }
    }

    function remember() {
      if (!restoring) {
        position = { left: window.scrollX, top: window.scrollY };
      }
    }

    function cancelRestoration() {
      restoring = false;
      observer.disconnect();
      remember();
    }

    // A returning list may still be loading and too short to reach its saved
    // position. Retry as content grows, unless the user starts interacting.
    observer.observe(content);
    restore();
    window.addEventListener("scroll", remember, { passive: true });
    window.addEventListener("wheel", cancelRestoration, { passive: true });
    window.addEventListener("touchstart", cancelRestoration, { passive: true });
    window.addEventListener("pointerdown", cancelRestoration);
    window.addEventListener("keydown", cancelRestoration);

    return () => {
      // Use the last recorded position: unmounting a long page can already
      // clamp window.scrollY before this cleanup runs.
      positions.current.delete(key);
      positions.current.set(key, position);
      if (positions.current.size > 100) {
        const oldest = positions.current.keys().next().value;
        if (oldest !== undefined) positions.current.delete(oldest);
      }
      observer.disconnect();
      window.removeEventListener("scroll", remember);
      window.removeEventListener("wheel", cancelRestoration);
      window.removeEventListener("touchstart", cancelRestoration);
      window.removeEventListener("pointerdown", cancelRestoration);
      window.removeEventListener("keydown", cancelRestoration);
    };
  }, [key]);

  return contentRef;
}
