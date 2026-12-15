/**
 * Browser agent types
 */

export type BrowseAction =
  | { type: 'goto'; url: string }
  | { type: 'click'; target: string; label?: string }
  | { type: 'type'; target: string; text: string }
  | { type: 'press'; key: string }
  | { type: 'scroll'; direction: 'up' | 'down' | 'left' | 'right' }
  | { type: 'wait'; ms: number }
  | { type: 'extract' }
  | { type: 'done'; reason: string };

export interface BrowseResultItem {
  title: string;
  url?: string;
  description?: string;
  [key: string]: unknown;
}

export interface BrowseResult {
  success: boolean;
  url: string;
  stepCount: number;
  items: BrowseResultItem[];
  summary: string;
  error?: string;
}

export interface BrowseProgress {
  step: number;
  maxSteps: number;
  status: string;
  url: string;
  action?: BrowseAction;
}
