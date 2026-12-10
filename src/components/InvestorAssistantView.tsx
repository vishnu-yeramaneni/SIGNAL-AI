import React, { useState } from 'react';
import { BookOpen, Loader2, Send } from 'lucide-react';
import type { AssistantExplanation } from '../types/signalx.ts';

interface InvestorAssistantViewProps {
  activeCompanyLabel: string;
  history: AssistantExplanation[];
  isAsking: boolean;
  assistantError: string | null;
  onAskQuestion: (question: string) => Promise<void>;
}

const SUGGESTED_TOPICS = [
  'What is P/E Ratio vs PEG Ratio?',
  'Explain ROE vs ROCE for Indian companies',
  'Why does Debt-to-Equity differ for banks vs IT firms?',
  'What is Free Cash Flow Yield?',
  'How does Portfolio Beta measure market risk?',
  'What is Enterprise Value (EV/EBITDA)?',
];

export const InvestorAssistantView: React.FC<InvestorAssistantViewProps> = ({
  activeCompanyLabel,
  history,
  isAsking,
  assistantError,
  onAskQuestion,
}) => {
  const [question, setQuestion] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if (q.length < 2 || isAsking) return;
    setQuestion('');
    await onAskQuestion(q);
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#0c1829] border border-[#1b2e4b] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs text-slate-400">
              08. Investor Assistant · Active Context: {activeCompanyLabel}
            </div>
            <h2 className="text-xl font-bold text-slate-100 mt-0.5">
              Plain-English Financial Concept Guide
            </h2>
          </div>
          <span className="text-xs text-slate-400">Educational Explanations Only</span>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask any financial term or metric (e.g. What does operating margin mean for IT companies?)..."
            className="flex-1 px-4 py-2.5 text-sm bg-[#07111e] border border-[#1b2e4b] rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
          />
          <button
            type="submit"
            disabled={isAsking || question.trim().length < 2}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-lg bg-cyan-500 text-slate-950 hover:bg-cyan-400 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isAsking ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Explaining...
              </>
            ) : (
              <>
                <Send className="w-3.5 h-3.5" />
                Explain Concept
              </>
            )}
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          {SUGGESTED_TOPICS.map((topic) => (
            <button
              key={topic}
              type="button"
              disabled={isAsking}
              onClick={() => void onAskQuestion(topic)}
              className="px-3 py-1.5 text-xs rounded-lg bg-[#07111e] border border-[#1b2e4b] text-slate-300 hover:text-cyan-300 hover:border-cyan-400/40 transition-colors cursor-pointer"
            >
              {topic}
            </button>
          ))}
        </div>

        {assistantError && (
          <div className="bg-rose-500/10 border border-rose-500/40 rounded-lg p-3 text-xs text-rose-200">
            {assistantError}
          </div>
        )}
      </div>

      {/* Explanations Feed */}
      {history.length === 0 ? (
        <div className="bg-[#0c1829] border border-[#1b2e4b] rounded-xl p-8 text-center space-y-2">
          <BookOpen className="w-8 h-8 text-cyan-400 mx-auto" />
          <h3 className="text-base font-semibold text-slate-100">Ask Your First Financial Question</h3>
          <p className="text-xs text-slate-400 max-w-lg mx-auto leading-relaxed">
            Pick a suggested concept above or type any stock-market metric to get a clear, jargon-free
            explanation with an illustrative Indian equity example in ₹.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {history.map((item, idx) => (
            <article
              key={item.id ?? `${item.conceptTitle}-${idx}`}
              className="bg-[#0c1829] border border-[#1b2e4b] rounded-xl p-5 space-y-4"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#1b2e4b] pb-3">
                <div>
                  <div className="text-xs text-cyan-300">{item.question}</div>
                  <h3 className="text-base font-semibold text-slate-100 mt-0.5">{item.conceptTitle}</h3>
                </div>
                {item.createdAtMs && (
                  <span className="text-[11px] text-slate-500 font-mono">
                    {new Date(item.createdAtMs).toLocaleDateString('en-IN')}
                  </span>
                )}
              </div>

              <p className="text-sm text-slate-200 leading-relaxed">{item.explanation}</p>

              <div className="bg-[#07111e] border border-[#1b2e4b] rounded-lg p-4 space-y-1">
                <div className="text-xs font-semibold text-emerald-300">
                  Illustrative Indian Market Example
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{item.indianMarketExample}</p>
              </div>

              {item.commonPitfalls.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-amber-300">Common Misconceptions</div>
                  <ul className="space-y-1 text-xs text-slate-400">
                    {item.commonPitfalls.map((pitfall, pIdx) => (
                      <li key={pIdx}>· {pitfall}</li>
                    ))}
                  </ul>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
