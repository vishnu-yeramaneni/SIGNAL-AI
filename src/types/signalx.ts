export type ExchangeCode = 'NSE' | 'BSE' | 'NSE/BSE';
export type ForecastHorizon = '1Y' | '3Y' | '5Y';
export type JudgeStance = 'Constructive Bias' | 'Balanced Watch' | 'Cautious Stance';
export type DataMode = 'grounded_web' | 'sample_context';

export interface PricePoint {
  label: string;
  price: number;
  volumeCr: number;
}

export interface FinancialIndicator {
  label: string;
  value: string;
  context: string;
  isSample: boolean;
}

export interface SampleCompany {
  ticker: string;
  name: string;
  sector: string;
  exchange: ExchangeCode;
  samplePriceInr: number;
  sampleChangePct: number;
  marketCapTier: 'Large Cap' | 'Mid Cap';
  beta: number;
  samplePe: number;
  sampleRoePct: number;
  sampleDebtToEquity: number;
  sampleDividendYieldPct: number;
  overview: string;
  revenueMix: string;
  keyIndicators: FinancialIndicator[];
  priceSeries: Record<'1M' | '6M' | '1Y' | '3Y', PricePoint[]>;
}

export interface GroundingSource {
  title: string;
  url: string;
}

export interface FactCheckItem {
  claim: string;
  status: 'Verified by Source' | 'Needs Primary Filing' | 'Unverified / Flagged';
  evidenceNote: string;
}

export interface MultiAgentAnalysisResult {
  ticker: string;
  companyName: string;
  sector: string;
  exchange: ExchangeCode;
  dataMode: DataMode;
  generatedAtIso: string;
  researchAgent: {
    companyOverview: string;
    financialIndicatorsSummary: string;
    recentDevelopments: string;
    keyMetricsCited: string[];
  };
  bullAgent: {
    coreThesis: string;
    arguments: string[];
    catalysts: string[];
  };
  bearAgent: {
    coreThesis: string;
    risks: string[];
    counterEvidence: string[];
  };
  judgeAgent: {
    stance: JudgeStance;
    comparativeConclusion: string;
    bullWeightNote: string;
    bearWeightNote: string;
    whatWouldChangeView: string;
  };
  forecastEngine: {
    horizon: ForecastHorizon;
    disclaimer: string;
    bearCaseAnnualizedPct: number;
    baseCaseAnnualizedPct: number;
    bullCaseAnnualizedPct: number;
    assumptions: string;
    keyUncertaintyDrivers: string[];
  };
  factChecker: {
    verdictSummary: string;
    checks: FactCheckItem[];
  };
  sources: GroundingSource[];
}

export interface SavedResearchReport {
  id: string;
  ownerId: string;
  ticker: string;
  companyName: string;
  sector: string;
  exchange: ExchangeCode;
  dataMode: DataMode;
  researchSummary: string;
  bullThesis: string;
  bearThesis: string;
  judgeConclusion: string;
  judgeStance: JudgeStance;
  forecastHorizon: ForecastHorizon;
  forecastBearPct: number;
  forecastBasePct: number;
  forecastBullPct: number;
  forecastAssumptions: string;
  factCheckVerdict: string;
  bullPoints: string[];
  bearPoints: string[];
  factChecks: string[];
  sourceRefs: string[];
  createdAtMs: number;
}

export interface PortfolioHolding {
  id: string;
  ticker: string;
  companyName: string;
  sector: string;
  shares: number;
  avgPriceInr: number;
  beta: number;
  isPersisted?: boolean;
}

export interface RiskAnalysisResponse {
  quantitativeMetrics: {
    totalValueInr: number;
    holdingCount: number;
    sectorCount: number;
    weightedBeta: number;
    maxPositionPct: number;
    topSectorName: string;
    topSectorPct: number;
    hhiConcentration: number;
    diversificationLabel: 'Well Diversified' | 'Moderate Concentration' | 'High Concentration';
  };
  sectorBreakdown: Array<{
    sector: string;
    valueInr: number;
    weightPct: number;
  }>;
  agentAssessment: {
    overallRiskSummary: string;
    concentrationWarnings: string[];
    volatilityNotes: string;
    educationalSuggestions: string[];
  };
}

export interface AssistantExplanation {
  id?: string;
  question: string;
  conceptTitle: string;
  explanation: string;
  indianMarketExample: string;
  commonPitfalls: string[];
  createdAtMs?: number;
}

export type AgentStageId = 'research' | 'bull' | 'bear' | 'judge' | 'forecast' | 'factcheck';
export type AgentStageState = 'idle' | 'running' | 'done';

export type WsConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

export interface DeskNote {
  id: string;
  ticker: string;
  author: string;
  text: string;
  createdAtIso: string;
}

export interface ResearchStartPayload {
  requestId: string;
  ticker: string;
  companyName: string;
  sector: string;
  exchange: ExchangeCode;
  horizon: ForecastHorizon;
  useWebGrounding: boolean;
  sampleBaselineContext?: string;
}

export type WsClientMessage =
  | { type: 'ping' }
  | { type: 'desk:join'; ticker: string }
  | { type: 'desk:note:add'; id: string; ticker: string; author: string; text: string }
  | { type: 'desk:note:delete'; ticker: string; noteId: string }
  | ({ type: 'research:start' } & ResearchStartPayload)
  | { type: 'research:cancel'; requestId?: string };

export type WsServerMessage =
  | { type: 'ws:welcome'; clientId: string; serverTimeIso: string }
  | { type: 'pong'; serverTimeIso: string }
  | { type: 'desk:sync'; ticker: string; activeCount: number; notes: DeskNote[] }
  | { type: 'desk:presence'; ticker: string; activeCount: number }
  | { type: 'desk:note:added'; ticker: string; note: DeskNote }
  | { type: 'desk:note:deleted'; ticker: string; noteId: string }
  | { type: 'research:status'; requestId: string; agent: AgentStageId; status: 'running'; label: string }
  | { type: 'research:agent_result'; requestId: string; agent: AgentStageId }
  | { type: 'research:complete'; requestId: string; result: MultiAgentAnalysisResult }
  | { type: 'research:error'; requestId?: string; status?: number; message: string };

