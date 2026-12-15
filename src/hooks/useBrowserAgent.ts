/**
 * useBrowserAgent — manages browser agent state including viewport, cursor, and action history
 */

import { useState, useCallback, useRef, useEffect } from 'react';
import type { BrowseAction } from '../types/browser';
import type { CursorState } from '../components/BrowserCursor';

export interface ActionHistoryItem {
  id: string;
  step: number;
  action: BrowseAction;
  status: 'pending' | 'executing' | 'success' | 'error';
  timestamp: number;
  error?: string;
  resultSummary?: string;
}

interface BrowserAgentState {
  isActive: boolean;
  currentStep: number;
  maxSteps: number;
  screenshotBase64?: string;
  cursorState: CursorState;
  actionHistory: ActionHistoryItem[];
  lastError?: string;
}

export interface UseBrowserAgentReturn {
  state: BrowserAgentState;
  startSession: (maxSteps?: number) => void;
  endSession: () => void;
  updateScreenshot: (base64: string) => void;
  updateCursor: (position: { x: number; y: number }, label?: string, actionType?: 'click' | 'type' | 'hover' | 'scroll') => void;
  recordAction: (action: BrowseAction, status?: 'pending' | 'executing') => string;
  updateActionStatus: (id: string, status: 'success' | 'error', error?: string, summary?: string) => void;
  clearHistory: () => void;
}

export function useBrowserAgent(initialMaxSteps = 20): UseBrowserAgentReturn {
  const [state, setState] = useState<BrowserAgentState>({
    isActive: false,
    currentStep: 0,
    maxSteps: initialMaxSteps,
    cursorState: {
      position: null,
      isActive: false,
    },
    actionHistory: [],
  });

  const historyIdCounterRef = useRef(0);

  const startSession = useCallback((maxSteps?: number) => {
    setState((prev) => ({
      ...prev,
      isActive: true,
      currentStep: 0,
      maxSteps: maxSteps ?? prev.maxSteps,
      actionHistory: [],
      lastError: undefined,
    }));
    historyIdCounterRef.current = 0;
  }, []);

  const endSession = useCallback(() => {
    setState((prev) => ({
      ...prev,
      isActive: false,
      cursorState: {
        ...prev.cursorState,
        isActive: false,
      },
    }));
  }, []);

  const updateScreenshot = useCallback((base64: string) => {
    setState((prev) => ({
      ...prev,
      screenshotBase64: base64,
    }));
  }, []);

  const updateCursor = useCallback(
    (
      position: { x: number; y: number },
      label?: string,
      actionType?: 'click' | 'type' | 'hover' | 'scroll'
    ) => {
      setState((prev) => ({
        ...prev,
        cursorState: {
          position: {
            ...position,
            timestamp: Date.now(),
          },
          isActive: true,
          targetLabel: label,
          actionType: actionType || 'hover',
        },
      }));
    },
    []
  );

  const recordAction = useCallback((action: BrowseAction, status: 'pending' | 'executing' = 'executing'): string => {
    const id = `action-${++historyIdCounterRef.current}`;

    setState((prev) => {
      const newStep = prev.currentStep + 1;
      const item: ActionHistoryItem = {
        id,
        step: newStep,
        action,
        status,
        timestamp: Date.now(),
      };

      return {
        ...prev,
        currentStep: newStep,
        actionHistory: [...prev.actionHistory, item],
      };
    });

    return id;
  }, []);

  const updateActionStatus = useCallback(
    (id: string, status: 'success' | 'error', error?: string, summary?: string) => {
      setState((prev) => ({
        ...prev,
        actionHistory: prev.actionHistory.map((item) =>
          item.id === id
            ? {
                ...item,
                status,
                error,
                resultSummary: summary,
              }
            : item
        ),
        lastError: error,
      }));
    },
    []
  );

  const clearHistory = useCallback(() => {
    setState((prev) => ({
      ...prev,
      actionHistory: [],
      currentStep: 0,
    }));
    historyIdCounterRef.current = 0;
  }, []);

  return {
    state,
    startSession,
    endSession,
    updateScreenshot,
    updateCursor,
    recordAction,
    updateActionStatus,
    clearHistory,
  };
}
