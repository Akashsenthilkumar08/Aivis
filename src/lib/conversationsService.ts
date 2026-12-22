import { getActiveAuthToken } from './authService';

export interface ConversationRecord {
  id: string;
  user_id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface MessageRecord {
  id: string;
  conversation_id: string;
  user_id: string;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
}

async function authHeaders(): Promise<HeadersInit> {
  const token = await getActiveAuthToken();
  if (!token) {
    throw new Error('Authentication required. Please sign in.');
  }
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export async function fetchConversations(query?: string): Promise<ConversationRecord[]> {
  const headers = await authHeaders();
  const url = query?.trim()
    ? `/api/conversations?q=${encodeURIComponent(query.trim())}`
    : '/api/conversations';
  const res = await fetch(url, { headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Failed to load conversations.');
  return data.conversations || [];
}

export async function createConversation(title = 'New Chat'): Promise<ConversationRecord> {
  const headers = await authHeaders();
  const res = await fetch('/api/conversations', {
    method: 'POST',
    headers,
    body: JSON.stringify({ title }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Failed to create conversation.');
  return data.conversation;
}

export async function fetchConversationWithMessages(
  conversationId: string
): Promise<{ conversation: ConversationRecord; messages: MessageRecord[] }> {
  const headers = await authHeaders();
  const res = await fetch(`/api/conversations/${encodeURIComponent(conversationId)}`, { headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Failed to load conversation.');
  return { conversation: data.conversation, messages: data.messages || [] };
}

export async function renameConversation(
  conversationId: string,
  title: string
): Promise<ConversationRecord> {
  const headers = await authHeaders();
  const res = await fetch(`/api/conversations/${encodeURIComponent(conversationId)}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ title }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Failed to rename conversation.');
  return data.conversation;
}

export async function deleteConversation(conversationId: string): Promise<void> {
  const headers = await authHeaders();
  const res = await fetch(`/api/conversations/${encodeURIComponent(conversationId)}`, {
    method: 'DELETE',
    headers,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Failed to delete conversation.');
}

export async function clearConversationMessages(conversationId: string): Promise<void> {
  const headers = await authHeaders();
  const res = await fetch(`/api/conversations/${encodeURIComponent(conversationId)}/messages`, {
    method: 'DELETE',
    headers,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Failed to clear conversation.');
}

export async function saveConversationMessages(
  conversationId: string,
  payload: {
    userMessage?: string;
    assistantMessage?: string;
    title?: string;
  }
): Promise<MessageRecord[]> {
  const headers = await authHeaders();
  const res = await fetch(`/api/conversations/${encodeURIComponent(conversationId)}/messages`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Failed to save messages.');
  return data.messages || [];
}

export async function sendOpenAIMessage(
  conversationId: string,
  message: string,
  model?: string
): Promise<{ reply: string; model: string; messages: MessageRecord[] }> {
  const headers = await authHeaders();
  const res = await fetch('/api/ai/chat', {
    method: 'POST',
    headers,
    body: JSON.stringify({ conversationId, message, model }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Failed to get AI response.');
  return data;
}
