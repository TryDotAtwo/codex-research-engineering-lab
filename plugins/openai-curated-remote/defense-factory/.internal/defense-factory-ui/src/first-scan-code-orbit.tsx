import {
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type RefObject,
} from "react";
import {
  daybreakCells,
  daybreakGlyphs,
  fallbackPose,
  particleForCell,
} from "./first-scan-code-motion";

type CardRange = { left: number; right: number };
type Renderer = "sphere" | "fallback";
type OrbitStyle = CSSProperties & {
  "--flank-x"?: number;
  "--flank-y"?: number;
  "--symbol-stagger"?: string;
};
let renderer: Renderer | undefined;

// Software-rendered browsers see the CSS version of the public hero. Both
// versions can be painted as SVG in Welcome, using the original motion.
function codeRenderer(): Renderer {
  if (renderer) return renderer;
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", {
    failIfMajorPerformanceCaveat: true,
  });
  renderer = gl ? "sphere" : "fallback";
  if (gl) {
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    if (
      info &&
      /swiftshader|llvmpipe|software rasterizer/i.test(
        gl.getParameter(info.UNMASKED_RENDERER_WEBGL),
      )
    ) {
      renderer = "fallback";
    }
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
  return renderer;
}

// Preserve the public hero's orthographic camera. Only the projected limb
// is moved, so each character starts on the curve of the Welcome artwork.
function referenceScene() {
  const width = Math.min(window.innerWidth, 1400);
  const height = Math.min(540, Math.max(480, window.innerHeight * 0.66));
  const half = width / 2;
  const compact = width < 768;
  const drop = Math.max(
    1,
    height *
      (compact ? 0.72 : 0.76) *
      (1 - Math.sqrt(1 - (0.5 / (compact ? 1.05 : 0.74)) ** 2)),
  );
  return { width, height, radius: (half ** 2 + drop ** 2) / (2 * drop) };
}

function smoothstep(start: number, end: number, value: number) {
  const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

function spherePose(
  particle: ReturnType<typeof particleForCell>,
  originX: number,
  scene: ReturnType<typeof referenceScene>,
  seconds: number,
  still: boolean,
) {
  const turns = particle.phase + (still ? 0 : seconds / particle.duration);
  const progress = turns % 1;
  const angle = -0.022 + 0.227 * progress;
  const x = (originX - 0.5) * scene.width;
  const drift = x * 0.028 * progress;
  const limb = Math.sqrt(Math.max(1, scene.radius ** 2 - x ** 2));
  const ring = Math.sqrt(
    Math.max(1, (scene.radius + particle.lift) ** 2 - (x + drift) ** 2),
  );
  const opacity = still
    ? Math.max(0.22, 0.48 + 0.36 * Math.sin(2 * Math.PI * particle.phase))
    : smoothstep(0.035, 0.16, progress) *
      (1 - smoothstep(0.62, 0.96, progress)) *
      (0.84 + 0.16 * smoothstep(0.08, 0.24, progress));
  return {
    x: drift,
    y: limb - ring * Math.cos(angle),
    scale: particle.size * (0.74 + 0.82 * progress),
    opacity,
    glyphIndex:
      (particle.glyphIndex + Math.floor(turns)) % daybreakGlyphs.length,
    progress,
  };
}

function mix(from: string, to: string, amount: number) {
  return `color-mix(in srgb, ${from}, ${to} ${(amount * 100).toFixed(1)}%)`;
}

const tones = ["var(--sun-backlight)", "var(--sun-ink)", "var(--sun-rim)"];
function warmCrest(color: string, weight: number) {
  return weight > 0
    ? mix(color, "var(--sun-symbol-amber)", 0.55 * weight)
    : color;
}

function inkRamp(mode: Renderer, tone: number) {
  const crest = tones[2];
  const surface = "var(--sun-surface-edge)";
  return Array.from({ length: 65 }, (_, i) => {
    const p = i / 64;
    let color: string;
    if (mode === "fallback") {
      color =
        p < 0.56
          ? mix(crest, tones[0], Math.max(0, (p - 0.18) / 0.38))
          : mix(tones[0], surface, (p - 0.56) / 0.44);
    } else {
      color = mix(
        mix(crest, tones[tone], 0.18),
        mix(tones[1], surface, smoothstep(0.34, 0.94, p)),
        smoothstep(0.12, 0.88, p),
      );
    }
    // The amber recedes before the character's original fade down the face.
    return warmCrest(color, 1 - smoothstep(0.38, 0.62, p));
  });
}

const reviewOrigins = [
  [236, 136, "+"],
  [566, 661, ":"],
  [189, 123, "/"],
  [609, 678, "="],
] as const;

const cells = [
  ...daybreakCells,
  ...reviewOrigins.map(([x, , symbol], index) => ({
    ...daybreakCells[index],
    x: x / 800,
    glyphIndex: daybreakGlyphs.indexOf(symbol),
    orbitDelayMs: 0,
  })),
]
  // Keep the original index: it sets the character's phase, size and substitutions.
  .map((cell, seedIndex) => ({ ...cell, seedIndex }))
  .filter(
    ({ seedIndex }) =>
      seedIndex >= daybreakCells.length || (seedIndex + 1) % 7 !== 0,
  );

function selectOpeningSymbols() {
  const candidates = cells.flatMap(({ seedIndex, x }, index) => {
    const order = index + 1;
    if (seedIndex >= daybreakCells.length || order % 3 === 0 || order % 7 === 0)
      return [];
    return [{ seedIndex, x, lead: order % 17 === 8 }];
  });
  const selected = candidates.filter(({ lead }) => lead);
  // Reserve the staggered leads, then leave 12 SVG units between neighboring orbits.
  const minSpacing = 12 / 800;
  for (const candidate of candidates) {
    if (selected.every(({ x }) => Math.abs(x - candidate.x) >= minSpacing)) {
      selected.push(candidate);
    }
  }
  return new Map(
    selected.map(({ seedIndex, lead }) => [seedIndex, lead ? "lead" : "following"]),
  );
}

const openingSymbols = selectOpeningSymbols();

export function FirstScanCodeOrbit({
  heightAt,
  activeCard,
  reviewSelectionCount,
  interactive,
}: {
  interactive: boolean;
  heightAt: (x: number) => number;
  activeCard: RefObject<CardRange | null>;
  reviewSelectionCount: number;
}) {
  const layer = useRef<SVGGElement>(null);
  const repaint = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    const group = layer.current;
    if (!group) return;
    const mode = codeRenderer();
    group.dataset.renderer = mode;
    const ramps = tones.map((_, tone) => inkRamp(mode, tone));
    const marks = Array.from(group.querySelectorAll("text"), (node, i) => {
      const cell = cells[i];
      const particle = particleForCell(cell, cell.seedIndex);
      const review = cell.seedIndex >= daybreakCells.length;
      if (review) particle.phase = 0;
      const x = cell.x * 800;
      return {
        node,
        cell,
        particle,
        x,
        y: heightAt(x),
        review,
        birth: null as number | null,
        lastPhase: -1,
        glyph: -1,
        fill: "",
        stillFill: warmCrest(
          tones[cell.tone],
          1 - smoothstep(0.008, 0.035, Math.abs(cell.rimOffset)),
        ),
      };
    });
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let scene = referenceScene();
    let seconds = 0;
    let scale = 0;
    let frame = 0;
    let lastTime: number | null = null;
    let visible = true;

    function paint() {
      if (!group) return;
      const screenScale = group.getScreenCTM()?.a;
      if (!screenScale || screenScale <= 0) return;
      if (screenScale !== scale) {
        scale = screenScale;
        // The shader atlas paints a 70px character into a 96px point sprite.
        group.style.fontSize =
          (13 * (mode === "sphere" ? 70 / 96 : 1)) / scale + "px";
      }
      const still = motion.matches;
      for (const mark of marks) {
        const { cell, node, particle, x, y, review } = mark;
        const selected = review && node.hasAttribute("data-selected");
        if (review && mark.birth === null) {
          if (!selected) continue;
          mark.birth = seconds;
          node.setAttribute("data-rolling", "");
        }
        const age = seconds - (mark.birth ?? 0);
        const pose =
          mode === "sphere"
            ? spherePose(particle, cell.x, scene, age, still)
            : fallbackPose(cell, age, cell.seedIndex, still);
        const wrap = pose.progress < mark.lastPhase;
        if (review && !selected && (wrap || still)) {
          mark.birth = null;
          mark.lastPhase = -1;
          node.removeAttribute("data-rolling");
          continue;
        }
        if (!review && (wrap || still)) {
          const card = activeCard.current;
          node.toggleAttribute(
            "data-muted",
            !!card && (x < card.left || x > card.right),
          );
        }
        mark.lastPhase = pose.progress;
        if (mark.glyph !== pose.glyphIndex) {
          mark.glyph = pose.glyphIndex;
          node.textContent = daybreakGlyphs[mark.glyph];
        }
        const fill =
          still && mode === "fallback"
            ? mark.stillFill
            : ramps[cell.tone][Math.round(pose.progress * 64)];
        if (fill !== mark.fill) {
          mark.fill = fill;
          node.style.fill = fill;
        }
        const dy =
          pose.y + (mode === "fallback" ? cell.rimOffset * scene.height : 0);
        const size = pose.scale;
        node.setAttribute(
          "transform",
          `matrix(${size} 0 0 ${size} ${x * (1 - size) + pose.x / scale} ${y * (1 - size) + dy / scale})`,
        );
        node.setAttribute("opacity", pose.opacity.toFixed(4));
      }
    }
    function tick(now: number) {
      if (
        mode === "fallback" ||
        lastTime === null ||
        now - lastTime >= 1000 / 30 - 1
      ) {
        const dt = lastTime === null ? 0 : (now - lastTime) / 1000;
        seconds += mode === "sphere" ? Math.min(dt, 0.05) : dt;
        lastTime = now;
        paint();
      }
      frame = requestAnimationFrame(tick);
    }
    function schedule() {
      cancelAnimationFrame(frame);
      lastTime = null;
      paint();
      if (!document.hidden && visible && !motion.matches)
        frame = requestAnimationFrame(tick);
    }
    const viewport = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      schedule();
    });
    viewport.observe(group);
    function resizeScene() {
      scene = referenceScene();
      paint();
    }
    const resize = new ResizeObserver(resizeScene);
    if (group.ownerSVGElement) resize.observe(group.ownerSVGElement);
    const selection = new MutationObserver(() => {
      if (motion.matches) paint();
    });
    selection.observe(group, {
      subtree: true,
      attributes: true,
      attributeFilter: ["data-selected", "data-lit"],
    });
    window.addEventListener("resize", resizeScene);
    document.addEventListener("visibilitychange", schedule);
    motion.addEventListener("change", schedule);
    repaint.current = paint;
    schedule();
    return () => {
      repaint.current = null;
      cancelAnimationFrame(frame);
      viewport.disconnect();
      resize.disconnect();
      selection.disconnect();
      window.removeEventListener("resize", resizeScene);
      document.removeEventListener("visibilitychange", schedule);
      motion.removeEventListener("change", schedule);
    };
  }, [activeCard, heightAt]);

  // Setup can magnify the artwork without resizing its layout box.
  useLayoutEffect(
    () => repaint.current?.(),
    [interactive, reviewSelectionCount],
  );

  return (
    <g ref={layer} className="df-welcome-horizon-marks">
      {cells.map((cell) => {
        const x = cell.x * 800;
        const reviewIndex = cell.seedIndex - daybreakCells.length;
        const origin = reviewOrigins[reviewIndex];
        const style: OrbitStyle = origin
          ? {
              "--flank-x": (origin[1] - x) / 100,
              "--flank-y": (heightAt(origin[1]) - heightAt(x)) / 100,
            }
          : { "--symbol-stagger": `${Math.round(cell.delayMs / 3)}ms` };
        return (
          <text
            key={cell.seedIndex}
            x={x}
            y={heightAt(x)}
            className={
              origin ? "df-welcome-review-orbit" : "df-welcome-code-orbit"
            }
            data-opening-symbol={openingSymbols.get(cell.seedIndex)}
            data-wide-only={(!origin && cell.seedIndex % 2 === 1) || undefined}
            data-selected={
              (origin && reviewIndex < reviewSelectionCount) || undefined
            }
            style={style}
          >
            {daybreakGlyphs[cell.glyphIndex]}
          </text>
        );
      })}
    </g>
  );
}
