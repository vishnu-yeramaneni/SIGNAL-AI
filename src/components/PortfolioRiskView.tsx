import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Loader2,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { SAMPLE_COMPANIES } from '../data/indianCompanies.ts';
import type { PortfolioHolding, RiskAnalysisResponse } from '../types/signalx.ts';
import { SectorAllocationChart } from './InteractiveCharts.tsx';

interface PortfolioRiskViewProps {
  holdings: PortfolioHolding[];
  riskResult: RiskAnalysisResponse | null;
  isAnalyzingRisk: boolean;
  riskError: string | null;
  isSignedIn: boolean;
  onAddHolding: (holding: Omit<PortfolioHolding, 'id'>) => Promise<void>;
  onUpdateShares: (id: string, shares: number) => Promise<void>;
  onRemoveHolding: (id: string) => Promise<void>;
  onResetSamplePortfolio: () => Promise<void>;
  onRunRiskAnalysis: () => Promise<void>;
}

export const PortfolioRiskView: React.FC<PortfolioRiskViewProps> = ({
  holdings,
  riskResult,
  isAnalyzingRisk,
  riskError,
  isSignedIn,
  onAddHolding,
  onUpdateShares,
  onRemoveHolding,
  onResetSamplePortfolio,
  onRunRiskAnalysis,
}) => {
  const [selectedSampleTicker, setSelectedSampleTicker] = useState(SAMPLE_COMPANIES[0].ticker);
  const [sharesInput, setSharesInput] = useState('15');
  const [customMode, setCustomMode] = useState(false);
  const [customTicker, setCustomTicker] = useState('');
  const [customName, setCustomName] = useState('');
  const [customSector, setCustomSector] = useState('Information Technology');
  const [customPrice, setCustomPrice] = useState('1000');
  const [customBeta, setCustomBeta] = useState('1.0');
  const [formError, setFormError] = useState<string | null>(null);
  const [isMutating, setIsMutating] = useState(false);

  const summary = useMemo(() => {
    const totalValue = holdings.reduce((acc, h) => acc + h.shares * h.avgPriceInr, 0);
    const sectorMap = new Map<string, number>();
    let weightedBeta = 0;

    for (const h of holdings) {
      const val = h.shares * h.avgPriceInr;
      const w = totalValue > 0 ? val / totalValue : 0;
      weightedBeta += w * h.beta;
      sectorMap.set(h.sector, (sectorMap.get(h.sector) ?? 0) + val);
    }

    const sectorBreakdown = Array.from(sectorMap.entries())
      .map(([sector, valueInr]) => ({
        sector,
        valueInr,
        weightPct: totalValue > 0 ? (valueInr / totalValue) * 100 : 0,
      }))
      .sort((a, b) => b.weightPct - a.weightPct);

    const hhi = Math.round(sectorBreakdown.reduce((acc, s) => acc + Math.pow(s.weightPct, 2), 0));
    return { totalValue, weightedBeta, sectorBreakdown, hhi };
  }, [holdings]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const shares = Number(sharesInput);
    if (!Number.isFinite(shares) || shares <= 0 || shares > 10000000) {
      setFormError('Enter a valid positive share quantity.');
      return;
    }

    setIsMutating(true);
    try {
      if (!customMode) {
        const company = SAMPLE_COMPANIES.find((c) => c.ticker === selectedSampleTicker);
        if (!company) return;
        await onAddHolding({
          ticker: company.ticker,
          companyName: company.name,
          sector: company.sector,
          shares,
          avgPriceInr: company.samplePriceInr,
          beta: company.beta,
        });
      } else {
        const cleanTicker = customTicker.trim().toUpperCase().replace(/[^A-Z0-9._-]/g, '');
        const price = Number(customPrice);
        const beta = Number(customBeta);
        if (!cleanTicker || !(price > 0) || !Number.isFinite(beta) || beta < 0 || beta > 5) {
          setFormError('Enter a valid ticker, positive price in ₹, and beta (0–5).');
          return;
        }
        await onAddHolding({
          ticker: cleanTicker,
          companyName: customName.trim() || cleanTicker,
          sector: customSector.trim() || 'Indian Equities',
          shares,
          avgPriceInr: price,
          beta,
        });
        setCustomTicker('');
        setCustomName('');
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to add simulated position.');
    } finally {
      setIsMutating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Simulation Disclosure */}
      <div className="bg-[#0c1829] border border-[#1b2e4b] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs text-slate-400">
            Simulated Portfolio Sandbox · {isSignedIn ? 'Synced to Cloud History' : 'Local Session Sandbox'}
          </div>
          <h2 className="text-xl font-bold text-slate-100 mt-0.5">
            Risk Manager & Portfolio Simulator
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onResetSamplePortfolio}
            disabled={isAnalyzingRisk}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#07111e] border border-[#1b2e4b] text-slate-300 hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Load Sample Portfolio
          </button>

          <button
            type="button"
            onClick={onRunRiskAnalysis}
            disabled={isAnalyzingRisk || holdings.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-cyan-500 text-slate-950 hover:bg-cyan-400 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isAnalyzingRisk ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Evaluating Portfolio Risk...
              </>
            ) : (
              <>
                <Activity className="w-3.5 h-3.5" />
                Run Risk Manager Analysis
              </>
            )}
          </button>
        </div>
      </div>

      {/* KPI Metric Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0c1829] border border-[#1b2e4b] rounded-xl p-4">
          <div className="text-xs text-slate-400">Simulated Portfolio Value</div>
          <div className="text-lg font-semibold text-slate-100 font-mono tabular-nums mt-1">
            ₹{summary.totalValue.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Sample / user-entered prices</div>
        </div>

        <div className="bg-[#0c1829] border border-[#1b2e4b] rounded-xl p-4">
          <div className="text-xs text-slate-400">Weighted Portfolio Beta</div>
          <div className="text-lg font-semibold text-cyan-300 font-mono tabular-nums mt-1">
            {summary.weightedBeta.toFixed(2)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Relative to Nifty 50 (1.00)</div>
        </div>

        <div className="bg-[#0c1829] border border-[#1b2e4b] rounded-xl p-4">
          <div className="text-xs text-slate-400">Sector HHI Concentration</div>
          <div className="text-lg font-semibold text-slate-100 font-mono tabular-nums mt-1">
            {summary.hhi.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {summary.hhi < 2500 ? 'Low concentration (<2,500)' : summary.hhi <= 4200 ? 'Moderate concentration' : 'High sector concentration'}
          </div>
        </div>

        <div className="bg-[#0c1829] border border-[#1b2e4b] rounded-xl p-4">
          <div className="text-xs text-slate-400">Holdings & Sectors</div>
          <div className="text-lg font-semibold text-slate-100 font-mono tabular-nums mt-1">
            {holdings.length} Stocks · {summary.sectorBreakdown.length} Sectors
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Educational simulation</div>
        </div>
      </div>

      {/* Main Split: Position Ledger + Add Position & Sector Breakdown */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Holdings Table (7 cols) */}
        <div className="xl:col-span-7 bg-[#0c1829] border border-[#1b2e4b] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-slate-100">Simulated Positions</h3>
            <span className="text-xs text-slate-400">Adjust share counts to test diversification</span>
          </div>

          {holdings.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-slate-400">Your simulated portfolio is empty.</p>
              <button
                type="button"
                onClick={onResetSamplePortfolio}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors cursor-pointer"
              >
                Load Sample Portfolio
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#1b2e4b] text-[11px] font-medium text-slate-400">
                    <th className="py-2.5 pr-3">Stock</th>
                    <th className="py-2.5 px-3 text-right">Shares</th>
                    <th className="py-2.5 px-3 text-right">Sim Price</th>
                    <th className="py-2.5 px-3 text-right">Value (₹)</th>
                    <th className="py-2.5 px-3 text-right">Weight</th>
                    <th className="py-2.5 pl-3 text-right">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1b2e4b]/60 text-xs">
                  {holdings.map((h) => {
                    const val = h.shares * h.avgPriceInr;
                    const weight = summary.totalValue > 0 ? (val / summary.totalValue) * 100 : 0;
                    return (
                      <tr key={h.id} className="hover:bg-[#13233b]/40">
                        <td className="py-3 pr-3">
                          <div className="font-mono font-semibold text-slate-100">{h.ticker}</div>
                          <div className="text-[11px] text-slate-400 truncate max-w-[160px]">{h.sector}</div>
                        </td>
                        <td className="py-3 px-3 text-right">
                          <input
                            type="number"
                            min={1}
                            max={10000000}
                            value={h.shares}
                            onChange={(e) => {
                              const next = Number(e.target.value);
                              if (Number.isFinite(next) && next > 0) {
                                void onUpdateShares(h.id, next);
                              }
                            }}
                            aria-label={`Shares for ${h.ticker}`}
                            className="w-20 px-2 py-1 text-right font-mono tabular-nums bg-[#07111e] border border-[#1b2e4b] rounded text-slate-100 focus:outline-none focus:border-cyan-400"
                          />
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-300">
                          ₹{h.avgPriceInr.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-100">
                          ₹{val.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-cyan-300">
                          {weight.toFixed(1)}%
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <button
                            type="button"
                            onClick={() => void onRemoveHolding(h.id)}
                            aria-label={`Remove ${h.ticker}`}
                            className="p-1.5 text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right: Sector Allocation + Add Holding Form (5 cols) */}
        <div className="xl:col-span-5 space-y-5">
          <div className="bg-[#0c1829] border border-[#1b2e4b] rounded-xl p-5 space-y-4">
            <h3 className="text-base font-semibold text-slate-100">Sector Diversification</h3>
            {summary.sectorBreakdown.length > 0 ? (
              <SectorAllocationChart breakdown={summary.sectorBreakdown} />
            ) : (
              <p className="text-xs text-slate-400">Add positions to visualize sector weights.</p>
            )}
          </div>

          <form
            onSubmit={handleAdd}
            className="bg-[#0c1829] border border-[#1b2e4b] rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-100">Add Simulated Position</h3>
              <button
                type="button"
                onClick={() => setCustomMode(!customMode)}
                className="text-xs text-cyan-300 hover:text-cyan-200 cursor-pointer"
              >
                {customMode ? 'Pick Sample Stock' : 'Enter Custom Ticker'}
              </button>
            </div>

            {!customMode ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] text-slate-400 mb-1">Company (Sample Price)</label>
                  <select
                    value={selectedSampleTicker}
                    onChange={(e) => setSelectedSampleTicker(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-[#07111e] border border-[#1b2e4b] rounded-lg text-slate-100 focus:outline-none focus:border-cyan-400"
                  >
                    {SAMPLE_COMPANIES.map((c) => (
                      <option key={c.ticker} value={c.ticker}>
                        {c.ticker} — ₹{c.samplePriceInr.toFixed(0)} ({c.sector})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Shares</label>
                  <input
                    type="number"
                    min={1}
                    value={sharesInput}
                    onChange={(e) => setSharesInput(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-[#07111e] border border-[#1b2e4b] rounded-lg text-slate-100 focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">NSE/BSE Ticker</label>
                  <input
                    type="text"
                    value={customTicker}
                    onChange={(e) => setCustomTicker(e.target.value)}
                    placeholder="e.g. BAJFINANCE"
                    className="w-full px-3 py-2 text-xs font-mono bg-[#07111e] border border-[#1b2e4b] rounded-lg text-slate-100 focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Sector</label>
                  <input
                    type="text"
                    value={customSector}
                    onChange={(e) => setCustomSector(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-[#07111e] border border-[#1b2e4b] rounded-lg text-slate-100 focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Shares</label>
                  <input
                    type="number"
                    min={1}
                    value={sharesInput}
                    onChange={(e) => setSharesInput(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-[#07111e] border border-[#1b2e4b] rounded-lg text-slate-100 focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Sim Price (₹)</label>
                  <input
                    type="number"
                    min={1}
                    step="0.01"
                    value={customPrice}
                    onChange={(e) => setCustomPrice(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-[#07111e] border border-[#1b2e4b] rounded-lg text-slate-100 focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div className="col-span-2 grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Company Name</label>
                    <input
                      type="text"
                      value={customName}
                      onChange={(e) => setCustomName(e.target.value)}
                      placeholder="Optional"
                      className="w-full px-3 py-2 text-xs bg-[#07111e] border border-[#1b2e4b] rounded-lg text-slate-100 focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Est. Beta (0–5)</label>
                    <input
                      type="number"
                      min={0}
                      max={5}
                      step="0.05"
                      value={customBeta}
                      onChange={(e) => setCustomBeta(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono bg-[#07111e] border border-[#1b2e4b] rounded-lg text-slate-100 focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                </div>
              </div>
            )}

            {formError && <p className="text-xs text-rose-400">{formError}</p>}

            <button
              type="submit"
              disabled={isMutating}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-500 text-slate-950 hover:bg-emerald-400 disabled:opacity-60 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {isMutating ? 'Adding Position...' : 'Add to Simulated Portfolio'}
            </button>
          </form>
        </div>
      </div>

      {riskError && (
        <div className="bg-rose-500/10 border border-rose-500/40 rounded-xl p-4 flex items-start gap-3 text-sm text-rose-200">
          <AlertTriangle className="w-4 h-4 text-rose-400 mt-0.5 shrink-0" />
          <div>{riskError}</div>
        </div>
      )}

      {/* Risk Manager AI Assessment */}
      {riskResult && (
        <div className="bg-[#0c1829] border border-cyan-500/30 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-cyan-400" />
              <h3 className="text-base font-semibold text-slate-100">
                07. Risk Manager Educational Assessment
              </h3>
            </div>
            <span className="text-xs font-mono text-cyan-300">
              {riskResult.quantitativeMetrics.diversificationLabel}
            </span>
          </div>

          <p className="text-sm text-slate-200 leading-relaxed">
            {riskResult.agentAssessment.overallRiskSummary}
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="bg-[#07111e] border border-[#1b2e4b] rounded-lg p-4 space-y-2">
              <div className="font-semibold text-amber-300">Concentration Observations</div>
              <ul className="space-y-1.5 text-slate-300 leading-relaxed">
                {riskResult.agentAssessment.concentrationWarnings.map((w, i) => (
                  <li key={i}>· {w}</li>
                ))}
              </ul>
            </div>
            <div className="bg-[#07111e] border border-[#1b2e4b] rounded-lg p-4 space-y-2">
              <div className="font-semibold text-cyan-300">Beta & Volatility Sensitivity</div>
              <p className="text-slate-300 leading-relaxed">
                {riskResult.agentAssessment.volatilityNotes}
              </p>
            </div>
            <div className="bg-[#07111e] border border-[#1b2e4b] rounded-lg p-4 space-y-2">
              <div className="font-semibold text-emerald-300">Educational Diversification Ideas</div>
              <ul className="space-y-1.5 text-slate-300 leading-relaxed">
                {riskResult.agentAssessment.educationalSuggestions.map((s, i) => (
                  <li key={i}>· {s}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
