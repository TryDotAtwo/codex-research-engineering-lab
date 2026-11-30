import {
  useId,
  useLayoutEffect,
  useRef,
  type RefObject,
} from "react";
import { FirstScanCodeOrbit } from "./first-scan-code-orbit";
import "./first-scan-horizon.css";

const rim = "M -40 178 Q 400 -16 840 178";
const regionCenters = [140, 400, 660];
const rimHeight = (x: number) => 81 + 97 * ((x - 400) / 440) ** 2;
const rimAngle = (x: number) =>
  (Math.atan((194 * (x - 400)) / 440 ** 2) * 180) / Math.PI;

function smoothStep(start: number, end: number, value: number) {
  const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

// The light travels for nine seconds and rests for five. A held choice can
// draw it out during either part of the cycle.
function animateBacklight(
  svg: SVGSVGElement,
  light: SVGEllipseElement,
  motion: MediaQueryList,
  signal: AbortSignal,
) {
  const origins = [348, 440, 392];
  let elapsed = motion.matches ? 5.4 : 0;
  let x = origins[0] - 34;
  let targetX: number | null = null;
  let emphasis = 0;
  let visible = true;
  let frame = 0;
  let lastTime: number | null = null;

  function paint(dt: number) {
    const phase = Math.min(1, (elapsed % 14) / 9);
    const origin = origins[Math.floor(elapsed / 14) % origins.length];
    const drift = origin - 56 + 112 * smoothStep(0, 1, phase);
    const active = targetX !== null;
    x +=
      ((targetX ?? drift) - x) * (1 - Math.exp(-dt / (active ? 0.33 : 1.05)));
    emphasis +=
      (Number(active) - emphasis) * (1 - Math.exp(-dt / (active ? 0.43 : 0.9)));
    const ambient =
      0.9 * smoothStep(0, 0.28, phase) * (1 - smoothStep(0.54, 1, phase));
    const strength = ambient + (1 - ambient) * emphasis;
    light.setAttribute("fill-opacity", strength.toFixed(4));
    if (strength < 0.0001) return;
    const spread =
      Math.sin(Math.PI * phase) * (1 - 0.8 * emphasis) + 0.67 * emphasis;
    light.setAttribute("rx", (124 + 31 * spread).toFixed(2));
    light.setAttribute("ry", (31 + 17 * spread).toFixed(2));
    light.setAttribute(
      "transform",
      `translate(${x.toFixed(2)} ${(rimHeight(x) + 5).toFixed(2)}) rotate(${rimAngle(x).toFixed(2)})`,
    );
  }

  function tick(now: number) {
    const dt = lastTime === null ? 0 : Math.min(0.12, (now - lastTime) / 1000);
    lastTime = now;
    elapsed += dt;
    paint(dt);
    frame = requestAnimationFrame(tick);
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    lastTime = null;
  }

  function schedule() {
    if (signal.aborted) return;
    if (!visible || document.hidden || motion.matches) {
      stop();
      if (motion.matches) paint(Infinity);
    } else if (!frame) {
      frame = requestAnimationFrame(tick);
    }
  }

  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    schedule();
  });
  visibility.observe(svg);
  document.addEventListener("visibilitychange", schedule, { signal });
  motion.addEventListener("change", schedule, { signal });
  signal.addEventListener("abort", () => {
    stop();
    visibility.disconnect();
  });
  schedule();
  return (nextX: number | null) => {
    targetX = nextX;
    if (motion.matches) paint(Infinity);
  };
}
// The three washes have different crests, but each extends below its own
// patch of the rim. The sun's surface masks their bases as they open upward.
const coronalRegions = [
  {
    wash: "M -114 12 C -91 6 -71 -15 -49 -26 C -26 -38 -17 -16 7 -15 C 40 -14 71 2 111 8 L 111 16 H -114 Z",
    strand: "M -28 1 Q -33 -7 -46 -11",
    loops: {
      x: 46,
      paths: [
        "M 0 8 C -4 0 -6 -25 9 -29 C 27 -36 24 -9 59 8",
        "M 4 9 C 1 0 -2 -22 11 -26 C 27 -31 30 -7 63 9",
        "M 11 8 C 10 0 6 -15 18 -20 C 30 -24 34 -3 51 7",
      ],
    },
  },
  {
    wash: "M -104 12 C -74 5 -44 -9 -24 -29 C -10 -47 11 -38 25 -22 C 43 -8 71 -5 106 8 L 106 16 H -104 Z",
    strand: "M -14 1 C -16 -8 -13 -15 -6 -17",
    loops: null,
  },
  {
    wash: "M -119 12 C -87 3 -65 -8 -38 -13 C -7 -15 10 -29 35 -28 C 60 -27 81 -4 118 8 L 118 16 H -119 Z",
    strand: "M 10 0 Q 24 -9 41 -9",
    loops: {
      x: -114,
      paths: [
        "M 0 8 C 14 0 26 -19 51 -20 C 75 -23 78 -4 96 8",
        "M 9 9 C 23 2 35 -15 53 -17 C 75 -21 81 -4 99 8",
        "M 27 8 C 43 2 48 -10 66 -11 C 85 -13 93 -1 102 8",
      ],
    },
  },
] as const;

type Aim = {
  card: HTMLElement;
  clientX: number | null;
  pointerId: number | null;
};

export function FirstScanHorizon({
  choices,
  interactive = false,
  reviewSelectionCount = 0,
}: {
  choices?: RefObject<HTMLDivElement | null>;
  interactive?: boolean;
  reviewSelectionCount?: number;
}) {
  const id = useId();
  const sun = useRef<SVGSVGElement>(null);
  const activeCard = useRef<{ left: number; right: number } | null>(null);
  useLayoutEffect(() => {
    const svg = sun.current;
    const row = choices?.current;
    if (!svg) return;
    const marks = svg.querySelectorAll<SVGTextElement>(
      ".df-welcome-code-orbit",
    );
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const events = new AbortController();
    const options = { signal: events.signal };
    let aim: Aim | null = null;
    const light = svg.querySelector<SVGEllipseElement>(".df-welcome-backlight");
    const steer = light && animateBacklight(svg, light, motion, events.signal);

    // The available cards can change with workspace permissions. Project the actual
    // card into the SVG instead of assigning fixed regions to individual actions.
    function target() {
      if (!aim?.card.isConnected) return null;
      const matrix = svg?.getScreenCTM();
      const bounds = aim.card.getBoundingClientRect();
      if (!matrix || matrix.a <= 0 || !bounds.width) return null;
      return {
        left: (bounds.left - matrix.e) / matrix.a,
        right: (bounds.right - matrix.e) / matrix.a,
        center:
          ((aim.clientX ?? bounds.left + bounds.width / 2) - matrix.e) /
          matrix.a,
      };
    }

    function updateStaticInk() {
      const card = motion.matches ? target() : null;
      for (const mark of marks) {
        const x = mark.x.baseVal.getItem(0).value;
        mark.toggleAttribute(
          "data-lit",
          !!card && x >= card.left && x <= card.right,
        );
      }
    }

    function aimBacklight() {
      const card = target();
      activeCard.current = card;
      if (!steer) return;
      if (!card) {
        steer(null);
        return;
      }
      const middle = (card.left + card.right) / 2;
      const fraction = Math.max(
        -0.5,
        Math.min(0.5, (card.center - middle) / (card.right - card.left)),
      );
      steer(middle + (motion.matches ? 0 : 38 * fraction));
    }

    function point(next: Aim | null) {
      const changed = aim?.card !== next?.card;
      aim = next;
      if (changed || !motion.matches) aimBacklight();
      if (changed && motion.matches) updateStaticInk();
    }

    function pointer(event: PointerEvent) {
      if (!event.isPrimary || (event.pointerType !== "mouse" && !event.buttons))
        return;
      const card =
        event.target instanceof Element
          ? event.target.closest<HTMLElement>(".df-first-scan-card")
          : null;
      point(
        card
          ? { card, clientX: event.clientX, pointerId: event.pointerId }
          : null,
      );
    }

    function release(event: PointerEvent) {
      if (
        aim?.pointerId === event.pointerId &&
        (event.type === "pointerleave" ||
          event.type === "pointercancel" ||
          event.pointerType !== "mouse")
      )
        point(null);
    }

    if (interactive && row) {
      row.addEventListener("pointerover", pointer, options);
      row.addEventListener("pointermove", pointer, options);
      row.addEventListener("pointerdown", pointer, options);
      row.addEventListener("pointerleave", release, options);
      row.addEventListener("pointerup", release, options);
      row.addEventListener("pointercancel", release, options);
      row.addEventListener("lostpointercapture", release, options);
      row.addEventListener(
        "focusin",
        (event) => {
          if (
            event.target instanceof HTMLElement &&
            event.target.matches(".df-first-scan-card:focus-visible")
          ) {
            point({ card: event.target, clientX: null, pointerId: null });
          }
        },
        options,
      );
      row.addEventListener(
        "focusout",
        (event) => {
          if (aim?.pointerId === null && event.target === aim.card) point(null);
        },
        options,
      );
    }

    const observer = new ResizeObserver(() => {
      aimBacklight();
      if (motion.matches) updateStaticInk();
    });
    observer.observe(svg);
    if (row) observer.observe(row);
    motion.addEventListener(
      "change",
      () => {
        aimBacklight();
        updateStaticInk();
      },
      options,
    );
    updateStaticInk();
    return () => {
      activeCard.current = null;
      events.abort();
      observer.disconnect();
    };
  }, [choices, interactive]);

  return (
    <svg
      ref={sun}
      className="df-welcome-sun"
      data-interactive={interactive || undefined}
      viewBox="0 0 800 180"
      aria-hidden="true"
      width="800"
      height="180"
      focusable="false"
    >
      <defs>
        {interactive && (
          <>
            <radialGradient id={`${id}-backlight`}>
              <stop stopColor="var(--sun-backlight)" />
              <stop
                offset=".3"
                stopColor="var(--sun-backlight)"
                stopOpacity=".83"
              />
              <stop
                offset=".65"
                stopColor="var(--sun-backlight)"
                stopOpacity=".28"
              />
              <stop
                offset="1"
                stopColor="var(--sun-backlight)"
                stopOpacity="0"
              />
            </radialGradient>
            <clipPath id={`${id}-sky`}>
              <path d={rim + " V -90 H -40 Z"} transform="translate(0 -2.3)" />
            </clipPath>
            <filter
              id={`${id}-feather`}
              filterUnits="userSpaceOnUse"
              x="-40"
              y="-90"
              width="880"
              height="300"
            >
              <feGaussianBlur stdDeviation="3" />
            </filter>
            <mask
              id={`${id}-sky-falloff`}
              maskUnits="userSpaceOnUse"
              x="0"
              y="0"
              width="800"
              height="180"
            >
              <path
                d={rim + " V -90 H -40 Z"}
                transform="translate(0 -8)"
                fill="white"
                filter={`url(#${id}-feather)`}
              />
            </mask>
          </>
        )}
        <filter
          id={`${id}-halo`}
          filterUnits="userSpaceOnUse"
          x="-160"
          y="-100"
          width="1120"
          height="430"
        >
          <feGaussianBlur stdDeviation="23" />
        </filter>
        <filter
          id={`${id}-rim-light`}
          filterUnits="userSpaceOnUse"
          x="-100"
          y="-25"
          width="1000"
          height="320"
        >
          <feGaussianBlur stdDeviation="7" />
        </filter>
        <linearGradient
          id={`${id}-surface`}
          gradientUnits="userSpaceOnUse"
          x1="0"
          x2="0"
          y1="81"
          y2="178"
        >
          <stop stopColor="var(--sun-surface-edge)" />
          <stop offset=".8" stopColor="var(--color-surface)" />
        </linearGradient>
        <linearGradient
          id={`${id}-sunlight`}
          gradientUnits="userSpaceOnUse"
          x1="0"
          x2="0"
          y1="6"
          y2="-42"
        >
          <stop stopColor="#f2c392" stopOpacity=".82" />
          <stop offset=".42" stopColor="#f3c599" stopOpacity=".56" />
          <stop offset="1" stopColor="#f7d3b2" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={`${id}-rim-warmth`}>
          <stop stopColor="#ffddb1" stopOpacity=".86" />
          <stop offset="1" stopColor="#f1bd8a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}-loop-pulse`}>
          <stop stopColor="white" />
          <stop offset=".45" stopColor="white" stopOpacity=".62" />
          <stop offset=".78" stopColor="white" stopOpacity=".16" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </radialGradient>
        <filter
          id={`${id}-sunlight-soften`}
          filterUnits="userSpaceOnUse"
          x="-152"
          y="-64"
          width="304"
          height="100"
        >
          <feGaussianBlur stdDeviation="6" />
        </filter>
      </defs>

      <g className="df-welcome-horizon-sun">
        {interactive && (
          <g clipPath={`url(#${id}-sky)`} mask={`url(#${id}-sky-falloff)`}>
            <ellipse
              className="df-welcome-backlight"
              rx="145"
              ry="43"
              fillOpacity="0"
              fill={`url(#${id}-backlight)`}
            />
          </g>
        )}
        <g className="df-welcome-horizon-light" fill="none">
          <path
            className="df-welcome-horizon-halo"
            d={rim}
            stroke="var(--sun-halo)"
            strokeWidth="52"
            opacity=".62"
            filter={`url(#${id}-halo)`}
          />
          <path
            className="df-welcome-horizon-rim-light"
            d={rim}
            stroke="var(--sun-light)"
            strokeWidth="16"
            opacity=".74"
            filter={`url(#${id}-rim-light)`}
          />
        </g>
        <g className="df-welcome-corona">
          {coronalRegions.map(({ wash, strand, loops }, index) => {
            const x = regionCenters[index];
            const loopId = `${id}-loops-${index}`;
            return (
              <g
                key={x}
                transform={`translate(${x} ${rimHeight(x)}) rotate(${rimAngle(x)})`}
              >
                <g className="df-welcome-corona-site" data-region={index + 1}>
                  {loops && (
                    <g
                      className="df-welcome-flank-rays"
                      transform={`translate(${loops.x} 0)`}
                    >
                      <defs>
                        <g id={loopId}>
                          {loops.paths.map((d, i) => (
                            <path key={d} d={d} opacity={1 - i * 0.26} />
                          ))}
                        </g>
                        <mask
                          id={`${loopId}-light`}
                          maskUnits="userSpaceOnUse"
                          x="-20"
                          y="-52"
                          width="152"
                          height="76"
                        >
                          <ellipse
                            className="df-welcome-loop-pulse"
                            style={{ offsetPath: `path("${loops.paths[0]}")` }}
                            rx="22"
                            ry="15"
                            fill={`url(#${id}-loop-pulse)`}
                          />
                        </mask>
                      </defs>
                      <g
                        fill="none"
                        stroke="var(--sun-backlight)"
                        strokeLinecap="round"
                        mask={`url(#${loopId}-light)`}
                      >
                        <use
                          href={`#${loopId}`}
                          strokeWidth="10"
                          opacity=".76"
                          filter={`url(#${id}-sunlight-soften)`}
                        />
                        <use
                          href={`#${loopId}`}
                          className="df-welcome-loop-threads"
                          strokeWidth="3"
                        />
                      </g>
                    </g>
                  )}
                  <ellipse
                    className="df-welcome-corona-foot"
                    cy="4"
                    rx="90"
                    ry="13"
                    fill={`url(#${id}-rim-warmth)`}
                  />
                  <g className="df-welcome-corona-rise">
                    <path
                      className="df-welcome-corona-wash"
                      d={wash}
                      fill={`url(#${id}-sunlight)`}
                      filter={`url(#${id}-sunlight-soften)`}
                    />
                    <path
                      d={strand}
                      fill="none"
                      stroke="#c69b76"
                      strokeOpacity=".26"
                      strokeWidth=".65"
                      strokeLinecap="round"
                    />
                  </g>
                </g>
              </g>
            );
          })}
        </g>
        <path d={rim + " V 210 H -40 Z"} fill={`url(#${id}-surface)`} />
        <path
          d={rim}
          fill="none"
          stroke="var(--sun-rim)"
          strokeOpacity=".66"
          strokeWidth=".85"
        />
        <FirstScanCodeOrbit
          interactive={interactive}
          heightAt={rimHeight}
          activeCard={activeCard}
          reviewSelectionCount={reviewSelectionCount}
        />
      </g>
    </svg>
  );
}
