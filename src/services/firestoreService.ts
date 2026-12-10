import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import type {
  AssistantExplanation,
  MultiAgentAnalysisResult,
  PortfolioHolding,
  SavedResearchReport,
} from '../types/signalx.ts';

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `id_${Date.now()}`;
}

function clampStr(val: string, maxLen: number, fallback: string, minLen = 1): string {
  const trimmed = (val || '').trim();
  const base = trimmed.length >= minLen ? trimmed : fallback;
  return base.slice(0, maxLen);
}

function clampNum(val: number, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function clampStringList(items: string[], maxItems: number, maxLen: number): string[] {
  return items
    .map((s) => (s || '').trim().slice(0, maxLen))
    .filter((s) => s.length > 0)
    .slice(0, maxItems);
}

function timestampToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof (val as { toMillis?: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

export async function ensureUserProfile(uid: string, displayName: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: sanitizeId(uid),
        displayName: clampStr(displayName, 120, 'SIGNALX Researcher'),
        defaultHorizon: '3Y',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveResearchReport(
  analysis: MultiAgentAnalysisResult,
): Promise<SavedResearchReport> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Sign in with Google to save reports to your persistent Research History.');
  }
  const reportId = sanitizeId(`rep_${analysis.ticker}_${Date.now()}`);
  const path = `research_reports/${reportId}`;

  const payload = {
    ownerId: uid,
    ticker: clampStr(analysis.ticker.toUpperCase().replace(/[^A-Z0-9._-]/g, ''), 32, 'STOCK'),
    companyName: clampStr(analysis.companyName, 140, analysis.ticker),
    sector: clampStr(analysis.sector, 80, 'Indian Equities'),
    exchange: analysis.exchange,
    dataMode: analysis.dataMode,
    researchSummary: clampStr(
      `${analysis.researchAgent.companyOverview} ${analysis.researchAgent.financialIndicatorsSummary}`,
      2500,
      'Research dossier generated for educational study.',
      10,
    ),
    bullThesis: clampStr(analysis.bullAgent.coreThesis, 2500, 'Bullish thesis arguments evaluated.', 10),
    bearThesis: clampStr(analysis.bearAgent.coreThesis, 2500, 'Bearish risk factors evaluated.', 10),
    judgeConclusion: clampStr(analysis.judgeAgent.comparativeConclusion, 2500, 'Judge comparison completed.', 10),
    judgeStance: analysis.judgeAgent.stance,
    forecastHorizon: analysis.forecastEngine.horizon,
    forecastBearPct: clampNum(analysis.forecastEngine.bearCaseAnnualizedPct, -100, 500, -5),
    forecastBasePct: clampNum(analysis.forecastEngine.baseCaseAnnualizedPct, -100, 500, 8),
    forecastBullPct: clampNum(analysis.forecastEngine.bullCaseAnnualizedPct, -100, 500, 15),
    forecastAssumptions: clampStr(
      analysis.forecastEngine.assumptions,
      1500,
      'Hypothetical educational scenario assumptions.',
      10,
    ),
    factCheckVerdict: clampStr(analysis.factChecker.verdictSummary, 1500, 'Fact check completed.', 5),
    bullPoints: clampStringList(analysis.bullAgent.arguments, 10, 400),
    bearPoints: clampStringList(analysis.bearAgent.risks, 10, 400),
    factChecks: clampStringList(
      analysis.factChecker.checks.map((c) => `[${c.status}] ${c.claim}`),
      10,
      400,
    ),
    sourceRefs: clampStringList(
      analysis.sources.map((s) => `${s.title} (${s.url})`),
      10,
      400,
    ),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'research_reports', reportId), payload);
    return {
      id: reportId,
      ownerId: uid,
      ticker: payload.ticker,
      companyName: payload.companyName,
      sector: payload.sector,
      exchange: payload.exchange,
      dataMode: payload.dataMode,
      researchSummary: payload.researchSummary,
      bullThesis: payload.bullThesis,
      bearThesis: payload.bearThesis,
      judgeConclusion: payload.judgeConclusion,
      judgeStance: payload.judgeStance,
      forecastHorizon: payload.forecastHorizon,
      forecastBearPct: payload.forecastBearPct,
      forecastBasePct: payload.forecastBasePct,
      forecastBullPct: payload.forecastBullPct,
      forecastAssumptions: payload.forecastAssumptions,
      factCheckVerdict: payload.factCheckVerdict,
      bullPoints: payload.bullPoints,
      bearPoints: payload.bearPoints,
      factChecks: payload.factChecks,
      sourceRefs: payload.sourceRefs,
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listResearchReports(): Promise<SavedResearchReport[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = 'research_reports';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? uid),
          ticker: String(data.ticker ?? ''),
          companyName: String(data.companyName ?? ''),
          sector: String(data.sector ?? ''),
          exchange: (data.exchange ?? 'NSE/BSE') as SavedResearchReport['exchange'],
          dataMode: (data.dataMode ?? 'sample_context') as SavedResearchReport['dataMode'],
          researchSummary: String(data.researchSummary ?? ''),
          bullThesis: String(data.bullThesis ?? ''),
          bearThesis: String(data.bearThesis ?? ''),
          judgeConclusion: String(data.judgeConclusion ?? ''),
          judgeStance: (data.judgeStance ?? 'Balanced Watch') as SavedResearchReport['judgeStance'],
          forecastHorizon: (data.forecastHorizon ?? '3Y') as SavedResearchReport['forecastHorizon'],
          forecastBearPct: Number(data.forecastBearPct ?? 0),
          forecastBasePct: Number(data.forecastBasePct ?? 0),
          forecastBullPct: Number(data.forecastBullPct ?? 0),
          forecastAssumptions: String(data.forecastAssumptions ?? ''),
          factCheckVerdict: String(data.factCheckVerdict ?? ''),
          bullPoints: Array.isArray(data.bullPoints) ? data.bullPoints.map(String) : [],
          bearPoints: Array.isArray(data.bearPoints) ? data.bearPoints.map(String) : [],
          factChecks: Array.isArray(data.factChecks) ? data.factChecks.map(String) : [],
          sourceRefs: Array.isArray(data.sourceRefs) ? data.sourceRefs.map(String) : [],
          createdAtMs: timestampToMs(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteResearchReport(reportId: string): Promise<void> {
  const path = `research_reports/${reportId}`;
  try {
    await deleteDoc(doc(db, 'research_reports', reportId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listPortfolioHoldings(): Promise<PortfolioHolding[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = 'portfolio_holdings';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ticker: String(data.ticker ?? ''),
        companyName: String(data.companyName ?? ''),
        sector: String(data.sector ?? ''),
        shares: Number(data.shares ?? 0),
        avgPriceInr: Number(data.avgPriceInr ?? 0),
        beta: Number(data.beta ?? 1),
        isPersisted: true,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertPortfolioHolding(holding: Omit<PortfolioHolding, 'id'> & { id?: string }): Promise<PortfolioHolding> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Sign in with Google to persist simulated portfolio changes.');
  }
  const holdingId = sanitizeId(holding.id || `hold_${holding.ticker}_${Date.now()}`);
  const path = `portfolio_holdings/${holdingId}`;

  try {
    const ref = doc(db, 'portfolio_holdings', holdingId);
    const existingSnap = await getDoc(ref);
    const safeShares = clampNum(holding.shares, 0.0001, 10000000, 1);
    const safePrice = clampNum(holding.avgPriceInr, 0.01, 1000000, 100);
    const safeBeta = clampNum(holding.beta, 0, 5, 1);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        shares: safeShares,
        avgPriceInr: safePrice,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        ticker: clampStr(holding.ticker.toUpperCase().replace(/[^A-Z0-9._-]/g, ''), 32, 'STOCK'),
        companyName: clampStr(holding.companyName, 140, holding.ticker),
        sector: clampStr(holding.sector, 80, 'Indian Equities'),
        shares: safeShares,
        avgPriceInr: safePrice,
        beta: safeBeta,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return {
      ...holding,
      shares: safeShares,
      avgPriceInr: safePrice,
      beta: safeBeta,
      id: holdingId,
      isPersisted: true,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removePortfolioHolding(holdingId: string): Promise<void> {
  const path = `portfolio_holdings/${holdingId}`;
  try {
    await deleteDoc(doc(db, 'portfolio_holdings', holdingId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveAssistantQuery(item: AssistantExplanation): Promise<AssistantExplanation> {
  const uid = auth.currentUser?.uid;
  if (!uid) return item;
  const queryId = sanitizeId(`aq_${Date.now()}_${Math.floor(Math.random() * 1000)}`);
  const path = `assistant_queries/${queryId}`;
  try {
    await setDoc(doc(db, 'assistant_queries', queryId), {
      ownerId: uid,
      question: clampStr(item.question, 400, 'Financial concept', 2),
      conceptTitle: clampStr(item.conceptTitle, 120, 'Concept', 2),
      explanation: clampStr(item.explanation, 3000, 'Educational explanation provided.', 10),
      indianMarketExample: clampStr(item.indianMarketExample, 1200, 'Illustrative INR example.', 5),
      createdAt: serverTimestamp(),
    });
    return { ...item, id: queryId, createdAtMs: Date.now() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listAssistantQueries(): Promise<AssistantExplanation[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = 'assistant_queries';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(25),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          question: String(data.question ?? ''),
          conceptTitle: String(data.conceptTitle ?? ''),
          explanation: String(data.explanation ?? ''),
          indianMarketExample: String(data.indianMarketExample ?? ''),
          commonPitfalls: [],
          createdAtMs: timestampToMs(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
