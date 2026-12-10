import React, { useMemo, useState } from 'react';
import { FolderOpen, History, Search, Trash2 } from 'lucide-react';
import type { SavedResearchReport } from '../types/signalx.ts';

interface ResearchHistoryViewProps {
  reports: SavedResearchReport[];
  isSignedIn: boolean;
  isLoading: boolean;
  onOpenReport: (report: SavedResearchReport) => void;
  onDeleteReport: (reportId: string) => Promise<void>;
  onSignIn: () => Promise<void>;
}

export const ResearchHistoryView: React.FC<ResearchHistoryViewProps> = ({
  reports,
  isSignedIn,
  isLoading,
  onOpenReport,
  onDeleteReport,
  onSignIn,
}) => {
  const [filterText, setFilterText] = useState('');

  const filtered = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return reports;
    return reports.filter(
      (r) =>
        r.ticker.toLowerCase().includes(q) ||
        r.companyName.toLowerCase().includes(q) ||
        r.sector.toLowerCase().includes(q),
    );
  }, [reports, filterText]);

  return (
    <div className="space-y-6">
      <div className="bg-[#0c1829] border border-[#1b2e4b] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs text-slate-400">
            {isSignedIn ? 'Cloud Persistent Research Archive' : 'Current Session Research History'}
          </div>
          <h2 className="text-xl font-bold text-slate-100 mt-0.5">Saved Research History</h2>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter saved reports..."
              className="pl-9 pr-3 py-2 text-xs bg-[#07111e] border border-[#1b2e4b] rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
            />
          </div>
          {!isSignedIn && (
            <button
              type="button"
              onClick={() => void onSignIn()}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In to Sync Cloud History
            </button>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="bg-[#0c1829] border border-[#1b2e4b] rounded-xl p-8 text-center text-sm text-slate-400">
          Loading saved research reports...
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-[#0c1829] border border-[#1b2e4b] rounded-xl p-10 text-center space-y-2">
          <History className="w-8 h-8 text-cyan-400 mx-auto" />
          <h3 className="text-base font-semibold text-slate-100">No Saved Reports Yet</h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
            Run a Multi-Agent Analysis on any Indian stock from the Market Overview or Company Research
            desk, then click Save Report to store it here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((rep) => (
            <div
              key={rep.id}
              className="bg-[#0c1829] border border-[#1b2e4b] rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-cyan-400/40 transition-colors"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-cyan-300">{rep.ticker}</span>
                    <span aria-hidden="true">·</span>
                    <span>{rep.sector}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{rep.forecastHorizon}</span>
                  </div>
                  <span className="font-mono text-[11px]">
                    {new Date(rep.createdAtMs).toLocaleDateString('en-IN')}
                  </span>
                </div>

                <h3 className="text-base font-semibold text-slate-100">{rep.companyName}</h3>
                <p className="text-xs text-slate-300 line-clamp-3 leading-relaxed">
                  {rep.judgeConclusion}
                </p>
              </div>

              <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#1b2e4b]">
                <div className="text-xs font-mono text-slate-400 tabular-nums">
                  {rep.judgeStance} · Base {rep.forecastBasePct > 0 ? '+' : ''}
                  {rep.forecastBasePct}%/yr
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void onDeleteReport(rep.id)}
                    aria-label={`Delete ${rep.ticker} report`}
                    className="p-2 text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenReport(rep)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#07111e] border border-[#1b2e4b] text-cyan-300 hover:border-cyan-400/50 transition-colors cursor-pointer"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    Open Report
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
