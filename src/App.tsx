import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BarChart3,
  BookOpen,
  History,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  PieChart,
  RefreshCw,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { MarketOverviewView } from './components/MarketOverviewView.tsx';
import { CompanyResearchView } from './components/CompanyResearchView.tsx';
import { PortfolioRiskView } from './components/PortfolioRiskView.tsx';
import { InvestorAssistantView } from './components/InvestorAssistantView.tsx';
import { ResearchHistoryView } from './components/ResearchHistoryView.tsx';
import { DEFAULT_SIMULATED_PORTFOLIO, SAMPLE_COMPANIES } from './data/indianCompanies.ts';
import { useSignalxSocket } from './hooks/useSignalxSocket.ts';
import { auth, signInWithGooglePopup, signOutUser } from './lib/firebase.ts';
import {
  deleteResearchReport,
  ensureUserProfile,
  listAssistantQueries,
  listPortfolioHoldings,
  listResearchReports,
  removePortfolioHolding,
  saveAssistantQuery,
  saveResearchReport,
  upsertPortfolioHolding,
} from './services/firestoreService.ts';
import type {
  AgentStageId,
  AgentStageState,
  AssistantExplanation,
  ForecastHorizon,
  GroundingSource,
  MultiAgentAnalysisResult,
  PortfolioHolding,
  RiskAnalysisResponse,
  SampleCompany,
  SavedResearchReport,
} from './types/signalx.ts';

type NavTab = 'overview' | 'research' | 'portfolio' | 'assistant' | 'history';

const INITIAL_STAGES: Record<AgentStageId, AgentStageState> = {
  research: 'idle',
  bull: 'idle',
  bear: 'idle',
  judge: 'idle',
  forecast: 'idle',
  factcheck: 'idle',
};

function parseSourceRef(raw: string): GroundingSource | null {
  const match = raw.match(/^(.*)\s\((https?:\/\/[^)]+)\)$/);
  if (match) {
    return { title: match[1].trim(), url: match[2].trim() };
  }
  return null;
}

function SignalxWorkspace() {
  const [activeNav, setActiveNav] = useState<NavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Firebase Auth state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Company Research state
  const [selectedSampleCompany, setSelectedSampleCompany] = useState<SampleCompany | null>(SAMPLE_COMPANIES[0]);
  const [customTarget, setCustomTarget] = useState<{ ticker: string; companyName: string } | null>(null);
  const [horizon, setHorizon] = useState<ForecastHorizon>('3Y');
  const [useWebGrounding, setUseWebGrounding] = useState(true);
  const [analysis, setAnalysis] = useState<MultiAgentAnalysisResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [agentStages, setAgentStages] = useState<Record<AgentStageId, AgentStageState>>(INITIAL_STAGES);
  const [isSavingReport, setIsSavingReport] = useState(false);
  const [savedReportId, setSavedReportId] = useState<string | null>(null);
  const analysisAbortRef = useRef<AbortController | null>(null);
  const analysisRunIdRef = useRef<number>(0);
  const shareSaveTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const activeTicker = selectedSampleCompany?.ticker ?? customTarget?.ticker ?? 'TCS';
  const {
    status: wsStatus,
    activeResearchers,
    deskNotes,
    joinRoom,
    addNote: addDeskNote,
    deleteNote: deleteDeskNote,
    startResearch: startWsResearch,
    cancelResearch: cancelWsResearch,
    reconnect: reconnectWs,
  } = useSignalxSocket(activeTicker);

  useEffect(() => {
    joinRoom(activeTicker);
  }, [activeTicker, joinRoom]);

  // Research History state
  const [savedReports, setSavedReports] = useState<SavedResearchReport[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);

  // Simulated Portfolio & Risk state
  const [holdings, setHoldings] = useState<PortfolioHolding[]>(DEFAULT_SIMULATED_PORTFOLIO);
  const [riskResult, setRiskResult] = useState<RiskAnalysisResponse | null>(null);
  const [isAnalyzingRisk, setIsAnalyzingRisk] = useState(false);
  const [riskError, setRiskError] = useState<string | null>(null);

  // Investor Assistant state
  const [assistantHistory, setAssistantHistory] = useState<AssistantExplanation[]>([]);
  const [isAskingAssistant, setIsAskingAssistant] = useState(false);
  const [assistantError, setAssistantError] = useState<string | null>(null);

  // Auth listener & persistent hydration
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (nextUser) {
        setIsLoadingHistory(true);
        try {
          await ensureUserProfile(nextUser.uid, nextUser.displayName || 'Researcher');
          const [reports, cloudHoldings, queries] = await Promise.all([
            listResearchReports(),
            listPortfolioHoldings(),
            listAssistantQueries(),
          ]);
          setSavedReports(reports);
          if (cloudHoldings.length > 0) {
            setHoldings(cloudHoldings);
          }
          if (queries.length > 0) {
            setAssistantHistory(queries);
          }
        } catch (err) {
          console.error('Failed loading cloud workspace:', err);
        } finally {
          setIsLoadingHistory(false);
        }
      }
    });
    return unsubscribe;
  }, []);

  const handleSignIn = async () => {
    setAuthNotice(null);
    try {
      await signInWithGooglePopup();
    } catch (err) {
      setAuthNotice(err instanceof Error ? err.message : 'Google sign-in was cancelled or blocked.');
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    setSavedReports([]);
    setHoldings(DEFAULT_SIMULATED_PORTFOLIO);
    setAssistantHistory([]);
  };

  const handleSelectCompany = (company: SampleCompany) => {
    analysisAbortRef.current?.abort();
    cancelWsResearch();
    setIsAnalyzing(false);
    setSelectedSampleCompany(company);
    setCustomTarget(null);
    setAnalysis(null);
    setAnalysisError(null);
    setSavedReportId(null);
    setAgentStages(INITIAL_STAGES);
    setActiveNav('research');
  };

  const handleLaunchCustomResearch = (ticker: string, companyName: string) => {
    analysisAbortRef.current?.abort();
    cancelWsResearch();
    setIsAnalyzing(false);
    setSelectedSampleCompany(null);
    setCustomTarget({ ticker, companyName });
    setAnalysis(null);
    setAnalysisError(null);
    setSavedReportId(null);
    setAgentStages(INITIAL_STAGES);
    setActiveNav('research');
  };

  const handleRunAnalysis = useCallback(async () => {
    const ticker = selectedSampleCompany?.ticker ?? customTarget?.ticker ?? 'TCS';
    const companyName = selectedSampleCompany?.name ?? customTarget?.companyName ?? ticker;
    const sector = selectedSampleCompany?.sector ?? 'Indian Equities';
    const exchange = selectedSampleCompany?.exchange ?? 'NSE/BSE';

    const sampleBaselineContext = selectedSampleCompany
      ? `Sample Price: ₹${selectedSampleCompany.samplePriceInr}, Sample P/E: ${selectedSampleCompany.samplePe}x, Sample ROE: ${selectedSampleCompany.sampleRoePct}%, Sample Debt/Equity: ${selectedSampleCompany.sampleDebtToEquity}x, Sample Beta: ${selectedSampleCompany.beta}. Overview: ${selectedSampleCompany.overview} Revenue Mix: ${selectedSampleCompany.revenueMix}`
      : undefined;

    analysisAbortRef.current?.abort();
    cancelWsResearch();
    const controller = new AbortController();
    analysisAbortRef.current = controller;
    const runId = ++analysisRunIdRef.current;

    setIsAnalyzing(true);
    setAnalysisError(null);
    setSavedReportId(null);
    setAgentStages({
      research: 'running',
      bull: 'idle',
      bear: 'idle',
      judge: 'idle',
      forecast: 'idle',
      factcheck: 'idle',
    });

    try {
      if (wsStatus === 'connected') {
        const wsResult = await startWsResearch(
          {
            ticker,
            companyName,
            sector,
            exchange,
            horizon,
            useWebGrounding,
            sampleBaselineContext,
          },
          {
            onAgentStatus: (ag) => {
              if (analysisRunIdRef.current === runId) {
                setAgentStages((prev) => ({ ...prev, [ag]: 'running' }));
              }
            },
            onAgentResult: (ag) => {
              if (analysisRunIdRef.current === runId) {
                setAgentStages((prev) => ({ ...prev, [ag]: 'done' }));
              }
            },
          },
        );
        if (analysisRunIdRef.current === runId) {
          setAnalysis(wsResult);
        }
        return;
      }

      const response = await fetch('/api/research/analyze-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          ticker,
          companyName,
          sector,
          exchange,
          horizon,
          useWebGrounding,
          sampleBaselineContext,
        }),
      });

      if (!response.ok || !response.body) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error(errBody.error || `Research request failed (${response.status})`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let receivedComplete = false;

      const processFrame = (frame: string) => {
        const lines = frame.split(/\r?\n/);
        let eventName = 'message';
        const dataLines: string[] = [];
        for (const line of lines) {
          if (line.startsWith('event:')) eventName = line.slice(6).trim();
          if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
        }
        const dataStr = dataLines.join('\n');
        if (!dataStr) return;
        const payload = JSON.parse(dataStr);

        if (eventName === 'agent_status') {
          const ag = payload.agent as AgentStageId;
          setAgentStages((prev) => ({ ...prev, [ag]: 'running' }));
        } else if (eventName === 'agent_result') {
          const ag = payload.agent as AgentStageId;
          setAgentStages((prev) => ({ ...prev, [ag]: 'done' }));
        } else if (eventName === 'complete') {
          receivedComplete = true;
          setAnalysis(payload as MultiAgentAnalysisResult);
        } else if (eventName === 'error') {
          throw new Error(payload.message || 'Multi-agent pipeline failed.');
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          buffer += decoder.decode();
          break;
        }
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split(/\r?\n\r?\n/);
        buffer = frames.pop() ?? '';

        for (const frame of frames) {
          processFrame(frame);
        }
      }

      if (buffer.trim()) {
        processFrame(buffer);
      }
      if (!receivedComplete) {
        throw new Error('Analysis stream closed before completion. Please retry.');
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      if (analysisRunIdRef.current === runId) {
        setAnalysisError(err instanceof Error ? err.message : 'Unable to complete multi-agent analysis.');
        setAgentStages(INITIAL_STAGES);
      }
    } finally {
      if (analysisRunIdRef.current === runId) {
        setIsAnalyzing(false);
      }
    }
  }, [selectedSampleCompany, customTarget, horizon, useWebGrounding, wsStatus, startWsResearch, cancelWsResearch]);

  const handleSaveReport = async () => {
    if (!analysis) return;
    if (!user) {
      await handleSignIn();
      if (!auth.currentUser) return;
    }
    setIsSavingReport(true);
    try {
      const saved = await saveResearchReport(analysis);
      setSavedReportId(saved.id);
      setSavedReports((prev) => [saved, ...prev]);
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : 'Unable to save report.');
    } finally {
      setIsSavingReport(false);
    }
  };

  const handleOpenSavedReport = (rep: SavedResearchReport) => {
    analysisAbortRef.current?.abort();
    cancelWsResearch();
    setIsAnalyzing(false);
    const matchingSample = SAMPLE_COMPANIES.find((c) => c.ticker === rep.ticker) ?? null;
    setSelectedSampleCompany(matchingSample);
    setCustomTarget(matchingSample ? null : { ticker: rep.ticker, companyName: rep.companyName });
    setHorizon(rep.forecastHorizon);
    setSavedReportId(rep.id);
    setAgentStages({
      research: 'done',
      bull: 'done',
      bear: 'done',
      judge: 'done',
      forecast: 'done',
      factcheck: 'done',
    });
    setAnalysis({
      ticker: rep.ticker,
      companyName: rep.companyName,
      sector: rep.sector,
      exchange: rep.exchange,
      dataMode: rep.dataMode,
      generatedAtIso: new Date(rep.createdAtMs).toISOString(),
      researchAgent: {
        companyOverview: rep.researchSummary,
        financialIndicatorsSummary: 'Loaded from saved research archive.',
        recentDevelopments: 'See saved citations and claims in the Fact Checker tab.',
        keyMetricsCited: [],
      },
      bullAgent: {
        coreThesis: rep.bullThesis,
        arguments: rep.bullPoints,
        catalysts: [],
      },
      bearAgent: {
        coreThesis: rep.bearThesis,
        risks: rep.bearPoints,
        counterEvidence: [],
      },
      judgeAgent: {
        stance: rep.judgeStance,
        comparativeConclusion: rep.judgeConclusion,
        bullWeightNote: 'Evaluated in saved comparative thesis.',
        bearWeightNote: 'Evaluated in saved risk critique.',
        whatWouldChangeView: 'Re-run live multi-agent analysis for updated evidence.',
      },
      forecastEngine: {
        horizon: rep.forecastHorizon,
        disclaimer:
          'Hypothetical educational scenario model only. Past performance and scenario assumptions do not guarantee future market outcomes.',
        bearCaseAnnualizedPct: rep.forecastBearPct,
        baseCaseAnnualizedPct: rep.forecastBasePct,
        bullCaseAnnualizedPct: rep.forecastBullPct,
        assumptions: rep.forecastAssumptions,
        keyUncertaintyDrivers: [],
      },
      factChecker: {
        verdictSummary: rep.factCheckVerdict,
        checks: rep.factChecks.map((fc) => {
          const status = fc.startsWith('[Verified')
            ? 'Verified by Source'
            : fc.startsWith('[Unverified')
              ? 'Unverified / Flagged'
              : 'Needs Primary Filing';
          const claim = fc.replace(/^\[[^\]]+\]\s*/, '');
          return {
            claim,
            status,
            evidenceNote: 'Saved claim verification record.',
          };
        }),
      },
      sources: rep.sourceRefs
        .map(parseSourceRef)
        .filter((s): s is GroundingSource => s !== null),
    });
    setActiveNav('research');
  };

  const handleDeleteSavedReport = async (reportId: string) => {
    if (user) {
      await deleteResearchReport(reportId);
    }
    setSavedReports((prev) => prev.filter((r) => r.id !== reportId));
    if (savedReportId === reportId) setSavedReportId(null);
  };

  // Portfolio handlers
  const handleAddHolding = async (holding: Omit<PortfolioHolding, 'id'>) => {
    const existing = holdings.find((h) => h.ticker === holding.ticker);
    if (existing) {
      await handleUpdateShares(existing.id, existing.shares + holding.shares);
      return;
    }

    if (user) {
      const saved = await upsertPortfolioHolding(holding);
      setHoldings((prev) => [...prev, saved]);
    } else {
      setHoldings((prev) => [
        ...prev,
        { ...holding, id: `local-${holding.ticker}-${Date.now()}` },
      ]);
    }
  };

  const handleUpdateShares = async (id: string, shares: number) => {
    const target = holdings.find((h) => h.id === id);
    if (!target || shares === target.shares) return;
    setHoldings((prev) => prev.map((h) => (h.id === id ? { ...h, shares } : h)));
    if (user && target.isPersisted) {
      const existingTimer = shareSaveTimersRef.current.get(id);
      if (existingTimer) clearTimeout(existingTimer);
      const timer = setTimeout(() => {
        shareSaveTimersRef.current.delete(id);
        void upsertPortfolioHolding({ ...target, shares });
      }, 1000);
      shareSaveTimersRef.current.set(id, timer);
    }
  };

  const handleRemoveHolding = async (id: string) => {
    const existingTimer = shareSaveTimersRef.current.get(id);
    if (existingTimer) {
      clearTimeout(existingTimer);
      shareSaveTimersRef.current.delete(id);
    }
    const target = holdings.find((h) => h.id === id);
    setHoldings((prev) => prev.filter((h) => h.id !== id));
    if (user && target?.isPersisted) {
      await removePortfolioHolding(id);
    }
  };

  const handleResetSamplePortfolio = async () => {
    if (user) {
      for (const h of holdings) {
        if (h.isPersisted) await removePortfolioHolding(h.id);
      }
      const seeded: PortfolioHolding[] = [];
      for (const def of DEFAULT_SIMULATED_PORTFOLIO) {
        const saved = await upsertPortfolioHolding({
          ticker: def.ticker,
          companyName: def.companyName,
          sector: def.sector,
          shares: def.shares,
          avgPriceInr: def.avgPriceInr,
          beta: def.beta,
        });
        seeded.push(saved);
      }
      setHoldings(seeded);
    } else {
      setHoldings(DEFAULT_SIMULATED_PORTFOLIO);
    }
    setRiskResult(null);
  };

  const handleRunRiskAnalysis = async () => {
    setIsAnalyzingRisk(true);
    setRiskError(null);
    try {
      const res = await fetch('/api/portfolio/risk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ holdings }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Risk Manager analysis failed.');
      }
      setRiskResult(data as RiskAnalysisResponse);
    } catch (err) {
      setRiskError(err instanceof Error ? err.message : 'Unable to evaluate portfolio risk.');
    } finally {
      setIsAnalyzingRisk(false);
    }
  };

  const handleAskAssistant = async (question: string) => {
    setIsAskingAssistant(true);
    setAssistantError(null);
    const activeCompanyLabel = selectedSampleCompany
      ? `${selectedSampleCompany.name} (${selectedSampleCompany.ticker})`
      : customTarget
        ? `${customTarget.companyName} (${customTarget.ticker})`
        : 'Indian Equities';
    try {
      const res = await fetch('/api/assistant/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, companyContext: activeCompanyLabel }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Assistant explanation failed.');
      }
      let entry = data as AssistantExplanation;
      if (user) {
        entry = await saveAssistantQuery(entry);
      } else {
        entry = { ...entry, id: `local-aq-${Date.now()}`, createdAtMs: Date.now() };
      }
      setAssistantHistory((prev) => [entry, ...prev]);
    } catch (err) {
      setAssistantError(err instanceof Error ? err.message : 'Unable to generate explanation.');
    } finally {
      setIsAskingAssistant(false);
    }
  };

  const navItems: Array<{ id: NavTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Market Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'research', label: 'Company Research', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'portfolio', label: 'Portfolio & Risk', icon: <PieChart className="w-4 h-4" /> },
    { id: 'assistant', label: 'Investor Assistant', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'history', label: 'Research History', icon: <History className="w-4 h-4" /> },
  ];

  const activeCompanyLabel = selectedSampleCompany
    ? `${selectedSampleCompany.ticker} · ${selectedSampleCompany.name}`
    : customTarget
      ? `${customTarget.ticker} · Custom`
      : 'TCS · Tata Consultancy Services';

  const breadcrumbLabel =
    navItems.find((n) => n.id === activeNav)?.label ?? 'Market Overview';

  return (
    <div className="min-h-screen bg-[#07111e] text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#091526] border-r border-[#1b2e4b]">
        <div className="px-6 py-5 border-b border-[#1b2e4b]">
          <a
            href="#overview"
            onClick={(e) => {
              e.preventDefault();
              setActiveNav('overview');
            }}
            className="text-xl font-bold tracking-tight text-slate-100 whitespace-nowrap"
          >
            SIGNAL<span className="text-cyan-400">X</span>
          </a>
          <p className="text-[11px] text-slate-400 mt-1">Find the Signal. Ignore the Noise.</p>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1">
          {navItems.map((item) => {
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-[#13233b]/50 border border-transparent'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#1b2e4b] text-[11px] text-slate-400 leading-relaxed space-y-1.5">
          <div className="font-semibold text-slate-300">Educational Research Desk</div>
          <p>
            All scenarios, simulated portfolios, and AI summaries are for educational study only—not
            personalized investment advice.
          </p>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-full bg-[#091526] border-r border-[#1b2e4b] flex flex-col z-10">
            <div className="px-5 py-4 border-b border-[#1b2e4b] flex items-center justify-between">
              <span className="text-lg font-bold text-slate-100">
                SIGNAL<span className="text-cyan-400">X</span>
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 text-slate-400 hover:text-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveNav(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                    activeNav === item.id
                      ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-30 bg-[#07111e]/95 backdrop-blur border-b border-[#1b2e4b] px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg border border-[#1b2e4b] text-slate-300 hover:text-slate-100"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
              <span className="text-slate-400 whitespace-nowrap">SIGNALX</span>
              <span className="text-slate-600">/</span>
              <span className="font-semibold text-slate-100 truncate">{breadcrumbLabel}</span>
              <span className="hidden md:inline text-slate-600">·</span>
              <span className="hidden md:inline text-xs text-cyan-300/90 font-mono truncate">
                {activeCompanyLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {wsStatus === 'connected' ? (
              <div
                title="WebSocket connected — real-time research streaming & collaborative desk active"
                className="hidden sm:inline-flex items-center gap-1.5 text-xs text-emerald-300 font-medium whitespace-nowrap"
              >
                <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                <span>Live WS</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={reconnectWs}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[#0c1829] border border-amber-500/40 text-amber-300 hover:text-amber-200 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {wsStatus === 'reconnecting' || wsStatus === 'connecting' ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <WifiOff className="w-3.5 h-3.5" />
                )}
                <span>{wsStatus === 'disconnected' ? 'Reconnect WS' : 'Connecting WS...'}</span>
              </button>
            )}

            {authReady && user ? (
              <div className="flex items-center gap-3">
                <span className="hidden sm:inline text-xs text-slate-300 truncate max-w-[160px]">
                  {user.displayName || user.email}
                </span>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#0c1829] border border-[#1b2e4b] text-slate-300 hover:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void handleSignIn()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign In with Google
              </button>
            )}
          </div>
        </header>

        {authNotice && (
          <div className="mx-4 sm:mx-8 mt-4 bg-amber-500/10 border border-amber-500/30 rounded-lg px-4 py-2.5 text-xs text-amber-200 flex items-center justify-between gap-2">
            <span>{authNotice}</span>
            <button
              type="button"
              onClick={() => setAuthNotice(null)}
              className="text-amber-300 hover:text-amber-100 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Active View Viewport */}
        <main className="flex-1 px-4 sm:px-8 py-6 max-w-[1440px] w-full mx-auto">
          {activeNav === 'overview' && (
            <MarketOverviewView
              selectedTicker={selectedSampleCompany?.ticker ?? 'TCS'}
              onSelectCompany={handleSelectCompany}
              onLaunchCustomResearch={handleLaunchCustomResearch}
            />
          )}

          {activeNav === 'research' && (
            <CompanyResearchView
              sampleCompany={selectedSampleCompany}
              customTarget={customTarget}
              analysis={analysis}
              isAnalyzing={isAnalyzing}
              analysisError={analysisError}
              agentStages={agentStages}
              horizon={horizon}
              useWebGrounding={useWebGrounding}
              isSignedIn={Boolean(user)}
              isSavingReport={isSavingReport}
              savedReportId={savedReportId}
              wsStatus={wsStatus}
              activeResearchers={activeResearchers}
              deskNotes={deskNotes}
              defaultAuthorName={user?.displayName || 'Desk Researcher'}
              onChangeHorizon={setHorizon}
              onToggleWebGrounding={setUseWebGrounding}
              onRunAnalysis={() => void handleRunAnalysis()}
              onSaveReport={() => void handleSaveReport()}
              onAddDeskNote={addDeskNote}
              onDeleteDeskNote={deleteDeskNote}
              onReconnectWs={reconnectWs}
              onAddToSimulatedPortfolio={(ticker, companyName, sector, priceInr, beta) => {
                void handleAddHolding({
                  ticker,
                  companyName,
                  sector,
                  shares: 10,
                  avgPriceInr: priceInr,
                  beta,
                });
                setActiveNav('portfolio');
              }}
            />
          )}

          {activeNav === 'portfolio' && (
            <PortfolioRiskView
              holdings={holdings}
              riskResult={riskResult}
              isAnalyzingRisk={isAnalyzingRisk}
              riskError={riskError}
              isSignedIn={Boolean(user)}
              onAddHolding={handleAddHolding}
              onUpdateShares={handleUpdateShares}
              onRemoveHolding={handleRemoveHolding}
              onResetSamplePortfolio={handleResetSamplePortfolio}
              onRunRiskAnalysis={handleRunRiskAnalysis}
            />
          )}

          {activeNav === 'assistant' && (
            <InvestorAssistantView
              activeCompanyLabel={activeCompanyLabel}
              history={assistantHistory}
              isAsking={isAskingAssistant}
              assistantError={assistantError}
              onAskQuestion={handleAskAssistant}
            />
          )}

          {activeNav === 'history' && (
            <ResearchHistoryView
              reports={savedReports}
              isSignedIn={Boolean(user)}
              isLoading={isLoadingHistory}
              onOpenReport={handleOpenSavedReport}
              onDeleteReport={handleDeleteSavedReport}
              onSignIn={handleSignIn}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SignalxWorkspace />
    </ErrorBoundary>
  );
}
