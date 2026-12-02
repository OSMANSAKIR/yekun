import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';

/*
 * Small SVG charts without a chart library. Values (JS numbers) only drive geometry; every amount a person
 * reads comes from the API's decimal strings through the `tooltip` render prop.
 */

export interface Series {
  name: string;
  color: string;
  dashed?: boolean;
}

/** One x position: its axis label and one value per series, in `series` order. */
export interface ChartPoint {
  label: string;
  values: number[];
}

interface ChartProps {
  points: ChartPoint[];
  series: Series[];
  /** Content shown while point `index` is hovered or focused. */
  tooltip: (index: number) => ReactNode;
  formatAxis: (value: number) => string;
  label: string;
  className?: string;
}

const GRID = [0.25, 0.5, 0.75, 1];
const HEADROOM = 0.92;

/** Points sit in the middle of equal-width bands, so lines and bars share the same x mapping. */
const bandCenter = (index: number, count: number) => ((index + 0.5) / count) * 100;
const heightOf = (value: number, max: number) => (value / max) * HEADROOM * 100;

function useHoveredIndex(count: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState<number | null>(null);
  const clamp = (value: number) => Math.min(count - 1, Math.max(0, value));
  return {
    ref,
    index,
    onPointerMove: (event: PointerEvent) => {
      const box = ref.current!.getBoundingClientRect();
      setIndex(clamp(Math.floor(((event.clientX - box.left) / box.width) * count)));
    },
    onPointerLeave: () => setIndex(null),
    onBlur: () => setIndex(null),
    // Arrow keys walk the points, so the details are reachable without a mouse.
    onKeyDown: (event: KeyboardEvent) => {
      const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
      if (step !== 0) {
        event.preventDefault();
        setIndex((current) => clamp(current === null ? (step > 0 ? 0 : count - 1) : current + step));
      }
    },
  };
}

export function LineChart({ points, series, tooltip, formatAxis, label, className = 'h-36' }: ChartProps) {
  const hover = useHoveredIndex(points.length);
  const max = Math.max(1, ...points.flatMap((point) => point.values));
  const count = points.length;
  const y = (value: number) => 100 - heightOf(value, max);
  const showMarkers = count <= 12;

  return (
    <div className="pt-2">
      <ChartFrame hover={hover} count={count} label={label} className={className} maxLabel={formatAxis(max)} tooltip={tooltip}
        overlay={series.map((s, si) =>
          points.map((point, i) =>
            (showMarkers || hover.index === i) && (
              <span
                key={`${s.name}-${point.label}`}
                className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white ${hover.index === i ? 'size-2.5' : 'size-1.5'}`}
                style={{ left: `${bandCenter(i, count)}%`, top: `${y(point.values[si])}%`, background: s.color }}
              />
            ),
          ),
        )}
      >
        {series.map((s, si) => (
          <polyline
            key={s.name}
            points={points.map((point, i) => `${bandCenter(i, count)},${y(point.values[si])}`).join(' ')}
            fill="none"
            stroke={s.color}
            strokeWidth="2.25"
            strokeLinejoin="round"
            strokeDasharray={s.dashed ? '5 4' : undefined}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {series.length === 1 && count > 1 && (
          <polygon
            points={`${bandCenter(0, count)},100 ${points.map((point, i) => `${bandCenter(i, count)},${y(point.values[0])}`).join(' ')} ${bandCenter(count - 1, count)},100`}
            fill={series[0].color}
            fillOpacity="0.08"
          />
        )}
        {hover.index !== null && (
          <line x1={bandCenter(hover.index, count)} x2={bandCenter(hover.index, count)} y1="0" y2="100" stroke="#93ad99" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
        )}
      </ChartFrame>
      <AxisLabels points={points} />
      {series.length > 1 && <Legend series={series} />}
    </div>
  );
}

export function BarChart({ points, series, tooltip, formatAxis, label, className = 'h-56' }: ChartProps) {
  const hover = useHoveredIndex(points.length);
  const max = Math.max(1, ...points.flatMap((point) => point.values));
  const count = points.length;
  const band = 100 / count;
  const barWidth = (band * 0.72) / series.length;

  return (
    <div className="pt-2">
      <ChartFrame hover={hover} count={count} label={label} className={className} maxLabel={formatAxis(max)} tooltip={tooltip}>
        {hover.index !== null && <rect x={hover.index * band} y="0" width={band} height="100" fill="#efefdc" />}
        {points.map((point, i) =>
          series.map((s, si) => (
            <rect
              key={`${point.label}-${s.name}`}
              x={i * band + band * 0.14 + si * barWidth}
              y={100 - heightOf(point.values[si], max)}
              width={barWidth * 0.9}
              height={heightOf(point.values[si], max)}
              fill={s.color}
              opacity={hover.index === null || hover.index === i ? 1 : 0.45}
            />
          )),
        )}
      </ChartFrame>
      <AxisLabels points={points} />
      <Legend series={series} />
    </div>
  );
}

function ChartFrame({ hover, count, label, className, maxLabel, tooltip, overlay, children }: {
  hover: ReturnType<typeof useHoveredIndex>;
  count: number;
  label: string;
  className: string;
  maxLabel: string;
  tooltip: (index: number) => ReactNode;
  overlay?: ReactNode;
  children: ReactNode;
}) {
  const { ref, index, ...handlers } = hover;
  return (
    <div
      ref={ref}
      {...handlers}
      tabIndex={0}
      role="img"
      aria-label={`${label}. Ayrıntılar için ok tuşlarını kullanın.`}
      className={`relative rounded-md outline-none focus-visible:ring-2 focus-visible:ring-signal-600 ${className}`}
    >
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden>
        {GRID.map((line) => (
          <line key={line} x1="0" x2="100" y1={100 - line * HEADROOM * 100} y2={100 - line * HEADROOM * 100} stroke="#e7e6d3" vectorEffect="non-scaling-stroke" />
        ))}
        {children}
      </svg>
      <span className="pointer-events-none absolute -top-2 left-0 rounded bg-white/85 px-1 text-[10px] text-stone-500 tabular">{maxLabel}</span>
      {overlay}
      {index !== null && (
        <div
          role="tooltip"
          className="pointer-events-none absolute top-0 z-10 w-max max-w-64 -translate-x-1/2 -translate-y-[calc(100%+6px)] rounded-lg bg-brand-950 px-3 py-2 text-xs text-cream-50 shadow-lg"
          style={{ left: `clamp(7rem, ${bandCenter(index, count)}%, calc(100% - 7rem))` }}
        >
          {tooltip(index)}
        </div>
      )}
    </div>
  );
}

/** At most six evenly spaced labels, so dense daily series stay readable. */
function AxisLabels({ points }: { points: ChartPoint[] }) {
  const count = points.length;
  const shown = new Set(Array.from({ length: Math.min(6, count) }, (_, k) => Math.round((k * (count - 1)) / Math.max(1, Math.min(6, count) - 1))));
  return (
    <div className="relative mt-1.5 h-4 text-[11px] text-stone-500">
      {points.map((point, i) =>
        shown.has(i) && (
          <span key={point.label} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${bandCenter(i, count)}%` }}>
            {point.label}
          </span>
        ),
      )}
    </div>
  );
}

export function Legend({ series }: { series: Series[] }) {
  return (
    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
      {series.map((s) => (
        <span key={s.name} className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded" style={{ background: s.dashed ? `repeating-linear-gradient(90deg, ${s.color} 0 4px, transparent 4px 7px)` : s.color, height: 3 }} />
          {s.name}
        </span>
      ))}
    </div>
  );
}

/** Ring chart; `children` is placed in the middle. */
export function Donut({ segments, children, label }: { segments: { value: number; color: string }[]; children: ReactNode; label: string }) {
  const total = segments.reduce((sum, segment) => sum + segment.value, 0) || 1;
  let offset = 0;
  return (
    <div className="relative size-36 shrink-0" role="img" aria-label={label}>
      <svg viewBox="0 0 36 36" className="size-full -rotate-90" aria-hidden>
        <circle cx="18" cy="18" r="15.915" fill="none" stroke="#efefdc" strokeWidth="3.6" />
        {segments.map((segment, i) => {
          const share = (segment.value / total) * 100;
          const dash = (
            <circle key={i} cx="18" cy="18" r="15.915" fill="none" stroke={segment.color} strokeWidth="3.6" strokeDasharray={`${share} ${100 - share}`} strokeDashoffset={-offset} />
          );
          offset += share;
          return dash;
        })}
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}
