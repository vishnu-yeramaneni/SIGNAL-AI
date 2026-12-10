import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookmarkCheck,
  CheckCircle2,
  ExternalLink,
  FileSearch,
  Loader2,
  MessageSquare,
  Play,
  Plus,
  Scale,
  Send,
  ShieldAlert,
  Trash2,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react';
import type {
  AgentStageId,
  AgentStageState,
  DeskNote,
  ForecastHorizon,
  MultiAgentAnalysisResult,
  SampleCompany,
  WsConnectionStatus,
} from '../types/signalx.ts';
import { ForecastConeChart, PriceTrajectoryChart } from './InteractiveCharts.tsx';

interface CompanyResearchViewProps {
  sampleCompany: SampleCompany | null;
  customTarget: { ticker: string; companyName: string } | null;
  analysis: MultiAgentAnalysisResult | null;
  isAnalyzing: boolean;
  analysisError: string | null;
  agentStages: Record<AgentStageId, AgentStageState>;
  horizon: ForecastHorizon;
  useWebGrounding: boolean;
  isSignedIn: boolean;
  isSavingReport: boolean;
  savedReportId: string | null;
  wsStatus: WsConnectionStatus;
  activeResearchers: number;
  deskNotes: DeskNote[];
  defaultAuthorName: string;
  onChangeHorizon: (h: ForecastHorizon) => void;
  onToggleWebGrounding: (val: boolean) => void;
  onRunAnalysis: () => void;
  onSaveReport: () => void;
  onAddDeskNote: (text: string, author: string) => boolean;
  onDeleteDeskNote: (noteId: string) => boolean;
  onReconnectWs: () => void;
  onAddToSimulatedPortfolio: (ticker: string, companyName: string, sector: string, priceInr: number, beta: number) => void;
}

const AGENT_LABELS: Array<{ id: AgentStageId; name: string; role: string }> = [
  { id: 'research', name: 'Research Agent', role: 'Dossier & Context' },
  { id: 'bull', name: 'Bull Agent', role: 'Growth Thesis' },
  { id: 'bear', name: 'Bear Agent', role: 'Risk Critique' },
  { id: 'judge', name: 'Judge Agent', role: 'Balanced Verdict' },
  { id: 'forecast', name: 'Forecast Engine', role: 'Scenario Cone' },
  { id: 'factcheck', name: 'Fact Checker', role: 'Source Audit' },
];

export const CompanyResearchView: React.FC<CompanyResearchViewProps> = ({
  sampleCompany,
  customTarget,
  analysis,
  isAnalyzing,
  analysisError,
  agentStages,
  horizon,
  useWebGrounding,
  isSignedIn,
  isSavingReport,
  savedReportId,
  wsStatus,
  activeResearchers,
  deskNotes,
  defaultAuthorName,
  onChangeHorizon,
  onToggleWebGrounding,
  onRunAnalysis,
  onSaveReport,
  onAddDeskNote,
  onDeleteDeskNote,
  onReconnectWs,
  onAddToSimulatedPortfolio,
}) => {
  const [activeTab, setActiveTab] = useState<'debate' | 'forecast' | 'factcheck'>('debate');
  const [noteAuthor, setNoteAuthor] = useState(defaultAuthorName);
  const [noteDraft, setNoteDraft] = useState('');

  useEffect(() => {
    setNoteAuthor(defaultAuthorName);
  }, [defaultAuthorName]);

  const handleSubmitNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteDraft.trim()) return;
    const sent = onAddDeskNote(noteDraft, noteAuthor);
    if (sent) {
      setNoteDraft('');
    }
  };

  const ticker = sampleCompany?.ticker ?? customTarget?.ticker ?? 'TCS';
  const companyName = sampleCompany?.name ?? customTarget?.companyName ?? ticker;
  const sector = sampleCompany?.sector ?? analysis?.sector ?? 'Indian Equities';
  const exchange = sampleCompany?.exchange ?? analysis?.exchange ?? 'NSE/BSE';

  return (
    <div className="space-y-6">
      {/* Company Desk Header */}
      <div className="bg-[#0c1829] border border-[#1b2e4b] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span className="font-mono font-semibold text-cyan-300">{ticker}</span>
            <span aria-hidden="true">·</span>
            <span>{exchange}</span>
            <span aria-hidden="true">·</span>
            <span>{sector}</span>
            <span aria-hidden="true">·</span>
            <span>
              {analysis
                ? analysis.dataMode === 'grounded_web'
                  ? 'Web Grounded Research'
                  : 'Sample Context Research'
                : sampleCompany
                  ? 'Sample Baseline Loaded'
                  : 'Custom Ticker Lookup'}
            </span>
          </div>
          <h2 className="text-xl font-bold text-slate-100">{companyName}</h2>
        </div>

        {/* Desk Controls */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Horizon selector */}
          <div className="flex items-center gap-1 p-1 bg-[#07111e] border border-[#1b2e4b] rounded-lg">
            {(['1Y', '3Y', '5Y'] as const).map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => onChangeHorizon(h)}
                disabled={isAnalyzing}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  horizon === h
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {h}
              </button>
            ))}
          </div>

          {/* Grounding toggle */}
          <button
            type="button"
            onClick={() => onToggleWebGrounding(!useWebGrounding)}
            disabled={isAnalyzing}
            className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              useWebGrounding
                ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                : 'bg-[#07111e] border-[#1b2e4b] text-slate-300 hover:text-slate-100'
            }`}
          >
            {useWebGrounding ? 'Web Search Grounding: On' : 'Sample Context Only'}
          </button>

          {sampleCompany && (
            <button
              type="button"
              onClick={() =>
                onAddToSimulatedPortfolio(
                  sampleCompany.ticker,
                  sampleCompany.name,
                  sampleCompany.sector,
                  sampleCompany.samplePriceInr,
                  sampleCompany.beta,
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[#07111e] border border-[#1b2e4b] text-slate-200 hover:border-cyan-400/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-cyan-400" />
              Add to Sim Portfolio
            </button>
          )}

          {analysis && (
            <button
              type="button"
              onClick={onSaveReport}
              disabled={isSavingReport || Boolean(savedReportId)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#07111e] border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/10 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookmarkCheck className="w-3.5 h-3.5" />
              {savedReportId
                ? 'Saved to History'
                : isSavingReport
                  ? 'Saving...'
                  : isSignedIn
                    ? 'Save Report'
                    : 'Sign In & Save'}
            </button>
          )}

          <button
            type="button"
            onClick={onRunAnalysis}
            disabled={isAnalyzing}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-cyan-500 text-slate-950 hover:bg-cyan-400 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Running 6 Agents...
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                Run Multi-Agent Analysis
              </>
            )}
          </button>
        </div>
      </div>

      {/* 6-Agent Pipeline Telemetry Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {AGENT_LABELS.map((ag) => {
          const state = agentStages[ag.id];
          return (
            <div
              key={ag.id}
              className={`rounded-xl border px-3.5 py-3 transition-colors ${
                state === 'running'
                  ? 'bg-cyan-500/10 border-cyan-400/50'
                  : state === 'done'
                    ? 'bg-emerald-500/10 border-emerald-500/40'
                    : 'bg-[#0c1829] border-[#1b2e4b]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-100 truncate">{ag.name}</span>
                {state === 'running' && <Loader2 className="w-3.5 h-3.5 text-cyan-400 animate-spin shrink-0" />}
                {state === 'done' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                {state === 'running' ? 'Analyzing...' : state === 'done' ? 'Completed' : ag.role}
              </div>
            </div>
          );
        })}
      </div>

      {analysisError && (
        <div className="bg-rose-500/10 border border-rose-500/40 rounded-xl p-4 flex items-start gap-3 text-sm text-rose-200">
          <AlertTriangle className="w-4 h-4 text-rose-400 mt-0.5 shrink-0" />
          <div>{analysisError}</div>
        </div>
      )}

      {/* Company Sample Baseline Chart + Indicators (when viewing a sample company) */}
      {sampleCompany && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-7">
            <PriceTrajectoryChart ticker={sampleCompany.ticker} seriesByRange={sampleCompany.priceSeries} />
          </div>
          <div className="lg:col-span-5 bg-[#0c1829] border border-[#1b2e4b] rounded-xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="text-xs text-slate-400">Company Baseline · Sample Data</div>
              <p className="text-sm text-slate-200 leading-relaxed">{sampleCompany.overview}</p>
              <p className="text-xs text-slate-400 leading-relaxed">
                <span className="text-slate-300 font-medium">Illustrative Revenue Mix:</span>{' '}
                {sampleCompany.revenueMix}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {sampleCompany.keyIndicators.map((ind) => (
                <div key={ind.label} className="bg-[#07111e] border border-[#1b2e4b] rounded-lg p-3">
                  <div className="text-[11px] text-slate-400">{ind.label}</div>
                  <div className="text-sm font-semibold text-slate-100 font-mono tabular-nums mt-0.5">
                    {ind.value}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Multi-Agent Analysis Workspace */}
      {!analysis && !isAnalyzing && (
        <div className="bg-[#0c1829] border border-[#1b2e4b] rounded-xl p-8 text-center space-y-3">
          <FileSearch className="w-8 h-8 text-cyan-400 mx-auto" />
          <h3 className="text-base font-semibold text-slate-100">
            Ready to Analyze {companyName} ({ticker})
          </h3>
          <p className="text-sm text-slate-400 max-w-xl mx-auto leading-relaxed">
            Click <span className="text-cyan-300 font-medium">Run Multi-Agent Analysis</span> to dispatch the
            Research, Bull, Bear, Judge, Forecast, and Fact Checker agents on {ticker}.
          </p>
        </div>
      )}

      {analysis && (
        <div className="space-y-5">
          {/* Sub-navigation Tabs */}
          <div className="flex items-center gap-2 border-b border-[#1b2e4b] pb-3 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('debate')}
              className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'debate'
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Research & Bull vs Bear Debate
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('forecast')}
              className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'forecast'
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Hypothetical Forecast ({analysis.forecastEngine.horizon})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('factcheck')}
              className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'factcheck'
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Fact Checker & Citations ({analysis.sources.length})
            </button>
          </div>

          {activeTab === 'debate' && (
            <div className="space-y-6">
              {/* Research Agent Dossier */}
              <div className="bg-[#0c1829] border border-[#1b2e4b] rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-slate-100">01. Research Agent Dossier</h3>
                  <span className="text-xs text-slate-400 font-mono">
                    {analysis.dataMode === 'grounded_web'
                      ? `${analysis.sources.length} Verified Web Sources`
                      : 'Educational Context Mode'}
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-sm text-slate-300 leading-relaxed">
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-cyan-300">Business & Revenue Drivers</div>
                    <p>{analysis.researchAgent.companyOverview}</p>
                  </div>
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-cyan-300">Financial Indicators</div>
                    <p>{analysis.researchAgent.financialIndicatorsSummary}</p>
                  </div>
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-cyan-300">Verified Developments</div>
                    <p>{analysis.researchAgent.recentDevelopments}</p>
                  </div>
                </div>
                {analysis.researchAgent.keyMetricsCited.length > 0 && (
                  <div className="pt-3 border-t border-[#1b2e4b] flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-slate-300 font-mono">
                    {analysis.researchAgent.keyMetricsCited.map((m, idx) => (
                      <span key={idx}>• {m}</span>
                    ))}
                  </div>
                )}
              </div>

              {/* Bull vs Bear Side-by-Side Comparison */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Bull Agent */}
                <div className="bg-[#0c1829] border border-emerald-500/30 rounded-xl p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 text-emerald-400" />
                      <h3 className="text-base font-semibold text-emerald-300">02. Bull Agent Case</h3>
                    </div>
                    <span className="text-xs text-emerald-400/80">Constructive Arguments</span>
                  </div>
                  <p className="text-sm text-slate-200 leading-relaxed">{analysis.bullAgent.coreThesis}</p>
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-slate-300">Supporting Arguments</div>
                    <ul className="space-y-2 text-xs text-slate-300 leading-relaxed">
                      {analysis.bullAgent.arguments.map((arg, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="text-emerald-400 font-mono mt-0.5">+</span>
                          <span>{arg}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="pt-3 border-t border-[#1b2e4b] space-y-1.5">
                    <div className="text-xs font-semibold text-slate-300">Key Catalysts to Watch</div>
                    <ul className="space-y-1 text-xs text-slate-400">
                      {analysis.bullAgent.catalysts.map((cat, idx) => (
                        <li key={idx}>· {cat}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Bear Agent */}
                <div className="bg-[#0c1829] border border-rose-500/30 rounded-xl p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <TrendingDown className="w-4 h-4 text-rose-400" />
                      <h3 className="text-base font-semibold text-rose-300">03. Bear Agent Critique</h3>
                    </div>
                    <span className="text-xs text-rose-400/80">Downside Risks</span>
                  </div>
                  <p className="text-sm text-slate-200 leading-relaxed">{analysis.bearAgent.coreThesis}</p>
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-slate-300">Primary Risk Factors</div>
                    <ul className="space-y-2 text-xs text-slate-300 leading-relaxed">
                      {analysis.bearAgent.risks.map((risk, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="text-rose-400 font-mono mt-0.5">-</span>
                          <span>{risk}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="pt-3 border-t border-[#1b2e4b] space-y-1.5">
                    <div className="text-xs font-semibold text-slate-300">Opposing Counter-Evidence</div>
                    <ul className="space-y-1 text-xs text-slate-400">
                      {analysis.bearAgent.counterEvidence.map((ce, idx) => (
                        <li key={idx}>· {ce}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              {/* Judge Agent Comparative Conclusion */}
              <div className="bg-[#0c1829] border border-cyan-500/30 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Scale className="w-4 h-4 text-cyan-400" />
                    <h3 className="text-base font-semibold text-slate-100">04. Judge Agent Synthesis</h3>
                  </div>
                  <div className="text-xs font-semibold text-cyan-300 font-mono">
                    Research Balance: {analysis.judgeAgent.stance}
                  </div>
                </div>
                <p className="text-sm text-slate-200 leading-relaxed">
                  {analysis.judgeAgent.comparativeConclusion}
                </p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 text-xs">
                  <div className="bg-[#07111e] border border-[#1b2e4b] rounded-lg p-3.5 space-y-1">
                    <div className="font-semibold text-emerald-300">Weight Given to Bull Evidence</div>
                    <p className="text-slate-300 leading-relaxed">{analysis.judgeAgent.bullWeightNote}</p>
                  </div>
                  <div className="bg-[#07111e] border border-[#1b2e4b] rounded-lg p-3.5 space-y-1">
                    <div className="font-semibold text-rose-300">Weight Given to Bear Risks</div>
                    <p className="text-slate-300 leading-relaxed">{analysis.judgeAgent.bearWeightNote}</p>
                  </div>
                  <div className="bg-[#07111e] border border-[#1b2e4b] rounded-lg p-3.5 space-y-1">
                    <div className="font-semibold text-cyan-300">What Would Shift the Conclusion</div>
                    <p className="text-slate-300 leading-relaxed">{analysis.judgeAgent.whatWouldChangeView}</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'forecast' && (
            <div className="space-y-5">
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl px-4 py-3 flex items-start gap-3 text-xs text-amber-200">
                <ShieldAlert className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
                <div>
                  <span className="font-semibold">Hypothetical Educational Scenario:</span>{' '}
                  {analysis.forecastEngine.disclaimer}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7">
                  <ForecastConeChart
                    horizon={analysis.forecastEngine.horizon}
                    bearPct={analysis.forecastEngine.bearCaseAnnualizedPct}
                    basePct={analysis.forecastEngine.baseCaseAnnualizedPct}
                    bullPct={analysis.forecastEngine.bullCaseAnnualizedPct}
                  />
                </div>

                <div className="lg:col-span-5 bg-[#0c1829] border border-[#1b2e4b] rounded-xl p-5 space-y-4">
                  <h3 className="text-base font-semibold text-slate-100">
                    05. Forecast Engine Assumptions ({analysis.forecastEngine.horizon})
                  </h3>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="bg-[#07111e] border border-rose-500/30 rounded-lg p-3">
                      <div className="text-[11px] text-slate-400">Bear Scenario</div>
                      <div className="text-base font-semibold text-rose-400 font-mono tabular-nums mt-0.5">
                        {analysis.forecastEngine.bearCaseAnnualizedPct > 0 ? '+' : ''}
                        {analysis.forecastEngine.bearCaseAnnualizedPct}%
                      </div>
                      <div className="text-[10px] text-slate-500">Annualized</div>
                    </div>
                    <div className="bg-[#07111e] border border-cyan-500/30 rounded-lg p-3">
                      <div className="text-[11px] text-slate-400">Base Scenario</div>
                      <div className="text-base font-semibold text-cyan-300 font-mono tabular-nums mt-0.5">
                        {analysis.forecastEngine.baseCaseAnnualizedPct > 0 ? '+' : ''}
                        {analysis.forecastEngine.baseCaseAnnualizedPct}%
                      </div>
                      <div className="text-[10px] text-slate-500">Annualized</div>
                    </div>
                    <div className="bg-[#07111e] border border-emerald-500/30 rounded-lg p-3">
                      <div className="text-[11px] text-slate-400">Bull Scenario</div>
                      <div className="text-base font-semibold text-emerald-400 font-mono tabular-nums mt-0.5">
                        {analysis.forecastEngine.bullCaseAnnualizedPct > 0 ? '+' : ''}
                        {analysis.forecastEngine.bullCaseAnnualizedPct}%
                      </div>
                      <div className="text-[10px] text-slate-500">Annualized</div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-slate-300">Core Model Assumptions</div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {analysis.forecastEngine.assumptions}
                    </p>
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-[#1b2e4b]">
                    <div className="text-xs font-semibold text-slate-300">Key Uncertainty Drivers</div>
                    <ul className="space-y-1 text-xs text-slate-400">
                      {analysis.forecastEngine.keyUncertaintyDrivers.map((u, idx) => (
                        <li key={idx}>· {u}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'factcheck' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Fact Checker Audit Table */}
              <div className="lg:col-span-8 bg-[#0c1829] border border-[#1b2e4b] rounded-xl p-5 space-y-4">
                <div>
                  <h3 className="text-base font-semibold text-slate-100">06. Fact Checker Claim Audit</h3>
                  <p className="text-xs text-slate-400 mt-1">{analysis.factChecker.verdictSummary}</p>
                </div>

                <div className="divide-y divide-[#1b2e4b]/70">
                  {analysis.factChecker.checks.map((chk, idx) => {
                    const isVerified = chk.status === 'Verified by Source';
                    const isFlagged = chk.status === 'Unverified / Flagged';
                    return (
                      <div key={idx} className="py-3.5 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-medium text-slate-100">{chk.claim}</span>
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-medium shrink-0 ${
                              isVerified
                                ? 'text-emerald-400'
                                : isFlagged
                                  ? 'text-rose-400'
                                  : 'text-amber-300'
                            }`}
                          >
                            {isVerified ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <AlertTriangle className="w-3.5 h-3.5" />
                            )}
                            {chk.status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 leading-relaxed">{chk.evidenceNote}</p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Verified Source References */}
              <div className="lg:col-span-4 bg-[#0c1829] border border-[#1b2e4b] rounded-xl p-5 space-y-4">
                <div>
                  <h3 className="text-base font-semibold text-slate-100">Source References</h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Only real URLs retrieved via search grounding are displayed here.
                  </p>
                </div>

                {analysis.sources.length > 0 ? (
                  <ul className="space-y-2.5">
                    {analysis.sources.map((src) => (
                      <li
                        key={src.url}
                        className="bg-[#07111e] border border-[#1b2e4b] rounded-lg p-3 hover:border-cyan-400/40 transition-colors"
                      >
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-start justify-between gap-2 text-xs text-cyan-300 hover:text-cyan-200"
                        >
                          <span className="font-medium leading-snug">{src.title}</span>
                          <ExternalLink className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        </a>
                        <div className="text-[11px] text-slate-500 truncate mt-1 font-mono">
                          {src.url}
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="bg-[#07111e] border border-[#1b2e4b] rounded-lg p-4 text-xs text-slate-400 leading-relaxed">
                    No external web citations were attached to this run (Sample Context mode or grounding
                    returned no web snippets). Verify primary figures against NSE/BSE corporate filings before
                    citing.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Live Collaborative Desk Notes Room (WebSocket) */}
      <div className="bg-[#0c1829] border border-[#1b2e4b] rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-cyan-400" />
            <h3 className="text-base font-semibold text-slate-100">
              Live Collaborative Desk Notes · {ticker} Room
            </h3>
          </div>
          <div className="flex items-center gap-3 text-xs">
            {wsStatus === 'connected' ? (
              <span className="inline-flex items-center gap-1.5 text-emerald-300 font-mono tabular-nums">
                <Users className="w-3.5 h-3.5 text-emerald-400" />
                {activeResearchers} {activeResearchers === 1 ? 'analyst' : 'analysts'} in room
              </span>
            ) : (
              <button
                type="button"
                onClick={onReconnectWs}
                className="text-amber-300 hover:text-amber-200 underline cursor-pointer"
              >
                WebSocket {wsStatus} — Reconnect
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleSubmitNote} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={noteAuthor}
            onChange={(e) => setNoteAuthor(e.target.value)}
            maxLength={60}
            aria-label="Researcher display name"
            placeholder="Your desk alias"
            className="sm:w-44 bg-[#07111e] border border-[#1b2e4b] rounded-lg px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60"
          />
          <input
            type="text"
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            maxLength={500}
            aria-label={`Post live research note for ${ticker}`}
            placeholder={`Share a live thesis observation or filing check on ${ticker}...`}
            className="flex-1 bg-[#07111e] border border-[#1b2e4b] rounded-lg px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60"
          />
          <button
            type="submit"
            disabled={wsStatus !== 'connected' || noteDraft.trim().length === 0}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-cyan-500 text-slate-950 hover:bg-cyan-400 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            Post Note
          </button>
        </form>

        {deskNotes.length > 0 ? (
          <ul className="divide-y divide-[#1b2e4b]/70">
            {deskNotes.map((note) => (
              <li key={note.id} className="py-3 flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <span className="font-semibold text-cyan-300">{note.author}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {new Date(note.createdAtIso).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed break-words">{note.text}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteDeskNote(note.id)}
                  aria-label="Delete desk note"
                  className="p-1.5 text-slate-500 hover:text-rose-400 transition-colors shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-slate-500">
            No live notes in the {ticker} desk room yet. Notes posted here sync instantly via WebSocket to connected analysts viewing {ticker}.
          </p>
        )}
      </div>
    </div>
  );
};
