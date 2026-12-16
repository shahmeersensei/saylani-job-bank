'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BarChart3, MoreHorizontal } from 'lucide-react';
import { toast } from '@/components/molecules';

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];
const PERIODS = ['This Year', 'Last 6M', 'Last 3M'] as const;
type Period = (typeof PERIODS)[number];

function getVisibleRange(period: Period, currentMonth: number) {
  if (period === 'Last 3M') return { start: Math.max(0, currentMonth - 2), count: 3 };
  if (period === 'Last 6M') return { start: Math.max(0, currentMonth - 5), count: 6 };
  return { start: 0, count: 12 };
}

export function InteractiveBarChart({
  values,
  peak,
  currentMonth,
  color = '#0d7a3e',
  label,
}: {
  values: number[];
  /**
   * Full-year peak (max of all 12 months). Every tab scales against this
   * same value, so one month renders at the same height on "This Year",
   * "Last 6M" and "Last 3M". `currentMonth` is derived once on the server
   * (PKT) and passed down, so the chart never reads a second clock.
   */
  peak: number;
  /** 0-based PKT month of "now", from the server. */
  currentMonth: number;
  color?: string;
  label: string;
}) {
  const [period, setPeriod] = useState<Period>('This Year');
  const [hovered, setHovered] = useState<number | null>(null);

  const { start, count } = getVisibleRange(period, currentMonth);
  const visibleMonths = Array.from({ length: count }, (_, i) => start + i);

  const W = 560;
  const H = 160;
  const barW = 28;
  const gap = (W - count * barW) / (count + 1);
  const peakVal = Math.max(peak, 1);
  // Deduped: at peak 1 the naive [0, 1, 1] would print "1" twice.
  const yLabels = peakVal <= 1 ? [0, 1] : [...new Set([0, Math.round(peakVal * 0.5), peakVal])];

  return (
    // Theme surface, not hardcoded white: in dark mode the white card made
    // the var(--fg) title and var(--fg-muted) legend unreadable.
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="size-4" style={{ color: '#0d7a3e' }} aria-hidden="true" />
          <span className="text-base font-bold" style={{ color: 'var(--fg)' }}>
            Overview
          </span>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5">
            <span
              className="size-2.5 rounded-full"
              style={{ background: color }}
              aria-hidden="true"
            />
            <span className="text-xs font-medium" style={{ color: 'var(--fg-muted)' }}>
              {label}
            </span>
          </div>
          {/* Period filter */}
          <div
            className="flex overflow-hidden rounded-xl border"
            style={{ borderColor: '#e8eeed' }}
          >
            {PERIODS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className="px-2.5 py-1 text-xs font-semibold transition-colors"
                style={{
                  background: period === p ? '#0d7a3e' : 'transparent',
                  color: period === p ? '#fff' : 'var(--fg-muted)',
                }}
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* SVG chart */}
      <div className="relative">
        <svg
          viewBox={`-36 0 ${W + 40} ${H + 30}`}
          width="100%"
          aria-label={`Bar chart: ${label}`}
          style={{ display: 'block', overflow: 'visible' }}
        >
          {yLabels.map((v) => {
            const y = H - (v / peakVal) * H;
            return (
              <g key={v}>
                <line x1={0} y1={y} x2={W} y2={y} stroke="#e8eeed" strokeWidth={1} />
                <text
                  x={-8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="10"
                  fill="#6b7d74"
                  fontFamily="system-ui,sans-serif"
                >
                  {v}
                </text>
              </g>
            );
          })}
          {visibleMonths.map((monthIdx, localIdx) => {
            const month = MONTHS_SHORT[monthIdx] ?? '';
            const rawV = monthIdx <= currentMonth ? (values[monthIdx] ?? 0) : 0;
            const v = rawV;
            const barH = peakVal > 0 ? Math.max(v > 0 ? 4 : 0, (v / peakVal) * H) : 0;
            const x = gap + localIdx * (barW + gap);
            const y = H - barH;
            const isCurrent = monthIdx === currentMonth;
            const isFuture = monthIdx > currentMonth;
            const isHov = hovered === monthIdx;

            return (
              <g key={monthIdx}>
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={barH}
                  rx={5}
                  fill={isFuture ? '#e8eeed' : color}
                  opacity={isFuture ? 1 : isHov || isCurrent ? 1 : 0.4}
                  style={{
                    cursor: isFuture || v === 0 ? 'default' : 'pointer',
                    transition: 'opacity 0.15s',
                  }}
                  onMouseEnter={() => !isFuture && v > 0 && setHovered(monthIdx)}
                  onMouseLeave={() => setHovered(null)}
                />
                {/* Tooltip: show on hover or current month. Clamped inside
                    the viewBox so it never floats over the card header
                    (period buttons / legend). */}
                {(isHov || isCurrent) &&
                  v > 0 &&
                  !isFuture &&
                  (() => {
                    const tipY = Math.max(y - 36, 4);
                    const textY = tipY + 18;
                    const anchorY = tipY + 30;
                    return (
                      <g>
                        <rect
                          x={x + barW / 2 - 41}
                          y={tipY}
                          width={82}
                          height={28}
                          rx={8}
                          fill={color}
                        />
                        <text
                          x={x + barW / 2}
                          y={textY}
                          textAnchor="middle"
                          fill="#fff"
                          fontSize="11"
                          fontWeight="700"
                          fontFamily="system-ui,sans-serif"
                        >
                          {month} · {v}
                        </text>
                        <polygon
                          points={`${x + barW / 2 - 5},${anchorY} ${x + barW / 2 + 5},${anchorY} ${x + barW / 2},${y - 1}`}
                          fill={color}
                        />
                      </g>
                    );
                  })()}
                <text
                  x={x + barW / 2}
                  y={H + 18}
                  textAnchor="middle"
                  fontSize="11"
                  fill={isCurrent ? color : '#6b7d74'}
                  fontWeight={isCurrent ? '700' : '400'}
                  fontFamily="system-ui,sans-serif"
                >
                  {month}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      {peak <= 0 && (
        <p className="mt-3 text-center text-xs" style={{ color: 'var(--fg-muted)' }}>
          No data yet for this period.
        </p>
      )}
    </div>
  );
}

/* ─── Three-dot card menu ────────────────────────────────────────────── */

export function CardActionMenu({
  items,
}: {
  items: { label: string; onClick?: () => void; action?: 'refresh' }[];
}) {
  const [open, setOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  // Close on Escape and on any click outside the menu. No full-screen
  // backdrop: it used to swallow sidebar clicks (the click that dismissed the
  // menu was consumed, so the sidebar link never navigated).
  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    function onPointerDown(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [open]);

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="hover:bg-surface-muted rounded-lg p-1 transition-colors"
        style={{ color: 'var(--fg-muted)' }}
        aria-label="Actions"
        aria-expanded={open}
      >
        <MoreHorizontal className="size-4" aria-hidden="true" />
      </button>
      {open && (
        <div className="bg-surface border-border shadow-popover absolute top-8 right-0 z-20 min-w-44 rounded-xl border p-1">
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                setOpen(false);
                // 'refresh' re-runs the server components (live data on
                // every load); anything else is a caller-supplied handler.
                if (item.action === 'refresh') {
                  setRefreshing(true);
                  router.refresh();
                  toast.success('Data refreshed.');
                  setTimeout(() => setRefreshing(false), 1500);
                } else item.onClick?.();
              }}
              className="text-fg hover:bg-surface-muted flex w-full items-center rounded-lg px-3 py-2 text-left text-sm transition-colors"
            >
              {item.action === 'refresh' && refreshing ? 'Refreshing…' : item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
