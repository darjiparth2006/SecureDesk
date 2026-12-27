import { AlertCircle, Check, ClipboardList, MessageSquarePlus, Sparkles } from 'lucide-react';
import { useState } from 'react';
import {
  analyzeTicketAiApi,
  draftTicketReplyAiApi,
  summarizeTicketHandoffAiApi,
  type TicketAiAnalysis,
  type TicketAiCommentInput,
  type TicketAiHandoff,
} from '../../services/aiApi';
import type { TicketPriority } from '../../types/helpdesk';
import { Badge, Button } from '../ui';

export interface TicketAiAssistPanelProps {
  ticketNumber: string;
  subject: string;
  description: string;
  category: string;
  currentPriority: TicketPriority;
  comments: TicketAiCommentInput[];
  token: string | null;
  canApplyPriority: boolean;
  onApplyPriority: (priority: TicketPriority) => void;
  onInsertReplyDraft: (draft: string) => void;
}

export function TicketAiAssistPanel({
  ticketNumber,
  subject,
  description,
  category,
  currentPriority,
  comments,
  token,
  canApplyPriority,
  onApplyPriority,
  onInsertReplyDraft,
}: TicketAiAssistPanelProps) {
  const [tone, setTone] = useState<'helpful' | 'technical' | 'concise'>('helpful');
  const [busyMode, setBusyMode] = useState<'analyze' | 'draft' | 'handoff' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<TicketAiAnalysis | null>(null);
  const [replyDraft, setReplyDraft] = useState<string | null>(null);
  const [handoff, setHandoff] = useState<TicketAiHandoff | null>(null);
  const [inserted, setInserted] = useState(false);

  const payload = { ticketNumber, subject, description, category, comments };

  const runAnalyze = async () => {
    setError(null);
    setBusyMode('analyze');
    const result = await analyzeTicketAiApi(token, payload);
    setBusyMode(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setAnalysis(result.data);
  };

  const runDraft = async () => {
    setError(null);
    setInserted(false);
    setBusyMode('draft');
    const result = await draftTicketReplyAiApi(token, { ...payload, tone });
    setBusyMode(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setReplyDraft(result.data.draft);
  };

  const runHandoff = async () => {
    setError(null);
    setBusyMode('handoff');
    const result = await summarizeTicketHandoffAiApi(token, payload);
    setBusyMode(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setHandoff(result.data);
  };

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            AI Ticket Assistant
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            isLoading={busyMode === 'analyze'}
            disabled={busyMode !== null}
            onClick={runAnalyze}
          >
            Analyze &amp; Triage
          </Button>
          <Button
            variant="secondary"
            size="sm"
            isLoading={busyMode === 'handoff'}
            disabled={busyMode !== null}
            onClick={runHandoff}
          >
            <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
            Handoff Summary
          </Button>
        </div>
      </div>

      {/* Reply Draft Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 dark:border-slate-700 dark:bg-slate-800/50 px-3.5 py-2.5 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-medium text-slate-600 dark:text-slate-300">Reply tone:</span>
          <select
            value={tone}
            onChange={(e) => setTone(e.target.value as 'helpful' | 'technical' | 'concise')}
            aria-label="AI reply draft tone"
            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            <option value="helpful">Helpful</option>
            <option value="technical">Technical</option>
            <option value="concise">Concise</option>
          </select>
        </div>
        <Button
          variant="primary"
          size="sm"
          isLoading={busyMode === 'draft'}
          disabled={busyMode !== null}
          onClick={runDraft}
        >
          <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
          Draft Reply
        </Button>
      </div>

      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {analysis ? (
        <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/50 dark:border-slate-700 dark:bg-slate-800/40 p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-slate-900 dark:text-slate-100">Triage Analysis</p>
            <div className="flex items-center gap-2">
              <Badge
                tone={
                  analysis.suggestedPriority === 'CRITICAL'
                    ? 'red'
                    : analysis.suggestedPriority === 'HIGH'
                      ? 'amber'
                      : analysis.suggestedPriority === 'MEDIUM'
                        ? 'blue'
                        : 'neutral'
                }
              >
                Suggested: {analysis.suggestedPriority}
              </Badge>
              {canApplyPriority && analysis.suggestedPriority !== currentPriority ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onApplyPriority(analysis.suggestedPriority)}
                >
                  Apply Priority
                </Button>
              ) : null}
            </div>
          </div>

          <p className="leading-relaxed text-slate-700 dark:text-slate-300">{analysis.summary}</p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            <strong className="font-medium text-slate-700 dark:text-slate-200">Category:</strong>{' '}
            {analysis.suggestedCategory} ·{' '}
            <strong className="font-medium text-slate-700 dark:text-slate-200">Rationale:</strong>{' '}
            {analysis.priorityRationale}
          </p>

          <div>
            <p className="mb-1.5 font-semibold text-slate-800 dark:text-slate-200">
              Suggested Diagnostic Steps
            </p>
            <ol className="list-decimal space-y-1 pl-5 text-slate-700 dark:text-slate-300 leading-relaxed">
              {analysis.troubleshootingSteps.map((step, idx) => (
                <li key={idx}>{step}</li>
              ))}
            </ol>
          </div>
        </div>
      ) : null}

      {handoff ? (
        <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/50 dark:border-slate-700 dark:bg-slate-800/40 p-4 text-xs">
          <p className="font-semibold text-slate-900 dark:text-slate-100">Shift Handoff Summary</p>
          <p className="leading-relaxed text-slate-700 dark:text-slate-300">
            {handoff.handoffSummary}
          </p>
          <p className="text-slate-700 dark:text-slate-300">
            <strong className="font-medium text-slate-900 dark:text-slate-100">Next Action:</strong>{' '}
            {handoff.nextAction}
          </p>
        </div>
      ) : null}

      {replyDraft ? (
        <div className="space-y-2.5 rounded-lg border border-blue-200 bg-blue-50/40 dark:border-blue-900/60 dark:bg-blue-950/30 p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              Drafted Reply ({tone})
            </p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                onInsertReplyDraft(replyDraft);
                setInserted(true);
              }}
            >
              {inserted ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  Inserted
                </>
              ) : (
                'Insert into Reply Box'
              )}
            </Button>
          </div>
          <p className="whitespace-pre-wrap leading-relaxed text-slate-800 dark:text-slate-200">
            {replyDraft}
          </p>
        </div>
      ) : null}
    </div>
  );
}
