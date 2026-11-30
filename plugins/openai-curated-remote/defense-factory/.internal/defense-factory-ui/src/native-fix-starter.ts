import { autoUpdate } from "@floating-ui/react-dom";
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";

type Slot = { x: number; y: number; width: number; height: number };
type Starter = {
  findingId: string;
  requestId: string;
  slot: Slot | null;
  locate?: string;
  displayed?: boolean;
  error?: boolean;
  focus?: boolean;
  returnFocus?: "next" | "previous";
};
type WidgetState = Record<string, unknown> & { fixStarter?: Starter };
type WidgetHost = {
  widgetState?: WidgetState | null;
  setWidgetState(
    update: (previous: WidgetState | null) => WidgetState,
  ): Promise<void>;
};

function host(): WidgetHost | undefined {
  return (window as Window & { openai?: WidgetHost }).openai;
}

function subscribe(notify: () => void) {
  window.addEventListener("openai:set_globals", notify);
  return () => window.removeEventListener("openai:set_globals", notify);
}

function write(expectedRequestId: string | undefined, starter?: Starter) {
  const bridge = host();
  if (!bridge?.setWidgetState) return;
  void bridge
    .setWidgetState((previous) => {
      if (previous?.fixStarter?.requestId !== expectedRequestId)
        return previous ?? {};
      if (starter) return { ...previous, fixStarter: starter };
      const { fixStarter: _starter, ...rest } = previous ?? {};
      return rest;
    })
    .catch(() => {});
}

function visibleSlot(button: HTMLButtonElement): Slot | null {
  const { x, y, width, height } = button.getBoundingClientRect();
  if (document.hidden || !width || !height || button.closest("[inert]"))
    return null;
  const visible = [
    [0.5, 0.5],
    [0.1, 0.5],
    [0.9, 0.5],
    [0.5, 0.1],
    [0.5, 0.9],
  ].every(([dx, dy]) =>
    button.contains(document.elementFromPoint(x + width * dx, y + height * dy)),
  );
  return visible ? { x, y, width, height } : null;
}

function sameSlot(a: Slot | null, b: Slot | null) {
  return (
    a?.x === b?.x &&
    a?.y === b?.y &&
    a?.width === b?.width &&
    a?.height === b?.height
  );
}

function focusNeighbor(
  button: HTMLButtonElement,
  direction: "next" | "previous",
) {
  const toolbar = button.closest(".df-finding-detail-toolbar");
  const controls = Array.from(
    toolbar?.querySelectorAll<HTMLElement>("button, a[href], [tabindex]") ?? [],
  ).filter(
    (el) =>
      el.tabIndex >= 0 && !el.matches(":disabled") && el.checkVisibility(),
  );
  const index = controls.indexOf(button);
  if (index !== -1) controls[index + (direction === "next" ? 1 : -1)]?.focus();
}

/** Expose the primary button's position. Only the browser's own button can submit a native turn. */
export function useNativeFixStarter(findingId: string | undefined) {
  const ref = useRef<HTMLButtonElement>(null);
  const [requestId] = useState(() => crypto.randomUUID());
  const status = useSyncExternalStore(
    subscribe,
    () => {
      const offer = host()?.widgetState?.fixStarter;
      return findingId &&
        offer?.requestId === requestId &&
        offer.displayed &&
        offer.slot
        ? offer.error
          ? "error"
          : "displayed"
        : null;
    },
    () => null,
  );

  useLayoutEffect(() => {
    const button = ref.current;
    if (!findingId || !button?.parentElement) return;
    let queued = 0;
    let lastLocate: string | undefined;
    let wasDisplayed = false;
    const sync = () => {
      queued = 0;
      const bridge = host();
      if (!bridge?.setWidgetState) return;
      const candidate = bridge.widgetState?.fixStarter;
      const offer = candidate?.requestId === requestId ? candidate : undefined;
      if (
        offer?.locate &&
        offer.locate !== lastLocate &&
        /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(offer.locate)
      ) {
        lastLocate = offer.locate;
        window.top?.postMessage(
          { type: "csc/fix-starter-frame", requestId, locate: lastLocate },
          "*",
        );
      }
      const slot = visibleSlot(button);
      const needsFocus =
        !wasDisplayed &&
        offer?.displayed &&
        button === document.activeElement &&
        document.hasFocus();
      wasDisplayed = offer?.displayed === true;
      if (offer?.returnFocus) {
        focusNeighbor(button, offer.returnFocus);
        write(requestId, {
          ...offer,
          slot,
          returnFocus: undefined,
          focus: false,
        });
      } else if (needsFocus || !offer || !sameSlot(slot, offer.slot)) {
        write(candidate?.requestId, {
          ...offer,
          findingId,
          requestId,
          slot,
          ...(needsFocus && { focus: true }),
        });
      }
    };
    function schedule() {
      if (!queued) queued = requestAnimationFrame(sync);
    }
    const stopLayout = autoUpdate(button, button.parentElement, schedule);
    const overlays = new MutationObserver(schedule);
    overlays.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["open", "hidden", "inert", "data-state"],
    });
    const stopGlobals = subscribe(schedule);
    document.addEventListener("visibilitychange", schedule);
    return () => {
      stopLayout();
      stopGlobals();
      overlays.disconnect();
      document.removeEventListener("visibilitychange", schedule);
      cancelAnimationFrame(queued);
      if (host()?.widgetState?.fixStarter?.requestId === requestId)
        write(requestId);
    };
  }, [findingId, requestId]);

  function onFocus() {
    const offer = host()?.widgetState?.fixStarter;
    if (offer?.requestId === requestId && offer.displayed && !offer.focus)
      write(requestId, { ...offer, focus: true });
  }
  return { ref, status, onFocus };
}
