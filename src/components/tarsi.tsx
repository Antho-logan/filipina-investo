"use client";

import { useEffect, useRef } from "react";

export type Mood = "happy" | "hungry" | "reading" | "sleepy" | "oops";

/** Tarsi the tarsier. The pupils follow the pointer; Tarsi opens wide when a paper comes near. */
export function Tarsi({ mood = "happy", size = 200, paws = false }: { mood?: Mood; size?: number; paws?: boolean }) {
  const svg = useRef<SVGSVGElement>(null);
  const pupils = useRef<SVGGElement>(null);

  useEffect(() => {
    if (mood === "sleepy" || mood === "reading") return;
    const look = (event: PointerEvent) => {
      const box = svg.current?.getBoundingClientRect();
      if (!box || !pupils.current) return;
      const dx = event.clientX - (box.left + box.width / 2);
      const dy = event.clientY - (box.top + box.height / 2);
      const far = Math.hypot(dx, dy) || 1;
      const reach = Math.min(8, far / 30);
      pupils.current.style.transform = `translate(${(dx / far) * reach}px, ${(dy / far) * reach}px)`;
    };
    window.addEventListener("pointermove", look, { passive: true });
    return () => window.removeEventListener("pointermove", look);
  }, [mood]);

  const ink = "#4a0d2e";
  return (
    <svg ref={svg} className="tarsi" data-mood={mood} width={size} height={size * 0.85} viewBox="0 0 220 187" aria-hidden="true">
      <g stroke={ink} strokeWidth="5" strokeLinejoin="round" strokeLinecap="round">
        <path d="M52 78C22 74 4 50 12 26 36 18 66 32 76 58Z" fill="#eab596" />
        <path d="M168 78c30-4 48-28 40-52-24-8-54 6-64 32Z" fill="#eab596" />
        <path d="M46 68C32 62 22 50 23 37c14-1 30 8 38 21Z" fill="#ffb8d2" stroke="none" />
        <path d="M174 68c14-6 24-18 23-31-14-1-30 8-38 21Z" fill="#ffb8d2" stroke="none" />
        <path d="M110 34c50 0 84 30 84 74 0 42-36 68-84 68s-84-26-84-68c0-44 34-74 84-74Z" fill="#eab596" />
        <path d="M110 96c14 0 40 14 40 42 0 22-18 34-40 34s-40-12-40-34c0-28 26-42 40-42Z" fill="#fdeadd" stroke="none" />
        {mood === "sleepy" ? (
          <g fill="none">
            <path d="M44 104c8 12 38 12 46 0" />
            <path d="M130 104c8 12 38 12 46 0" />
          </g>
        ) : (
          <>
            <circle cx="70" cy="98" r="33" fill="#ffd96b" />
            <circle cx="150" cy="98" r="33" fill="#ffd96b" />
            <g ref={pupils} className="pupils" stroke="none">
              <circle cx="70" cy="98" r={mood === "hungry" ? 24 : 19} fill={ink} />
              <circle cx="150" cy="98" r={mood === "hungry" ? 24 : 19} fill={ink} />
              <circle cx="77" cy="90" r="7" fill="#fff" />
              <circle cx="157" cy="90" r="7" fill="#fff" />
              <circle cx="63" cy="106" r="3" fill="#fff" />
              <circle cx="143" cy="106" r="3" fill="#fff" />
            </g>
          </>
        )}
        <ellipse cx="110" cy="124" rx="7" ry="5" fill={ink} stroke="none" />
        {mood === "hungry" ? (
          <ellipse cx="110" cy="149" rx="16" ry="13" fill="#e5294f" />
        ) : mood === "oops" ? (
          <path d="M99 150c6-8 16-8 22 0" fill="none" />
        ) : (
          <path d="M96 138c2 10 12 10 14 1 2 9 12 9 14-1" fill="none" />
        )}
        <ellipse cx="42" cy="139" rx="11" ry="7" fill="#ff8db5" stroke="none" />
        <ellipse cx="178" cy="139" rx="11" ry="7" fill="#ff8db5" stroke="none" />
      </g>
      <g transform="translate(168 40)" stroke={ink} strokeWidth="4" strokeLinejoin="round">
        {[0, 72, 144, 216, 288].map((turn) => (
          <path key={turn} d="M0 0C-15-8-13-27 0-28 13-27 15-8 0 0Z" fill="#e5294f" transform={`rotate(${turn})`} />
        ))}
        <circle r="6" fill="#ffd96b" />
      </g>
      {paws && (
        <g stroke={ink} strokeWidth="5" fill="#eab596">
          {[36, 52, 68, 152, 168, 184].map((x) => (
            <rect key={x} x={x - 7} y="164" width="14" height="21" rx="7" />
          ))}
        </g>
      )}
    </svg>
  );
}
