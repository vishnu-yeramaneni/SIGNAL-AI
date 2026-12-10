import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AgentStageId,
  DeskNote,
  MultiAgentAnalysisResult,
  ResearchStartPayload,
  WsClientMessage,
  WsConnectionStatus,
  WsServerMessage,
} from '../types/signalx.ts';

interface ResearchCallbacks {
  onAgentStatus: (agent: AgentStageId) => void;
  onAgentResult: (agent: AgentStageId) => void;
}

interface PendingResearchJob {
  requestId: string;
  callbacks: ResearchCallbacks;
  resolve: (result: MultiAgentAnalysisResult) => void;
  reject: (err: Error) => void;
}

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function useSignalxSocket(initialTicker: string) {
  const [status, setStatus] = useState<WsConnectionStatus>('connecting');
  const [activeResearchers, setActiveResearchers] = useState<number>(0);
  const [deskNotes, setDeskNotes] = useState<DeskNote[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const desiredTickerRef = useRef<string>(initialTicker.trim().toUpperCase() || 'TCS');
  const reconnectAttemptRef = useRef<number>(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const disposedRef = useRef<boolean>(false);
  const pendingResearchRef = useRef<PendingResearchJob | null>(null);

  const sendMessage = useCallback((msg: WsClientMessage): boolean => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      return false;
    }
    ws.send(JSON.stringify(msg));
    return true;
  }, []);

  const clearTimers = useCallback(() => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (pingTimerRef.current) {
      clearInterval(pingTimerRef.current);
      pingTimerRef.current = null;
    }
  }, []);

  const connectSocket = useCallback(
    (isManualReconnect = false) => {
      if (disposedRef.current) return;
      clearTimers();

      if (wsRef.current) {
        const existing = wsRef.current;
        wsRef.current = null;
        if (existing.readyState === WebSocket.OPEN || existing.readyState === WebSocket.CONNECTING) {
          existing.onclose = null;
          existing.onerror = null;
          existing.onmessage = null;
          existing.onopen = null;
          existing.close();
        }
      }

      if (isManualReconnect) {
        reconnectAttemptRef.current = 0;
      }

      setStatus(reconnectAttemptRef.current > 0 ? 'reconnecting' : 'connecting');

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposedRef.current || wsRef.current !== ws) return;
        reconnectAttemptRef.current = 0;
        setStatus('connected');

        ws.send(JSON.stringify({ type: 'desk:join', ticker: desiredTickerRef.current } satisfies WsClientMessage));

        pingTimerRef.current = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' } satisfies WsClientMessage));
          }
        }, 25000);
      };

      ws.onmessage = (event) => {
        if (disposedRef.current || wsRef.current !== ws) return;
        let msg: WsServerMessage;
        try {
          msg = JSON.parse(String(event.data)) as WsServerMessage;
        } catch {
          return;
        }

        switch (msg.type) {
          case 'ws:welcome':
          case 'pong':
            break;

          case 'desk:sync':
            if (msg.ticker === desiredTickerRef.current) {
              setActiveResearchers(msg.activeCount);
              setDeskNotes(msg.notes);
            }
            break;

          case 'desk:presence':
            if (msg.ticker === desiredTickerRef.current) {
              setActiveResearchers(msg.activeCount);
            }
            break;

          case 'desk:note:added':
            if (msg.ticker === desiredTickerRef.current) {
              setDeskNotes((prev) => (prev.some((n) => n.id === msg.note.id) ? prev : [msg.note, ...prev]));
            }
            break;

          case 'desk:note:deleted':
            if (msg.ticker === desiredTickerRef.current) {
              setDeskNotes((prev) => prev.filter((n) => n.id !== msg.noteId));
            }
            break;

          case 'research:status': {
            const job = pendingResearchRef.current;
            if (job && job.requestId === msg.requestId) {
              job.callbacks.onAgentStatus(msg.agent);
            }
            break;
          }

          case 'research:agent_result': {
            const job = pendingResearchRef.current;
            if (job && job.requestId === msg.requestId) {
              job.callbacks.onAgentResult(msg.agent);
            }
            break;
          }

          case 'research:complete': {
            const job = pendingResearchRef.current;
            if (job && job.requestId === msg.requestId) {
              pendingResearchRef.current = null;
              job.resolve(msg.result);
            }
            break;
          }

          case 'research:error': {
            const job = pendingResearchRef.current;
            if (job && (!msg.requestId || job.requestId === msg.requestId)) {
              pendingResearchRef.current = null;
              job.reject(new Error(msg.message || 'Multi-agent WebSocket pipeline failed.'));
            }
            break;
          }
        }
      };

      ws.onerror = () => {
        // Error triggers onclose which handles backoff reconnection cleanly
      };

      ws.onclose = () => {
        if (disposedRef.current || wsRef.current !== ws) return;
        clearTimers();
        wsRef.current = null;
        setActiveResearchers(0);

        if (pendingResearchRef.current) {
          const interrupted = pendingResearchRef.current;
          pendingResearchRef.current = null;
          interrupted.reject(new Error('WebSocket connection dropped during analysis. Reconnecting—please retry.'));
        }

        const delayMs = Math.min(15000, 1000 * Math.pow(2, reconnectAttemptRef.current));
        reconnectAttemptRef.current += 1;
        setStatus('reconnecting');
        reconnectTimerRef.current = setTimeout(() => {
          connectSocket(false);
        }, delayMs);
      };
    },
    [clearTimers],
  );

  useEffect(() => {
    disposedRef.current = false;
    connectSocket(false);

    return () => {
      disposedRef.current = true;
      clearTimers();
      if (pendingResearchRef.current) {
        const err = new DOMException('Aborted', 'AbortError');
        pendingResearchRef.current.reject(err as unknown as Error);
        pendingResearchRef.current = null;
      }
      if (wsRef.current) {
        const ws = wsRef.current;
        wsRef.current = null;
        ws.onclose = null;
        ws.onerror = null;
        ws.onmessage = null;
        ws.onopen = null;
        ws.close();
      }
      setStatus('disconnected');
    };
  }, [clearTimers, connectSocket]);

  const joinRoom = useCallback(
    (ticker: string) => {
      const normalized = ticker.trim().toUpperCase() || 'TCS';
      if (desiredTickerRef.current === normalized) {
        sendMessage({ type: 'desk:join', ticker: normalized });
        return;
      }
      desiredTickerRef.current = normalized;
      setDeskNotes([]);
      setActiveResearchers(0);
      sendMessage({ type: 'desk:join', ticker: normalized });
    },
    [sendMessage],
  );

  const addNote = useCallback(
    (text: string, author: string): boolean => {
      const cleanText = text.trim().slice(0, 500);
      if (!cleanText) return false;
      const cleanAuthor = author.trim().slice(0, 60) || 'Desk Researcher';
      return sendMessage({
        type: 'desk:note:add',
        id: generateId('note'),
        ticker: desiredTickerRef.current,
        author: cleanAuthor,
        text: cleanText,
      });
    },
    [sendMessage],
  );

  const deleteNote = useCallback(
    (noteId: string): boolean => {
      return sendMessage({
        type: 'desk:note:delete',
        ticker: desiredTickerRef.current,
        noteId,
      });
    },
    [sendMessage],
  );

  const cancelResearch = useCallback(() => {
    const job = pendingResearchRef.current;
    if (job) {
      pendingResearchRef.current = null;
      sendMessage({ type: 'research:cancel', requestId: job.requestId });
      const abortErr = new DOMException('Aborted', 'AbortError');
      job.reject(abortErr as unknown as Error);
    }
  }, [sendMessage]);

  const startResearch = useCallback(
    (
      payload: Omit<ResearchStartPayload, 'requestId'>,
      callbacks: ResearchCallbacks,
    ): Promise<MultiAgentAnalysisResult> => {
      cancelResearch();
      const requestId = generateId('req');
      return new Promise<MultiAgentAnalysisResult>((resolve, reject) => {
        pendingResearchRef.current = { requestId, callbacks, resolve, reject };
        const sent = sendMessage({
          type: 'research:start',
          requestId,
          ...payload,
        });
        if (!sent) {
          pendingResearchRef.current = null;
          reject(new Error('WebSocket is not connected.'));
        }
      });
    },
    [cancelResearch, sendMessage],
  );

  const reconnect = useCallback(() => {
    connectSocket(true);
  }, [connectSocket]);

  return {
    status,
    activeResearchers,
    deskNotes,
    joinRoom,
    addNote,
    deleteNote,
    startResearch,
    cancelResearch,
    reconnect,
  };
}
