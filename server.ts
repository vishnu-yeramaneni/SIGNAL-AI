import 'dotenv/config';
import crypto from 'node:crypto';
import http from 'node:http';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type, ThinkingLevel, type GenerateContentParameters } from '@google/genai';
import { WebSocket, WebSocketServer } from 'ws';
import type {
  AgentStageId,
  AssistantExplanation,
  DeskNote,
  ExchangeCode,
  ForecastHorizon,
  GroundingSource,
  MultiAgentAnalysisResult,
  PortfolioHolding,
  RiskAnalysisResponse,
  WsClientMessage,
  WsServerMessage,
} from './src/types/signalx.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const GEMINI_MODEL = 'gemini-4-hydrogen';

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sanitizeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function extractGroundingSources(response: unknown): GroundingSource[] {
  const candidate = (response as { candidates?: Array<{ groundingMetadata?: { groundingChunks?: Array<{ web?: { uri?: string; title?: string } }> } }> })?.candidates?.[0];
  const chunks = candidate?.groundingMetadata?.groundingChunks ?? [];
  const seen = new Set<string>();
  const sources: GroundingSource[] = [];
  for (const chunk of chunks) {
    const uri = sanitizeHttpUrl(chunk?.web?.uri);
    if (!uri || seen.has(uri)) continue;
    seen.add(uri);
    const title = typeof chunk?.web?.title === 'string' && chunk.web.title.trim().length > 0
      ? chunk.web.title.trim().slice(0, 140)
      : new URL(uri).hostname;
    sources.push({ title, url: uri });
    if (sources.length >= 8) break;
  }
  return sources;
}

function parseJsonSafe<T>(raw: string | undefined, fallbackMsg: string): T {
  if (!raw) {
    throw new Error(fallbackMsg);
  }
  return JSON.parse(raw.trim()) as T;
}

const FALLBACK_MODEL = 'gemini-3.1-flash-lite';

async function generateWithRetry(
  ai: GoogleGenAI,
  params: GenerateContentParameters,
  maxRetries = 2,
) {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await ai.models.generateContent(params);
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isRateLimited = msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED');
      if (isRateLimited && params.model !== FALLBACK_MODEL) {
        const fallbackConfig = params.config ? { ...params.config } : undefined;
        if (fallbackConfig && 'thinkingConfig' in fallbackConfig) {
          delete fallbackConfig.thinkingConfig;
        }
        try {
          return await ai.models.generateContent({
            ...params,
            model: FALLBACK_MODEL,
            config: fallbackConfig,
          });
        } catch (fallbackErr) {
          lastError = fallbackErr;
          throw fallbackErr;
        }
      }
      const isTransient503 =
        msg.includes('503') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('high demand');
      if (!isTransient503 || attempt === maxRetries) {
        throw err;
      }
      const delayMs = 1000 * Math.pow(2, attempt) + Math.floor(Math.random() * 300);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  console.error('[SIGNALX Gemini Error]', msg.slice(0, 400));
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    return {
      status: 403,
      message: 'Gemini API key was rejected. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return {
      status: 429,
      message: 'Gemini API rate limit reached. Please wait 30–60 seconds and try again.',
    };
  }
  return {
    status: 502,
    message: `Upstream AI research call failed: ${msg.slice(0, 240)}`,
  };
}

interface AnalyzeInput {
  ticker: string;
  companyName: string;
  sector: string;
  exchange: ExchangeCode;
  horizon: ForecastHorizon;
  useWebGrounding: boolean;
  sampleBaselineContext?: string;
}

function validateAnalyzeInput(body: unknown): AnalyzeInput | { error: string } {
  if (!body || typeof body !== 'object') {
    return { error: 'Request body must be a JSON object.' };
  }
  const b = body as Record<string, unknown>;
  const rawTicker = typeof b.ticker === 'string' ? b.ticker.trim().toUpperCase() : '';
  if (!rawTicker || rawTicker.length > 32 || !/^[A-Z0-9._-]+$/.test(rawTicker)) {
    return { error: 'Valid NSE/BSE ticker symbol is required (A-Z, 0-9, ., _, -).' };
  }
  const companyName = typeof b.companyName === 'string' ? b.companyName.trim().slice(0, 140) : rawTicker;
  const sector = typeof b.sector === 'string' && b.sector.trim() ? b.sector.trim().slice(0, 80) : 'Indian Equities';
  const exchange: ExchangeCode = b.exchange === 'NSE' || b.exchange === 'BSE' || b.exchange === 'NSE/BSE' ? b.exchange : 'NSE/BSE';
  const horizon: ForecastHorizon = b.horizon === '1Y' || b.horizon === '3Y' || b.horizon === '5Y' ? b.horizon : '3Y';
  const useWebGrounding = b.useWebGrounding !== false;
  const sampleBaselineContext = typeof b.sampleBaselineContext === 'string' ? b.sampleBaselineContext.slice(0, 2000) : undefined;
  return { ticker: rawTicker, companyName, sector, exchange, horizon, useWebGrounding, sampleBaselineContext };
}

async function runMultiAgentPipeline(
  ai: GoogleGenAI,
  input: AnalyzeInput,
  onEvent?: (event: string, data: unknown) => void,
): Promise<MultiAgentAnalysisResult> {
  const emit = (event: string, data: unknown) => {
    if (onEvent) onEvent(event, data);
  };

  // Stage 1: Research Agent (with optional Google Search Grounding)
  emit('agent_status', { agent: 'research', status: 'running', label: 'Research Agent gathering company context & verified web sources...' });

  const researchPrompt = [
    `Analyze Indian listed company ${input.companyName} (Ticker: ${input.ticker}, Exchange: ${input.exchange}, Sector: ${input.sector}).`,
    input.sampleBaselineContext
      ? `Educational Sample Baseline provided in app (clearly distinguish from live verified facts):\n${input.sampleBaselineContext}`
      : 'No local sample baseline was provided for this custom company lookup.',
    'Produce a factual, concise educational equity research dossier covering:',
    '1. Business model & revenue segments',
    '2. Key financial health indicators (profitability, balance sheet leverage, cash flow, valuation context — only cite figures found in verified sources or explicitly label provided sample baseline figures)',
    '3. Recent verifiable developments or strategic catalysts (never invent news, dates, or citations)',
    '4. Explicit list of concrete factual claims to be audited.',
  ].join('\n\n');

  let researchText = '';
  let sources: GroundingSource[] = [];
  let dataMode: 'grounded_web' | 'sample_context' = 'sample_context';

  if (input.useWebGrounding) {
    try {
      const groundedResp = await generateWithRetry(ai, {
        model: GEMINI_MODEL,
        contents: researchPrompt,
        config: {
          systemInstruction:
            'You are the SIGNALX Research Agent for Indian equities (NSE/BSE). Provide objective, educational, factual research. Never invent news, dates, or citations. Distinguish verified web facts from illustrative sample baselines.',
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });
      researchText = groundedResp.text ?? '';
      sources = extractGroundingSources(groundedResp);
      if (sources.length > 0) {
        dataMode = 'grounded_web';
      }
    } catch (groundingErr) {
      const errMsg = groundingErr instanceof Error ? groundingErr.message : String(groundingErr);
      if (errMsg.includes('API_KEY_INVALID') || errMsg.includes('PERMISSION_DENIED') || errMsg.includes('403')) {
        throw groundingErr;
      }
      // If Google Search grounding tool hits quota or is unavailable, continue with ungrounded Research Agent context
      console.warn('[SIGNALX Grounding Fallback]', errMsg.slice(0, 180));
    }
  }

  // Stage 2: Research Structurer + Bull Agent + Bear Agent
  emit('agent_status', { agent: 'bull', status: 'running', label: 'Bull Agent evaluating growth catalysts and moat...' });
  emit('agent_status', { agent: 'bear', status: 'running', label: 'Bear Agent stress-testing downside risks...' });

  const stage2Context = JSON.stringify({
    company: `${input.companyName} (${input.ticker})`,
    exchange: input.exchange,
    sector: input.sector,
    dataMode,
    sampleBaselineContext: input.sampleBaselineContext ?? null,
    verifiedSources: sources.map((s) => s.title),
    researchDossier: researchText ? researchText.slice(0, 5500) : null,
  });

  const stage2Resp = await generateWithRetry(ai, {
    model: GEMINI_MODEL,
    contents: `Using ONLY the verified research dossier and/or explicitly labeled sample baseline context below, populate three distinct agent perspectives for ${input.companyName} (${input.ticker}):
1) researchAgent: structured business overview, financial indicators summary, recent verifiable developments, and cited metrics.
2) bullAgent: strongest constructive thesis, supporting arguments, and catalysts.
3) bearAgent: strongest opposing thesis, risk factors, and counter-evidence.
Never invent news, dates, or citations.\n\n${stage2Context}`,
    config: {
      systemInstruction:
        'You coordinate the SIGNALX Research, Bull, and Bear agents for Indian equities. Keep each perspective independent, objective, and educational—never give personalized buy/sell advice.',
      responseMimeType: 'application/json',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          researchAgent: {
            type: Type.OBJECT,
            properties: {
              companyOverview: { type: Type.STRING },
              financialIndicatorsSummary: { type: Type.STRING },
              recentDevelopments: { type: Type.STRING },
              keyMetricsCited: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['companyOverview', 'financialIndicatorsSummary', 'recentDevelopments', 'keyMetricsCited'],
          },
          bullAgent: {
            type: Type.OBJECT,
            properties: {
              coreThesis: { type: Type.STRING },
              arguments: { type: Type.ARRAY, items: { type: Type.STRING } },
              catalysts: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['coreThesis', 'arguments', 'catalysts'],
          },
          bearAgent: {
            type: Type.OBJECT,
            properties: {
              coreThesis: { type: Type.STRING },
              risks: { type: Type.ARRAY, items: { type: Type.STRING } },
              counterEvidence: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['coreThesis', 'risks', 'counterEvidence'],
          },
        },
        required: ['researchAgent', 'bullAgent', 'bearAgent'],
      },
    },
  });

  const stage2Parsed = parseJsonSafe<{
    researchAgent: MultiAgentAnalysisResult['researchAgent'];
    bullAgent: MultiAgentAnalysisResult['bullAgent'];
    bearAgent: MultiAgentAnalysisResult['bearAgent'];
  }>(stage2Resp.text, 'Research/Bull/Bear agents failed to produce structured output.');

  const { researchAgent, bullAgent, bearAgent } = stage2Parsed;
  emit('agent_result', { agent: 'research', data: researchAgent, sources, dataMode });
  emit('agent_result', { agent: 'bull', data: bullAgent });
  emit('agent_result', { agent: 'bear', data: bearAgent });

  // Stage 3: Judge Agent + Forecast Engine + Fact Checker
  emit('agent_status', { agent: 'judge', status: 'running', label: 'Judge Agent weighing Bull vs Bear evidence...' });
  emit('agent_status', { agent: 'forecast', status: 'running', label: `Forecast Engine modeling hypothetical ${input.horizon} scenarios...` });
  emit('agent_status', { agent: 'factcheck', status: 'running', label: 'Fact Checker auditing claims against citations...' });

  const debateBundle = JSON.stringify({
    company: `${input.companyName} (${input.ticker})`,
    horizon: input.horizon,
    dataMode,
    researchAgent,
    bullAgent,
    bearAgent,
    verifiedSources: sources,
  });

  const stage3Resp = await generateWithRetry(ai, {
    model: GEMINI_MODEL,
    contents: `Complete the final three SIGNALX desk stages for ${input.companyName} (${input.ticker}) over a hypothetical ${input.horizon} horizon:
1) judgeAgent: compare Bull vs Bear impartially, assign stance ("Constructive Bias", "Balanced Watch", or "Cautious Stance"), explain weights and what would shift the conclusion.
2) forecastEngine: generate clearly HYPOTHETICAL annualized % total return scenarios (Bear < Base < Bull) with explicit assumptions and uncertainty drivers.
3) factChecker: audit 4-6 key claims from the research/debate against the ${sources.length} verified sources provided. Flag any claim lacking a direct verified citation as "Needs Primary Filing" or "Unverified / Flagged".\n\n${debateBundle}`,
    config: {
      systemInstruction:
        'You coordinate the SIGNALX Judge Agent, Forecast Engine, and Fact Checker. Never present hypothetical scenarios as guaranteed outcomes, never invent citations, and never issue personalized investment advice.',
      responseMimeType: 'application/json',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          judgeAgent: {
            type: Type.OBJECT,
            properties: {
              stance: {
                type: Type.STRING,
                enum: ['Constructive Bias', 'Balanced Watch', 'Cautious Stance'],
              },
              comparativeConclusion: { type: Type.STRING },
              bullWeightNote: { type: Type.STRING },
              bearWeightNote: { type: Type.STRING },
              whatWouldChangeView: { type: Type.STRING },
            },
            required: ['stance', 'comparativeConclusion', 'bullWeightNote', 'bearWeightNote', 'whatWouldChangeView'],
          },
          forecastRaw: {
            type: Type.OBJECT,
            properties: {
              bearCaseAnnualizedPct: { type: Type.NUMBER },
              baseCaseAnnualizedPct: { type: Type.NUMBER },
              bullCaseAnnualizedPct: { type: Type.NUMBER },
              assumptions: { type: Type.STRING },
              keyUncertaintyDrivers: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: [
              'bearCaseAnnualizedPct',
              'baseCaseAnnualizedPct',
              'bullCaseAnnualizedPct',
              'assumptions',
              'keyUncertaintyDrivers',
            ],
          },
          factChecker: {
            type: Type.OBJECT,
            properties: {
              verdictSummary: { type: Type.STRING },
              checks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    claim: { type: Type.STRING },
                    status: {
                      type: Type.STRING,
                      enum: ['Verified by Source', 'Needs Primary Filing', 'Unverified / Flagged'],
                    },
                    evidenceNote: { type: Type.STRING },
                  },
                  required: ['claim', 'status', 'evidenceNote'],
                },
              },
            },
            required: ['verdictSummary', 'checks'],
          },
        },
        required: ['judgeAgent', 'forecastRaw', 'factChecker'],
      },
    },
  });

  const stage3Parsed = parseJsonSafe<{
    judgeAgent: MultiAgentAnalysisResult['judgeAgent'];
    forecastRaw: {
      bearCaseAnnualizedPct: number;
      baseCaseAnnualizedPct: number;
      bullCaseAnnualizedPct: number;
      assumptions: string;
      keyUncertaintyDrivers: string[];
    };
    factChecker: MultiAgentAnalysisResult['factChecker'];
  }>(stage3Resp.text, 'Judge/Forecast/FactCheck agents failed to produce structured output.');

  const { judgeAgent, forecastRaw, factChecker } = stage3Parsed;
  const clampPct = (val: number) =>
    Number(Math.min(250, Math.max(-95, Number.isFinite(val) ? val : 0)).toFixed(1));

  const sortedScenarios = [
    clampPct(forecastRaw.bearCaseAnnualizedPct),
    clampPct(forecastRaw.baseCaseAnnualizedPct),
    clampPct(forecastRaw.bullCaseAnnualizedPct),
  ].sort((a, b) => a - b);

  const forecastEngine: MultiAgentAnalysisResult['forecastEngine'] = {
    horizon: input.horizon,
    disclaimer:
      'Hypothetical educational scenario model only. Past performance and scenario assumptions do not guarantee future market outcomes.',
    bearCaseAnnualizedPct: sortedScenarios[0],
    baseCaseAnnualizedPct: sortedScenarios[1],
    bullCaseAnnualizedPct: sortedScenarios[2],
    assumptions: forecastRaw.assumptions,
    keyUncertaintyDrivers: forecastRaw.keyUncertaintyDrivers.slice(0, 6),
  };

  emit('agent_result', { agent: 'judge', data: judgeAgent });
  emit('agent_result', { agent: 'forecast', data: forecastEngine });
  emit('agent_result', { agent: 'factcheck', data: factChecker });

  return {
    ticker: input.ticker,
    companyName: input.companyName,
    sector: input.sector,
    exchange: input.exchange,
    dataMode,
    generatedAtIso: new Date().toISOString(),
    researchAgent: {
      ...researchAgent,
      keyMetricsCited: researchAgent.keyMetricsCited.slice(0, 8),
    },
    bullAgent: {
      ...bullAgent,
      arguments: bullAgent.arguments.slice(0, 6),
      catalysts: bullAgent.catalysts.slice(0, 5),
    },
    bearAgent: {
      ...bearAgent,
      risks: bearAgent.risks.slice(0, 6),
      counterEvidence: bearAgent.counterEvidence.slice(0, 5),
    },
    judgeAgent,
    forecastEngine,
    factChecker: {
      ...factChecker,
      checks: factChecker.checks.slice(0, 6),
    },
    sources,
  };
}

async function createServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'SIGNALX', geminiConfigured: Boolean(getAiClient()) });
  });

  // Streaming Multi-Agent Analysis Endpoint (SSE)
  app.post('/api/research/analyze-stream', async (req: Request, res: Response) => {
    const validated = validateAnalyzeInput(req.body);
    if ('error' in validated) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const sendEvent = (event: string, payload: unknown) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      const result = await runMultiAgentPipeline(ai, validated, sendEvent);
      sendEvent('complete', result);
      res.end();
    } catch (err) {
      const formatted = formatGeminiError(err);
      sendEvent('error', { status: formatted.status, message: formatted.message });
      res.end();
    }
  });

  // Standard JSON Multi-Agent Analysis Endpoint
  app.post('/api/research/analyze', async (req: Request, res: Response) => {
    const validated = validateAnalyzeInput(req.body);
    if ('error' in validated) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    try {
      const result = await runMultiAgentPipeline(ai, validated);
      res.json(result);
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Risk Manager Endpoint
  app.post('/api/portfolio/risk', async (req: Request, res: Response) => {
    const body = req.body as { holdings?: unknown };
    if (!body || !Array.isArray(body.holdings) || body.holdings.length === 0) {
      res.status(400).json({ error: 'Provide at least one simulated portfolio holding.' });
      return;
    }
    if (body.holdings.length > 30) {
      res.status(400).json({ error: 'Maximum 30 holdings supported per simulation.' });
      return;
    }

    const cleanHoldings: PortfolioHolding[] = [];
    for (const item of body.holdings) {
      if (!item || typeof item !== 'object') {
        res.status(400).json({ error: 'Invalid holding object.' });
        return;
      }
      const h = item as Record<string, unknown>;
      const ticker = typeof h.ticker === 'string' ? h.ticker.trim().toUpperCase().slice(0, 32) : '';
      const companyName = typeof h.companyName === 'string' ? h.companyName.trim().slice(0, 140) : ticker;
      const sector = typeof h.sector === 'string' ? h.sector.trim().slice(0, 80) : 'Other';
      const shares = typeof h.shares === 'number' && Number.isFinite(h.shares) ? h.shares : NaN;
      const avgPriceInr = typeof h.avgPriceInr === 'number' && Number.isFinite(h.avgPriceInr) ? h.avgPriceInr : NaN;
      const beta = typeof h.beta === 'number' && Number.isFinite(h.beta) ? h.beta : 1.0;

      if (!ticker || !(shares > 0) || !(avgPriceInr > 0) || beta < 0 || beta > 5) {
        res.status(400).json({ error: 'Each holding requires valid ticker, positive shares, positive price, and beta.' });
        return;
      }
      cleanHoldings.push({ id: String(h.id ?? ticker), ticker, companyName, sector, shares, avgPriceInr, beta });
    }

    const totalValueInr = cleanHoldings.reduce((acc, h) => acc + h.shares * h.avgPriceInr, 0);
    const sectorMap = new Map<string, number>();
    let weightedBeta = 0;
    let maxPositionPct = 0;

    for (const h of cleanHoldings) {
      const value = h.shares * h.avgPriceInr;
      const weight = totalValueInr > 0 ? value / totalValueInr : 0;
      weightedBeta += weight * h.beta;
      if (weight * 100 > maxPositionPct) maxPositionPct = weight * 100;
      sectorMap.set(h.sector, (sectorMap.get(h.sector) ?? 0) + value);
    }

    const sectorBreakdown = Array.from(sectorMap.entries())
      .map(([sector, valueInr]) => ({
        sector,
        valueInr: Number(valueInr.toFixed(2)),
        weightPct: Number(((valueInr / totalValueInr) * 100).toFixed(1)),
      }))
      .sort((a, b) => b.weightPct - a.weightPct);

    const hhiConcentration = Math.round(
      sectorBreakdown.reduce((acc, s) => acc + Math.pow(s.weightPct, 2), 0),
    );
    const topSector = sectorBreakdown[0] ?? { sector: 'N/A', weightPct: 0 };
    const diversificationLabel: RiskAnalysisResponse['quantitativeMetrics']['diversificationLabel'] =
      hhiConcentration < 2500 && maxPositionPct <= 35 && sectorBreakdown.length >= 4
        ? 'Well Diversified'
        : hhiConcentration <= 4200 && maxPositionPct <= 50
          ? 'Moderate Concentration'
          : 'High Concentration';

    const quantitativeMetrics: RiskAnalysisResponse['quantitativeMetrics'] = {
      totalValueInr: Number(totalValueInr.toFixed(2)),
      holdingCount: cleanHoldings.length,
      sectorCount: sectorBreakdown.length,
      weightedBeta: Number(weightedBeta.toFixed(2)),
      maxPositionPct: Number(maxPositionPct.toFixed(1)),
      topSectorName: topSector.sector,
      topSectorPct: topSector.weightPct,
      hhiConcentration,
      diversificationLabel,
    };

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    try {
      const prompt = JSON.stringify({
        note: 'Simulated educational Indian equity portfolio (INR). Provide educational risk analysis only.',
        quantitativeMetrics,
        sectorBreakdown,
        positions: cleanHoldings.map((h) => ({
          ticker: h.ticker,
          sector: h.sector,
          weightPct: Number((((h.shares * h.avgPriceInr) / totalValueInr) * 100).toFixed(1)),
          beta: h.beta,
        })),
      });

      const response = await generateWithRetry(ai, {
        model: GEMINI_MODEL,
        contents: `Evaluate diversification, concentration risk, and market-beta sensitivity for this simulated Indian equity portfolio:\n${prompt}`,
        config: {
          systemInstruction:
            'You are the SIGNALX Risk Manager. Deliver educational portfolio risk observations grounded strictly in the provided metrics. Never give personalized buy/sell orders.',
          responseMimeType: 'application/json',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              overallRiskSummary: { type: Type.STRING },
              concentrationWarnings: { type: Type.ARRAY, items: { type: Type.STRING } },
              volatilityNotes: { type: Type.STRING },
              educationalSuggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['overallRiskSummary', 'concentrationWarnings', 'volatilityNotes', 'educationalSuggestions'],
          },
        },
      });

      const agentAssessment = parseJsonSafe<RiskAnalysisResponse['agentAssessment']>(
        response.text,
        'Risk Manager failed to produce structured output.',
      );

      res.json({
        quantitativeMetrics,
        sectorBreakdown,
        agentAssessment,
      } satisfies RiskAnalysisResponse);
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Investor Assistant Endpoint
  app.post('/api/assistant/ask', async (req: Request, res: Response) => {
    const body = req.body as { question?: unknown; companyContext?: unknown };
    const question = typeof body?.question === 'string' ? body.question.trim().slice(0, 400) : '';
    const companyContext = typeof body?.companyContext === 'string' ? body.companyContext.trim().slice(0, 200) : '';

    if (question.length < 2) {
      res.status(400).json({ error: 'Please enter a financial term or question (at least 2 characters).' });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    try {
      const response = await generateWithRetry(ai, {
        model: GEMINI_MODEL,
        contents: `Explain this financial question or concept in clear, plain English for a student or retail learner studying Indian equities:\nQuestion: ${question}${companyContext ? `\nActive Company Context: ${companyContext}` : ''}`,
        config: {
          systemInstruction:
            'You are the SIGNALX Investor Assistant. Explain technical financial concepts in simple, everyday English with zero jargon overload. Include a clearly labeled illustrative Indian market example in INR (₹). Educational only—never personalized investment advice.',
          responseMimeType: 'application/json',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              conceptTitle: { type: Type.STRING },
              explanation: { type: Type.STRING },
              indianMarketExample: { type: Type.STRING },
              commonPitfalls: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['conceptTitle', 'explanation', 'indianMarketExample', 'commonPitfalls'],
          },
        },
      });

      const parsed = parseJsonSafe<Omit<AssistantExplanation, 'question'>>(
        response.text,
        'Investor Assistant failed to produce structured output.',
      );

      res.json({
        question,
        conceptTitle: parsed.conceptTitle,
        explanation: parsed.explanation,
        indianMarketExample: parsed.indianMarketExample,
        commonPitfalls: parsed.commonPitfalls.slice(0, 5),
      } satisfies AssistantExplanation);
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

  interface DeskRoom {
    clients: Set<WebSocket>;
    notes: DeskNote[];
  }

  interface ClientMeta {
    clientId: string;
    currentTicker: string | null;
    activeResearchId: string | null;
    isAlive: boolean;
  }

  const rooms = new Map<string, DeskRoom>();
  const clientMetaMap = new Map<WebSocket, ClientMeta>();

  const sendWs = (ws: WebSocket, msg: WsServerMessage) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  };

  const getOrCreateRoom = (ticker: string): DeskRoom => {
    let room = rooms.get(ticker);
    if (!room) {
      room = { clients: new Set(), notes: [] };
      rooms.set(ticker, room);
    }
    return room;
  };

  const broadcastToRoom = (ticker: string, msg: WsServerMessage) => {
    const room = rooms.get(ticker);
    if (!room) return;
    const encoded = JSON.stringify(msg);
    for (const client of room.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(encoded);
      }
    }
  };

  const leaveCurrentRoom = (ws: WebSocket) => {
    const meta = clientMetaMap.get(ws);
    if (!meta || !meta.currentTicker) return;
    const prevTicker = meta.currentTicker;
    const room = rooms.get(prevTicker);
    meta.currentTicker = null;
    if (!room) return;
    room.clients.delete(ws);
    if (room.clients.size === 0 && room.notes.length === 0) {
      rooms.delete(prevTicker);
      return;
    }
    broadcastToRoom(prevTicker, {
      type: 'desk:presence',
      ticker: prevTicker,
      activeCount: room.clients.size,
    });
  };

  const validateTicker = (raw: unknown): string | null => {
    if (typeof raw !== 'string') return null;
    const clean = raw.trim().toUpperCase();
    return /^[A-Z0-9._-]{1,32}$/.test(clean) ? clean : null;
  };

  const heartbeatInterval = setInterval(() => {
    for (const [ws, meta] of clientMetaMap.entries()) {
      if (!meta.isAlive) {
        ws.terminate();
        continue;
      }
      meta.isAlive = false;
      if (ws.readyState === WebSocket.OPEN) {
        ws.ping();
      }
    }
  }, 30000);

  wss.on('close', () => {
    clearInterval(heartbeatInterval);
  });

  wss.on('connection', (ws: WebSocket) => {
    const clientId = crypto.randomUUID();
    const meta: ClientMeta = {
      clientId,
      currentTicker: null,
      activeResearchId: null,
      isAlive: true,
    };
    clientMetaMap.set(ws, meta);

    sendWs(ws, {
      type: 'ws:welcome',
      clientId,
      serverTimeIso: new Date().toISOString(),
    });

    ws.on('pong', () => {
      meta.isAlive = true;
    });

    ws.on('message', (rawData) => {
      let parsed: WsClientMessage;
      try {
        const text = typeof rawData === 'string' ? rawData : rawData.toString('utf8');
        parsed = JSON.parse(text) as WsClientMessage;
      } catch {
        sendWs(ws, { type: 'research:error', message: 'Invalid WebSocket JSON payload.' });
        return;
      }

      if (!parsed || typeof parsed !== 'object' || typeof parsed.type !== 'string') {
        return;
      }

      if (parsed.type === 'ping') {
        sendWs(ws, { type: 'pong', serverTimeIso: new Date().toISOString() });
        return;
      }

      if (parsed.type === 'desk:join') {
        const ticker = validateTicker(parsed.ticker);
        if (!ticker) {
          sendWs(ws, { type: 'research:error', message: 'Invalid ticker symbol for desk room.' });
          return;
        }
        if (meta.currentTicker !== ticker) {
          leaveCurrentRoom(ws);
          meta.currentTicker = ticker;
        }
        const room = getOrCreateRoom(ticker);
        room.clients.add(ws);
        sendWs(ws, {
          type: 'desk:sync',
          ticker,
          activeCount: room.clients.size,
          notes: room.notes,
        });
        broadcastToRoom(ticker, {
          type: 'desk:presence',
          ticker,
          activeCount: room.clients.size,
        });
        return;
      }

      if (parsed.type === 'desk:note:add') {
        const ticker = validateTicker(parsed.ticker);
        const noteId =
          typeof parsed.id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(parsed.id.trim())
            ? parsed.id.trim()
            : crypto.randomUUID();
        const author =
          typeof parsed.author === 'string' && parsed.author.trim().length > 0
            ? parsed.author.trim().slice(0, 60)
            : 'Desk Researcher';
        const text = typeof parsed.text === 'string' ? parsed.text.trim().slice(0, 500) : '';
        if (!ticker || text.length === 0) {
          return;
        }
        const room = getOrCreateRoom(ticker);
        if (room.notes.some((n) => n.id === noteId)) {
          return;
        }
        const note: DeskNote = {
          id: noteId,
          ticker,
          author,
          text,
          createdAtIso: new Date().toISOString(),
        };
        room.notes = [note, ...room.notes].slice(0, 50);
        broadcastToRoom(ticker, {
          type: 'desk:note:added',
          ticker,
          note,
        });
        return;
      }

      if (parsed.type === 'desk:note:delete') {
        const ticker = validateTicker(parsed.ticker);
        const noteId = typeof parsed.noteId === 'string' ? parsed.noteId.trim().slice(0, 80) : '';
        if (!ticker || !noteId) return;
        const room = rooms.get(ticker);
        if (!room) return;
        const nextNotes = room.notes.filter((n) => n.id !== noteId);
        if (nextNotes.length === room.notes.length) return;
        room.notes = nextNotes;
        broadcastToRoom(ticker, {
          type: 'desk:note:deleted',
          ticker,
          noteId,
        });
        return;
      }

      if (parsed.type === 'research:cancel') {
        meta.activeResearchId = null;
        return;
      }

      if (parsed.type === 'research:start') {
        const requestId =
          typeof parsed.requestId === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(parsed.requestId.trim())
            ? parsed.requestId.trim()
            : crypto.randomUUID();

        const validated = validateAnalyzeInput(parsed);
        if ('error' in validated) {
          sendWs(ws, { type: 'research:error', requestId, status: 400, message: validated.error });
          return;
        }

        const ai = getAiClient();
        if (!ai) {
          sendWs(ws, {
            type: 'research:error',
            requestId,
            status: 503,
            message: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
          });
          return;
        }

        meta.activeResearchId = requestId;

        void (async () => {
          try {
            const result = await runMultiAgentPipeline(ai, validated, (event, data) => {
              if (ws.readyState !== WebSocket.OPEN || meta.activeResearchId !== requestId) {
                return;
              }
              if (event === 'agent_status') {
                const payload = data as { agent: AgentStageId; label?: string };
                sendWs(ws, {
                  type: 'research:status',
                  requestId,
                  agent: payload.agent,
                  status: 'running',
                  label: payload.label ?? 'Analyzing...',
                });
              } else if (event === 'agent_result') {
                const payload = data as { agent: AgentStageId };
                sendWs(ws, {
                  type: 'research:agent_result',
                  requestId,
                  agent: payload.agent,
                });
              }
            });

            if (ws.readyState === WebSocket.OPEN && meta.activeResearchId === requestId) {
              meta.activeResearchId = null;
              sendWs(ws, { type: 'research:complete', requestId, result });
            }
          } catch (err) {
            if (ws.readyState === WebSocket.OPEN && meta.activeResearchId === requestId) {
              meta.activeResearchId = null;
              const formatted = formatGeminiError(err);
              sendWs(ws, {
                type: 'research:error',
                requestId,
                status: formatted.status,
                message: formatted.message,
              });
            }
          }
        })();
      }
    });

    ws.on('close', () => {
      meta.activeResearchId = null;
      leaveCurrentRoom(ws);
      clientMetaMap.delete(ws);
    });

    ws.on('error', () => {
      meta.activeResearchId = null;
      leaveCurrentRoom(ws);
      clientMetaMap.delete(ws);
    });
  });

  server.on('upgrade', (request, socket, head) => {
    const pathname = new URL(request.url ?? '/', 'http://localhost').pathname;
    if (pathname === '/ws') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  server.listen(port, '0.0.0.0', () => {
    console.log(`SIGNALX HTTP + WebSocket server listening on http://0.0.0.0:${port}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start SIGNALX server:', err);
  process.exit(1);
});
