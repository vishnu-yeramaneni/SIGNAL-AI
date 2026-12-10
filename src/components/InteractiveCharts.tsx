import React, { useMemo, useState } from 'react';
import type { ForecastHorizon, PricePoint } from '../types/signalx.ts';

interface PriceTrajectoryChartProps {
  ticker: string;
  seriesByRange: Record<'1M' | '6M' | '1Y' | '3Y', PricePoint[]>;
  isPositiveTrend?: boolean;
}

export const PriceTrajectoryChart: React.FC<PriceTrajectoryChartProps> = ({
  ticker,
  seriesByRange,
}) => {
  const [range, setRange] = useState<'1M' | '6M' | '1Y' | '3Y'>('1Y');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const points = seriesByRange[range];
  const width = 640;
  const height = 240;
  const padX = 48;
  const padTop = 20;
  const padBottom = 38;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;

  const stats = useMemo(() => {
    const prices = points.map((p) => p.price);
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const span = max - min || 1;
    const minPad = min - span * 0.12;
    const maxPad = max + span * 0.12;
    const maxVol = Math.max(...points.map((p) => p.volumeCr), 1);

    const coords = points.map((pt, idx) => {
      const x = padX + (points.length === 1 ? plotW / 2 : (idx / (points.length - 1)) * plotW);
      const y = padTop + ((maxPad - pt.price) / (maxPad - minPad)) * plotH;
      const volH = (pt.volumeCr / maxVol) * 32;
      return { ...pt, x, y, volH };
    });

    const first = points[0]?.price ?? 0;
    const last = points[points.length - 1]?.price ?? 0;
    const deltaPct = first > 0 ? ((last - first) / first) * 100 : 0;

    return { coords, minPad, maxPad, deltaPct, isPositive: deltaPct >= 0 };
  }, [points, plotH, plotW]);

  const linePath = stats.coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');

  const areaPath =
    stats.coords.length > 0
      ? `${linePath} L ${stats.coords[stats.coords.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${stats.coords[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : '';

  const strokeColor = stats.isPositive ? '#10b981' : '#f43f5e';
  const fillId = `area-grad-${ticker.replace(/[^a-zA-Z0-9]/g, '')}-${range}`;
  const activePoint = hoverIdx !== null ? stats.coords[hoverIdx] : stats.coords[stats.coords.length - 1];

  return (
    <div className="bg-[#0c1829] border border-[#1b2e4b] rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>{ticker} Trajectory</span>
            <span aria-hidden="true">·</span>
            <span>Sample Baseline Series (Illustrative)</span>
          </div>
          {activePoint && (
            <div className="flex items-baseline gap-3 mt-1">
              <span className="text-xl font-semibold text-slate-100 font-mono tabular-nums">
                ₹{activePoint.price.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
              <span
                className={`text-xs font-mono tabular-nums ${
                  stats.isPositive ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {stats.isPositive ? '+' : ''}
                {stats.deltaPct.toFixed(2)}% ({range})
              </span>
              <span className="text-xs text-slate-400 font-mono tabular-nums">
                Vol ₹{activePoint.volumeCr.toFixed(1)} Cr · {activePoint.label}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#07111e] border border-[#1b2e4b] rounded-lg">
          {(['1M', '6M', '1Y', '3Y'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => {
                setRange(r);
                setHoverIdx(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                range === r
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      <div className="w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto select-none"
          onMouseLeave={() => setHoverIdx(null)}
          role="img"
          aria-label={`Sample price trajectory chart for ${ticker} over ${range}`}
        >
          <defs>
            <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0.28" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Subtle horizontal gridlines */}
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = padTop + t * plotH;
            const val = stats.maxPad - t * (stats.maxPad - stats.minPad);
            return (
              <g key={t}>
                <line
                  x1={padX}
                  x2={width - padX}
                  y1={y}
                  y2={y}
                  stroke="#1b2e4b"
                  strokeDasharray="3 4"
                  strokeWidth="1"
                />
                <text
                  x={padX - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-500 text-[10px] font-mono"
                >
                  {Math.round(val)}
                </text>
              </g>
            );
          })}

          {/* Volume bars along bottom */}
          {stats.coords.map((c, idx) => (
            <rect
              key={`vol-${c.label}`}
              x={c.x - 8}
              y={padTop + plotH - c.volH}
              width={16}
              height={c.volH}
              rx={2}
              fill={hoverIdx === idx ? 'rgba(34, 211, 238, 0.32)' : 'rgba(148, 163, 184, 0.14)'}
            />
          ))}

          {/* Area and line */}
          {areaPath && <path d={areaPath} fill={`url(#${fillId})`} />}
          {linePath && (
            <path d={linePath} fill="none" stroke={strokeColor} strokeWidth="2.2" strokeLinecap="round" />
          )}

          {/* Hover crosshair */}
          {activePoint && (
            <g>
              <line
                x1={activePoint.x}
                x2={activePoint.x}
                y1={padTop}
                y2={padTop + plotH}
                stroke="#38bdf8"
                strokeOpacity="0.45"
                strokeDasharray="3 3"
              />
              <circle
                cx={activePoint.x}
                cy={activePoint.y}
                r="4.5"
                fill="#07111e"
                stroke={strokeColor}
                strokeWidth="2.5"
              />
            </g>
          )}

          {/* X-axis labels & invisible hit targets */}
          {stats.coords.map((c, idx) => {
            const sliceW = plotW / Math.max(stats.coords.length, 1);
            return (
              <g key={`hit-${c.label}`}>
                <text
                  x={c.x}
                  y={height - 12}
                  textAnchor="middle"
                  className={`text-[10px] font-mono ${
                    hoverIdx === idx ? 'fill-cyan-300' : 'fill-slate-500'
                  }`}
                >
                  {c.label}
                </text>
                <rect
                  x={c.x - sliceW / 2}
                  y={padTop}
                  width={sliceW}
                  height={plotH + 24}
                  fill="transparent"
                  className="cursor-crosshair"
                  onMouseEnter={() => setHoverIdx(idx)}
                />
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

interface ForecastConeChartProps {
  horizon: ForecastHorizon;
  bearPct: number;
  basePct: number;
  bullPct: number;
}

export const ForecastConeChart: React.FC<ForecastConeChartProps> = ({
  horizon,
  bearPct,
  basePct,
  bullPct,
}) => {
  const years = horizon === '1Y' ? 1 : horizon === '3Y' ? 3 : 5;
  const width = 560;
  const height = 220;
  const padX = 52;
  const padTop = 24;
  const padBottom = 36;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;

  const steps = useMemo(() => {
    const arr = [];
    for (let y = 0; y <= years; y++) {
      arr.push({
        year: y,
        label: y === 0 ? 'Today' : `Yr ${y}`,
        bear: Number((100 * Math.pow(1 + bearPct / 100, y)).toFixed(1)),
        base: Number((100 * Math.pow(1 + basePct / 100, y)).toFixed(1)),
        bull: Number((100 * Math.pow(1 + bullPct / 100, y)).toFixed(1)),
      });
    }
    return arr;
  }, [years, bearPct, basePct, bullPct]);

  const allValues = steps.flatMap((s) => [s.bear, s.base, s.bull]);
  const minVal = Math.min(...allValues, 85);
  const maxVal = Math.max(...allValues, 115);
  const span = maxVal - minVal || 1;
  const yMin = minVal - span * 0.12;
  const yMax = maxVal + span * 0.12;

  const toX = (idx: number) => padX + (idx / Math.max(steps.length - 1, 1)) * plotW;
  const toY = (val: number) => padTop + ((yMax - val) / (yMax - yMin)) * plotH;

  const bullPath = steps.map((s, i) => `${i === 0 ? 'M' : 'L'} ${toX(i)} ${toY(s.bull)}`).join(' ');
  const basePath = steps.map((s, i) => `${i === 0 ? 'M' : 'L'} ${toX(i)} ${toY(s.base)}`).join(' ');
  const bearPath = steps.map((s, i) => `${i === 0 ? 'M' : 'L'} ${toX(i)} ${toY(s.bear)}`).join(' ');
  const conePath = `${bullPath} ${steps
    .slice()
    .reverse()
    .map((s, i) => `L ${toX(steps.length - 1 - i)} ${toY(s.bear)}`)
    .join(' ')} Z`;

  return (
    <div className="bg-[#0c1829] border border-[#1b2e4b] rounded-xl p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-slate-100">
            Hypothetical {horizon} Indexed Scenario Cone (Base = 100)
          </h4>
          <p className="text-xs text-slate-400">
            Visualizes annualized scenario dispersion · Not a guarantee of future return
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
          <span className="text-emerald-400">Bull {bullPct > 0 ? `+${bullPct}` : bullPct}%/yr</span>
          <span className="text-cyan-400">Base {basePct > 0 ? `+${basePct}` : basePct}%/yr</span>
          <span className="text-rose-400">Bear {bearPct > 0 ? `+${bearPct}` : bearPct}%/yr</span>
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto" role="img" aria-label="Hypothetical forecast scenario cone">
        {[0, 0.33, 0.66, 1].map((t) => {
          const y = padTop + t * plotH;
          const val = yMax - t * (yMax - yMin);
          return (
            <g key={t}>
              <line x1={padX} x2={width - padX} y1={y} y2={y} stroke="#1b2e4b" strokeDasharray="3 4" />
              <text x={padX - 8} y={y + 4} textAnchor="end" className="fill-slate-500 text-[10px] font-mono">
                {Math.round(val)}
              </text>
            </g>
          );
        })}

        <path d={conePath} fill="rgba(34, 211, 238, 0.11)" />
        <path d={bullPath} fill="none" stroke="#10b981" strokeWidth="2" strokeDasharray="5 3" />
        <path d={basePath} fill="none" stroke="#22d3ee" strokeWidth="2.5" />
        <path d={bearPath} fill="none" stroke="#f43f5e" strokeWidth="2" strokeDasharray="5 3" />

        {steps.map((s, idx) => (
          <g key={s.label}>
            <circle cx={toX(idx)} cy={toY(s.base)} r="3.5" fill="#22d3ee" />
            <circle cx={toX(idx)} cy={toY(s.bull)} r="3" fill="#10b981" />
            <circle cx={toX(idx)} cy={toY(s.bear)} r="3" fill="#f43f5e" />
            <text x={toX(idx)} y={height - 12} textAnchor="middle" className="fill-slate-400 text-[10px] font-mono">
              {s.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
};

const SECTOR_COLORS = ['#22d3ee', '#10b981', '#38bdf8', '#f59e0b', '#a78bfa', '#fb7185'];

export const SectorAllocationChart: React.FC<{
  breakdown: Array<{ sector: string; valueInr: number; weightPct: number }>;
}> = ({ breakdown }) => {
  return (
    <div className="space-y-4">
      <div className="h-3.5 w-full rounded-full overflow-hidden bg-[#07111e] border border-[#1b2e4b] flex">
        {breakdown.map((item, idx) => (
          <div
            key={item.sector}
            style={{
              width: `${Math.max(item.weightPct, 1)}%`,
              backgroundColor: SECTOR_COLORS[idx % SECTOR_COLORS.length],
            }}
            title={`${item.sector}: ${item.weightPct}%`}
          />
        ))}
      </div>

      <div className="space-y-2">
        {breakdown.map((item, idx) => (
          <div
            key={item.sector}
            className="flex items-center justify-between text-xs py-1.5 border-b border-[#1b2e4b]/60 last:border-b-0"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: SECTOR_COLORS[idx % SECTOR_COLORS.length] }}
              />
              <span className="text-slate-200 truncate">{item.sector}</span>
            </div>
            <div className="flex items-center gap-4 shrink-0 font-mono tabular-nums">
              <span className="text-slate-400">
                ₹{item.valueInr.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
              </span>
              <span className="text-cyan-300 w-12 text-right">{item.weightPct.toFixed(1)}%</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
