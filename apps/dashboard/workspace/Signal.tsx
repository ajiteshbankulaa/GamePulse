import { useEffect, useRef } from "react";

// The scene decorates the header. Measured values stay in the labeled chart.
export function Signal({ activity }: { activity: string }) {
  const slot = useRef<HTMLDivElement>(null);
  const pulse = useRef<() => void>(() => {});
  useEffect(() => {
    const node = slot.current;
    if (!node) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let disposed = false;
    let release = () => {};
    async function start() {
      if (!node || reduce.matches || disposed) return;
      const canvas = document.createElement("canvas");
      const gl = canvas.getContext("webgl2", {
        alpha: true,
        antialias: true,
        powerPreference: "low-power",
      });
      if (!gl) return;
      const { mount } = await import("./scene");
      if (disposed || reduce.matches) return;
      const scene = mount(canvas, gl, node);
      pulse.current = scene.pulse;
      release = () => {
        scene.dispose();
        canvas.remove();
        node.classList.remove("rendered");
        pulse.current = () => {};
      };
      canvas.addEventListener("webglcontextlost", () => release(), {
        once: true,
      });
      node.append(canvas);
      node.classList.add("rendered");
      scene.pulse();
    }
    function update() {
      release();
      void start().catch(() => release());
    }
    update();
    reduce.addEventListener("change", update);
    return () => {
      disposed = true;
      reduce.removeEventListener("change", update);
      release();
    };
  }, []);
  useEffect(() => pulse.current(), [activity]);
  return (
    <div className="signal" ref={slot} aria-hidden="true">
      <svg viewBox="0 0 410 148" preserveAspectRatio="xMidYMid slice">
        {Array.from({ length: 44 }, (_, i) => {
          const x = 24 + (i % 11) * 33 + (Math.floor(i / 11) % 2) * 16,
            y = 70 + Math.floor(i / 11) * 23;
          const h = 6 + Math.pow(Math.sin(i * 0.83), 4) * 44;
          return (
            <g key={i} transform={`translate(${x} ${y - h})`}>
              <path fill="#5040bb" d={`M-14 0L0 7v${h}l-14 -7Z`} />
              <path fill="#8571f8" d={`M14 0L0 7v${h}l14 -7Z`} />
              <path
                fill={i % 7 === 0 ? "#50efda" : "#bcafff"}
                d="M-14 0L0 -7L14 0L0 7Z"
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
