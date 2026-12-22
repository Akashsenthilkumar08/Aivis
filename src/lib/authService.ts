import { supabase, isSupabaseFrontendConfigured } from './supabase';

export interface AppUser {
  id: string;
  email: string;
  name: string;
}

export interface AuthSessionResult {
  user: AppUser;
  accessToken: string;
}

const TOKEN_STORAGE_KEY = 'aivis_auth_token';
const USER_STORAGE_KEY = 'aivis_user';

export function getStoredAccessToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY) || sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function getStoredUser(): AppUser | null {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY) || sessionStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AppUser;
    if (parsed && typeof parsed.id === 'string' && typeof parsed.email === 'string') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function persistSession(session: AuthSessionResult, rememberMe: boolean) {
  try {
    // Always wipe both storages before writing the new user's session to prevent stale overlap
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(USER_STORAGE_KEY);
    localStorage.removeItem('aivis_user_id');
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    sessionStorage.removeItem(USER_STORAGE_KEY);

    const target = rememberMe ? localStorage : sessionStorage;
    target.setItem(TOKEN_STORAGE_KEY, session.accessToken);
    target.setItem(USER_STORAGE_KEY, JSON.stringify(session.user));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Completely clears all authentication tokens and local chat state for the active user.
 * Guarantees no previous user's messages remain cached in memory or browser storage.
 */
export function clearLocalAuthState(): void {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(USER_STORAGE_KEY);
    localStorage.removeItem('aivis_user_id');
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    sessionStorage.removeItem(USER_STORAGE_KEY);

    // Clear any legacy localStorage chat caches to enforce strict account isolation
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('nexus_ai_sessions_v2')) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore
  }
}

export async function signUpWithEmail(
  name: string,
  email: string,
  password: string
): Promise<AuthSessionResult> {
  const cleanEmail = email.trim().toLowerCase();
  const cleanName = name.trim() || cleanEmail.split('@')[0] || 'User';

  if (isSupabaseFrontendConfigured && supabase) {
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: { name: cleanName },
      },
    });
    if (error) throw new Error(error.message);
    if (!data.user) throw new Error('Account creation failed. Please try again.');

    const accessToken = data.session?.access_token || '';
    const result: AuthSessionResult = {
      user: { id: data.user.id, email: data.user.email || cleanEmail, name: cleanName },
      accessToken,
    };
    if (accessToken) persistSession(result, true);
    return result;
  }

  // Local backend JWT fallback
  const res = await fetch('/api/auth/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: cleanName, email: cleanEmail, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not create account.');

  const result: AuthSessionResult = {
    user: data.user,
    accessToken: data.token,
  };
  persistSession(result, true);
  return result;
}

export async function signInWithEmail(
  email: string,
  password: string,
  rememberMe: boolean
): Promise<AuthSessionResult> {
  const cleanEmail = email.trim().toLowerCase();

  if (isSupabaseFrontendConfigured && supabase) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });
    if (error) throw new Error(error.message);
    if (!data.user || !data.session?.access_token) {
      throw new Error('Sign in failed. Please check your credentials.');
    }

    const result: AuthSessionResult = {
      user: {
        id: data.user.id,
        email: data.user.email || cleanEmail,
        name:
          (data.user.user_metadata?.name as string) ||
          (data.user.user_metadata?.full_name as string) ||
          cleanEmail.split('@')[0] ||
          'User',
      },
      accessToken: data.session.access_token,
    };
    persistSession(result, rememberMe);
    return result;
  }

  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: cleanEmail, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Invalid email or password.');

  const result: AuthSessionResult = {
    user: data.user,
    accessToken: data.token,
  };
  persistSession(result, rememberMe);
  return result;
}

export async function signInWithGoogleOAuth(): Promise<void> {
  if (!isSupabaseFrontendConfigured || !supabase) {
    throw new Error('Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable Google OAuth.');
  }
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin,
    },
  });
  if (error) throw new Error(error.message);
}

export async function exchangeSocialLogin(email: string, name: string): Promise<AuthSessionResult> {
  const res = await fetch('/api/auth/social', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: email.trim().toLowerCase(), name: name.trim() }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Social sign-in failed.');
  const result: AuthSessionResult = {
    user: data.user,
    accessToken: data.token,
  };
  persistSession(result, true);
  return result;
}

export async function signOutCurrentUser(): Promise<void> {
  if (isSupabaseFrontendConfigured && supabase) {
    try {
      await supabase.auth.signOut();
    } catch {
      // still clear local state below
    }
  }
  clearLocalAuthState();
}

export async function getActiveAuthToken(): Promise<string | null> {
  if (isSupabaseFrontendConfigured && supabase) {
    const { data } = await supabase.auth.getSession();
    if (data?.session?.access_token) {
      return data.session.access_token;
    }
  }
  return getStoredAccessToken();
}
