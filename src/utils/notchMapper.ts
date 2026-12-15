import type { NotchState } from '../../components/ui/dynamic-notch-activity-indicator';

export interface StreamNotchEvent {
  type: string;
  stepId?: string;
  label?: string;
  domain?: string;
  title?: string;
  modelName?: string;
  text?: string;
}

export function toNotchState(event: StreamNotchEvent): NotchState {
  const stepId = (event.stepId || '').toLowerCase();
  const label = (event.label || '').toLowerCase();

  if (event.type === 'done') {
    return {
      type: 'success',
      top: 'Task completed successfully',
      bottom: 'Done',
      color: '#8ab4ff',
    };
  }

  if (event.type === 'answer_delta') {
    return {
      type: 'writing',
      top: 'Streaming response',
      bottom: 'Writing code',
      color: '#82ff9e',
    };
  }

  if (
    event.type === 'source_found' ||
    stepId.includes('search') ||
    stepId.includes('read') ||
    label.includes('search') ||
    label.includes('reading') ||
    label.includes('source')
  ) {
    return {
      type: 'reading',
      top: event.domain
        ? `Reading ${event.domain}`
        : event.label || 'Searching & reading sources',
      bottom: 'Reading files',
      color: '#ff99a8',
    };
  }

  if (
    stepId.includes('check') ||
    stepId.includes('exec') ||
    stepId.includes('tool') ||
    label.includes('retrying') ||
    label.includes('check') ||
    label.includes('run')
  ) {
    return {
      type: 'terminal',
      top: event.label || 'Running checks',
      bottom: 'Running checks',
      color: '#ffeb85',
    };
  }

  if (
    stepId.includes('analyse') ||
    stepId.includes('plan') ||
    label.includes('analys') ||
    label.includes('plan')
  ) {
    return {
      type: 'planning',
      top: event.label || 'Synthesizing knowledge',
      bottom: 'Drafting plan',
      color: '#c299ff',
    };
  }

  if (stepId === 'write' || label.includes('writing')) {
    return {
      type: 'writing',
      top: event.label || 'Drafting answer',
      bottom: 'Writing code',
      color: '#82ff9e',
    };
  }

  return {
    type: 'scanning',
    top: event.label || (event.modelName ? `Model: ${event.modelName}` : 'Analyzing request'),
    bottom: 'Thinking',
    color: '#ffc18f',
  };
}
