import React, { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowRight, ArrowUpRight, Search, Sparkles } from 'lucide-react';
import { SAMPLE_COMPANIES, SAMPLE_MARKET_BENCHMARKS } from '../data/indianCompanies.ts';
import type { SampleCompany } from '../types/signalx.ts';
import { PriceTrajectoryChart } from './InteractiveCharts.tsx';

interface MarketOverviewViewProps {
  selectedTicker: string;
  onSelectCompany: (company: SampleCompany) => void;
  onLaunchCustomResearch: (ticker: string, companyName: string) => void;
}

export const MarketOverviewView: React.FC<MarketOverviewViewProps> = ({
  selectedTicker,
  onSelectCompany,
  onLaunchCustomResearch,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [sectorFilter, setSectorFilter] = useState<string>('All');

  const sectors = useMemo(() => {
    const unique = Array.from(new Set(SAMPLE_COMPANIES.map((c) => c.sector)));
    return ['All', ...unique];
  }, []);

  const filteredCompanies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return SAMPLE_COMPANIES.filter((c) => {
      const matchesSector = sectorFilter === 'All' || c.sector === sectorFilter;
      const matchesQuery =
        !q ||
        c.ticker.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.sector.toLowerCase().includes(q);
      return matchesSector && matchesQuery;
    });
  }, [searchQuery, sectorFilter]);

  const activeCompany = useMemo(
    () => SAMPLE_COMPANIES.find((c) => c.ticker === selectedTicker) ?? SAMPLE_COMPANIES[0],
    [selectedTicker],
  );

  const normalizedCustomTicker = searchQuery.trim().toUpperCase().replace(/[^A-Z0-9._-]/g, '');
  const hasExactSampleMatch = SAMPLE_COMPANIES.some((c) => c.ticker === normalizedCustomTicker);

  return (
    <div className="space-y-6">
      {/* Educational & Data Source Disclosure */}
      <div className="bg-[#0c1829] border border-[#1b2e4b] rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-slate-300 leading-relaxed">
          <span className="font-semibold text-cyan-300">Educational Research Workspace</span>
          <span className="mx-2 text-slate-500" aria-hidden="true">·</span>
          Market overview benchmarks and baseline tables below use clearly labeled{' '}
          <span className="text-slate-100 font-medium">Sample Data</span>. Run Multi-Agent Research on any
          NSE/BSE ticker to retrieve live Google Search-grounded citations.
        </div>
        <div className="text-xs text-slate-400 font-mono whitespace-nowrap">
          Educational Only · Not Investment Advice
        </div>
      </div>

      {/* Market Overview Benchmark Strip */}
      <section aria-label="Sample Indian Market Benchmarks" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {SAMPLE_MARKET_BENCHMARKS.map((bm) => {
          const isUp = bm.changePct >= 0;
          return (
            <div
              key={bm.name}
              className="bg-[#0c1829] border border-[#1b2e4b] rounded-xl p-4 space-y-1.5"
            >
              <div className="text-xs text-slate-400">{bm.name}</div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-lg font-semibold text-slate-100 font-mono tabular-nums">
                  {bm.level}
                </span>
                <span
                  className={`inline-flex items-center gap-1 text-xs font-mono tabular-nums ${
                    isUp ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {isUp ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
                  {isUp ? '+' : ''}
                  {bm.changePct.toFixed(2)}%
                </span>
              </div>
            </div>
          );
        })}
      </section>

      {/* Main Split: Interactive Trajectory Spotlight + Company Search & Coverage */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Spotlight Chart & Sample Indicators (5 cols) */}
        <div className="xl:col-span-5 space-y-4">
          <PriceTrajectoryChart ticker={activeCompany.ticker} seriesByRange={activeCompany.priceSeries} />

          <div className="bg-[#0c1829] border border-[#1b2e4b] rounded-xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-xs text-slate-400">
                  {activeCompany.exchange} · {activeCompany.sector} · Sample Baseline
                </div>
                <h3 className="text-base font-semibold text-slate-100 mt-1">{activeCompany.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => onSelectCompany(activeCompany)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open Research Desk
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">{activeCompany.overview}</p>

            <div className="grid grid-cols-2 gap-3 pt-1">
              {activeCompany.keyIndicators.map((ind) => (
                <div
                  key={ind.label}
                  className="bg-[#07111e] border border-[#1b2e4b] rounded-lg px-3.5 py-2.5"
                >
                  <div className="text-[11px] text-slate-400">{ind.label}</div>
                  <div className="text-sm font-semibold text-slate-100 font-mono tabular-nums mt-0.5">
                    {ind.value}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate mt-0.5">{ind.context}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Company Search & NSE/BSE Coverage Table (7 cols) */}
        <div className="xl:col-span-7 bg-[#0c1829] border border-[#1b2e4b] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-100">Indian Equity Coverage</h2>
              <p className="text-xs text-slate-400">
                Select a sample company or search any NSE/BSE ticker for autonomous multi-agent research
              </p>
            </div>
          </div>

          {/* Search input & custom ticker trigger */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search NSE/BSE ticker, company, or sector (e.g. TCS, ZOMATO, BAJFINANCE)..."
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-[#07111e] border border-[#1b2e4b] rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
            </div>

            {normalizedCustomTicker.length >= 2 && !hasExactSampleMatch && (
              <button
                type="button"
                onClick={() => onLaunchCustomResearch(normalizedCustomTicker, normalizedCustomTicker)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Research {normalizedCustomTicker}
              </button>
            )}
          </div>

          {/* Sector Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {sectors.map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => setSectorFilter(sec)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  sectorFilter === sec
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                    : 'bg-[#07111e] text-slate-400 border border-[#1b2e4b] hover:text-slate-200'
                }`}
              >
                {sec}
              </button>
            ))}
          </div>

          {/* Coverage Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#1b2e4b] text-[11px] font-medium text-slate-400">
                  <th className="py-2.5 pr-3">Ticker / Company</th>
                  <th className="py-2.5 px-3">Sector</th>
                  <th className="py-2.5 px-3 text-right">Sample Price</th>
                  <th className="py-2.5 px-3 text-right">Change</th>
                  <th className="py-2.5 px-3 text-right">Sample P/E</th>
                  <th className="py-2.5 pl-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1b2e4b]/60 text-xs">
                {filteredCompanies.map((company) => {
                  const isUp = company.sampleChangePct >= 0;
                  const isSelected = company.ticker === activeCompany.ticker;
                  return (
                    <tr
                      key={company.ticker}
                      onClick={() => onSelectCompany(company)}
                      className={`transition-colors cursor-pointer ${
                        isSelected ? 'bg-cyan-500/10' : 'hover:bg-[#13233b]/50'
                      }`}
                    >
                      <td className="py-3 pr-3">
                        <div className="font-mono font-semibold text-slate-100">{company.ticker}</div>
                        <div className="text-[11px] text-slate-400 truncate max-w-[190px]">
                          {company.name}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-slate-300 whitespace-nowrap">{company.sector}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-100">
                        ₹{company.samplePriceInr.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono tabular-nums ${
                          isUp ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {isUp ? '+' : ''}
                        {company.sampleChangePct.toFixed(2)}%
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-300">
                        {company.samplePe.toFixed(1)}x
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectCompany(company);
                          }}
                          className="px-2.5 py-1 text-[11px] font-medium rounded-md bg-[#07111e] border border-[#1b2e4b] text-cyan-300 hover:border-cyan-400/50 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Analyze
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filteredCompanies.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400 space-y-3">
                      <div>No matching sample companies found for &ldquo;{searchQuery}&rdquo;.</div>
                      {normalizedCustomTicker.length >= 2 && (
                        <button
                          type="button"
                          onClick={() => onLaunchCustomResearch(normalizedCustomTicker, normalizedCustomTicker)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors cursor-pointer"
                        >
                          Run Live Multi-Agent Research on {normalizedCustomTicker}
                        </button>
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
