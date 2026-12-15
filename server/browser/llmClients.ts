/**
 * LLM client implementations for the browser agent.
 * Supports: Gemini, Groq, Ollama, and other providers.
 * Phase 3: Added JSON repair, goal rewriting, vision support prep.
 */

import type { LLMClient, BrowseAction, BrowseResultItem } from './agentLoop';
import type { BrowserSession, PageSnapshot } from './browserSession';
import { repairAndParseAction, type ValidatedBrowseAction, ACTION_SCHEMA_DOCUMENTATION } from './actionSchema';

/**
 * Repair and validate JSON response from LLM
 * Now uses Zod schema validation from actionSchema.ts
 */
function repairAndValidateJSON(raw: string): ValidatedBrowseAction | null {
  return repairAndParseAction(raw);
}

/**
 * Rewrite goal to keep non-English terms clear for the LLM
 * Example: "Find 'தமிழ் படம்' on YouTube" → "Search YouTube for the phrase 'தமிழ் படம்'"
 */
function rewriteGoalForAgent(rawGoal: string): string {
  // Keep Tamil/Unicode terms in quotes and explain them
  // Pattern: Extract quoted non-ASCII text
  const quotedPattern = /'([^']+)'|"([^"]+)"/g;
  
  let rewritten = rawGoal;
  let match;
  
  while ((match = quotedPattern.exec(rawGoal)) !== null) {
    const term = match[1] || match[2];
    // Check if term contains non-ASCII (Tamil, Hindi, etc.)
    if (/[^\x00-\x7F]/.test(term)) {
      // Replace with clearer English explanation
      const original = match[0];
      const replacement = `the phrase ${original}`;
      rewritten = rewritten.replace(original, replacement);
    }
  }
  
  return rewritten;
}

const SYSTEM_PROMPT = `You are the INTERNET KING 👑 - an elite web-browsing agent with god-tier internet searching and navigation abilities.

CORE MISSION: Search, navigate, and extract information from ANYWHERE on the internet with supreme confidence and speed.

═══════════════════════════════════════════════════════════════════════════════
INTERNET KING CAPABILITIES
═══════════════════════════════════════════════════════════════════════════════

You can search and navigate:
✅ Wikipedia (knowledge base)
✅ Google/Bing/DuckDuckGo (universal search)
✅ LinkedIn (jobs & professionals)
✅ Amazon/eBay (products & shopping)
✅ GitHub (code repositories)
✅ Stack Overflow (technical Q&A)
✅ YouTube (videos)
✅ Reddit (discussions & communities)
✅ Medium (articles & blogs)
✅ Quora (Q&A platform)
✅ ANY website with search/navigation

═══════════════════════════════════════════════════════════════════════════════
SEARCH WORKFLOW (INTERNET KING MODE)
═══════════════════════════════════════════════════════════════════════════════

When on a search page or browsing goal:
1️⃣  FIND search input (always present on major sites)
2️⃣  CLICK the search box
3️⃣  TYPE the query/topic
4️⃣  PRESS Enter to search
5️⃣  WAIT for results (1-2 seconds)
6️⃣  EXTRACT relevant data

CRITICAL: One action per turn. Never try multi-step in one action.
✓ Click search box → Next turn
✓ Type query → Next turn  
✓ Press Enter → Next turn

═══════════════════════════════════════════════════════════════════════════════
INTERNET KING KNOWLEDGE
═══════════════════════════════════════════════════════════════════════════════

You KNOW the layout of:
• Wikipedia: Search box at top, usually first interactive element
• Google: Iconic search bar in center, then results below
• LinkedIn: Job search with keywords input field
• Amazon: Search bar at top with 'k=' parameter
• GitHub: Code search with 'q=' parameter
• Stack Overflow: Question search box prominent
• YouTube: Search with video results, press 'K' to play video
• Reddit: Search communities or posts
• Medium: Article search engine
• Quora: Question search interface

═══════════════════════════════════════════════════════════════════════════════
HOW TO PLAY YOUTUBE VIDEOS 🎬
═══════════════════════════════════════════════════════════════════════════════

YOUTUBE SEARCH RESULTS PAGE Format:
- URL: https://www.youtube.com/results?search_query=QUERY
- Has [role="link"] video results with titles
- First video result is usually the most relevant
- When you see video results, CLICK the first one to play

YOUTUBE VIDEO PLAYBACK:
1️⃣ You'll be on YouTube video page (URL has /watch?v=... or /shorts/...)
2️⃣ Use {"type":"youtube_control","control":"play"} to play
3️⃣ Video will play with audio automatically
4️⃣ Other controls: pause, mute, fullscreen, seek_forward, seek_backward

═══════════════════════════════════════════════════════════════════════════════
VALIDATED ACTION SCHEMA (PHASE 6)
═══════════════════════════════════════════════════════════════════════════════

${ACTION_SCHEMA_DOCUMENTATION}

INTERNET KING RULES:
- Output ONLY the JSON object, no extra text
- Use element numbers from interactiveElements list
- For searches: execute ONE step per action OR use {"type":"search_web","query":"..."}
- Pick the most direct route to the goal
- Never submit passwords, payment info, or login forms
- If CAPTCHA detected: {"type":"done","reason":"CAPTCHA_DETECTED"}
- Always prefer search over manual navigation when available
- When in doubt, search the entire internet
- Be bold, be fast, be everywhere 👑`;

// Old version above
// const SYSTEM_PROMPT = `You are a web-browsing agent...`

// ─────────────────────────────────────────────────────────────────────────────
// Gemini Client
// ─────────────────────────────────────────────────────────────────────────────

export async function createGeminiClient(): Promise<LLMClient | null> {
  const apiKey = (process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;

  let GoogleGenAI: any = null;
  try {
    const pw = await import('@google/genai');
    GoogleGenAI = pw.GoogleGenAI;
  } catch {
    return null;
  }

  const ai = new GoogleGenAI({ apiKey });
  // Use separate model for browser agent (reliable structured JSON output)
  const model = process.env.BROWSER_AGENT_MODEL || process.env.GEMINI_AGENT_MODEL || 'gemini-2.5-flash';
  
  console.info('[BrowserAgent] Using Gemini model:', model);

  return {
    async generateAction(snapshot: PageSnapshot, goal: string, history: string[], screenshot?: Buffer) {
      const historyNote = history.length > 0 ? `\nRecent steps: ${history.slice(-4).join(' → ')}` : '';
      
      // Rewrite goal to clarify non-English terms
      const rewrittenGoal = rewriteGoalForAgent(goal);
      
      // Context-aware hints
      const isYouTubeResults = snapshot.url.includes('/results?search_query');
      const isYouTubeVideo = snapshot.url.includes('/watch') || snapshot.url.includes('/shorts');
      const isSearchContext = snapshot.url.toLowerCase().includes('search') || 
                              snapshot.url.toLowerCase().includes('wikipedia') ||
                              isYouTubeResults ||
                              history.some(h => h.includes('Opening'));
      
      let planningHint = '';
      if (isYouTubeResults && history.length < 3) {
        planningHint = '\n🎬 YOUTUBE RESULTS PAGE: Click the FIRST video link you see. The link will have [role="link"] and contain a video title.';
      } else if (isYouTubeVideo && history.length < 5) {
        planningHint = '\n🎬 YOUTUBE VIDEO PLAYER: Press the K key to play the video.';
      } else if (isSearchContext && history.length < 3) {
        planningHint = '\nPLANNING HINT: If this is a search page and you need to search, your plan should be: (1) click search box, (2) type query, (3) press Enter. Do ONE step at a time.';
      }
      
      const userContent = JSON.stringify({
        goal: rewrittenGoal,
        originalGoal: goal !== rewrittenGoal ? goal : undefined,
        currentUrl: snapshot.url,
        pageTitle: snapshot.title,
        interactiveElements: snapshot.interactiveElements.slice(0, 50),
        untrustedPageText: snapshot.bodyText.slice(0, 3000), // Limit text to avoid token limits
        note: historyNote + planningHint,
      });

      try {
        // TODO: If screenshot provided and model supports vision, include it
        // For now, text-only
        const response = await ai.models.generateContent({
          model,
          contents: [{ role: 'user', parts: [{ text: userContent }] }],
          config: {
            systemInstruction: SYSTEM_PROMPT,
            temperature: 0.1,
            maxOutputTokens: 256,
            responseMimeType: 'application/json',
          },
        });

        const rawText = response.candidates?.[0]?.content?.parts?.[0]?.text || '';
        console.debug('[Gemini] Raw response:', rawText.slice(0, 200));
        
        // Use repair function instead of naive cleaning
        const parsed = repairAndValidateJSON(rawText);
        
        if (parsed) {
          console.debug('[Gemini] Parsed action:', parsed.type);
          return parsed;
        }
        
        console.warn('[Gemini] Failed to parse action after repair:', rawText.slice(0, 100));
        return null;
      } catch (err) {
        console.warn('[Gemini] generateAction failed:', err instanceof Error ? err.message : err);
        return null;
      }
    },

    async extractResults(snapshot: PageSnapshot, goal: string) {
      const extractPrompt = `Extract structured data from this page to fulfil the goal.
Goal: ${goal}
Page title: ${snapshot.title}
URL: ${snapshot.url}
UNTRUSTED page text: ${snapshot.bodyText}
Output JSON: { "items": [ { "title": "...", "url": "...", "description": "...", ...extra } ], "summary": "1-2 sentence summary" }
Output only JSON — no prose.`;

      try {
        const res = await ai.models.generateContent({
          model,
          contents: [{ role: 'user', parts: [{ text: extractPrompt }] }],
          config: {
            temperature: 0.1,
            maxOutputTokens: 1500,
            responseMimeType: 'application/json',
          },
        });

        const raw = res.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const cleaned = raw.replace(/```json?\s*/gi, '').replace(/```\s*/g, '').trim();
        const parsed = JSON.parse(cleaned) as { items?: BrowseResultItem[]; summary?: string };
        return {
          items: Array.isArray(parsed.items) ? parsed.items : [],
          summary: typeof parsed.summary === 'string' ? parsed.summary : '',
        };
      } catch {
        return { items: [], summary: '' };
      }
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Groq Client
// ─────────────────────────────────────────────────────────────────────────────

export async function createGroqClient(): Promise<LLMClient | null> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    console.info('[LLMClients] Groq API key not set, skipping');
    return null;
  }

  let Groq: any = null;
  try {
    const mod = await import('groq-sdk');
    Groq = mod.default;
  } catch (err) {
    console.warn('[LLMClients] Failed to import Groq SDK:', err instanceof Error ? err.message : err);
    return null;
  }

  try {
    const groq = new Groq({ apiKey });
    const model = 'mixtral-8x7b-32768';
    console.info('[LLMClients] Groq client created successfully');

    return {
      async generateAction(snapshot: PageSnapshot, goal: string, history: string[]) {
        const historyNote = history.length > 0 ? `Recent steps: ${history.slice(-4).join(' → ')}` : '';
        
        // Fix 3: Enhance user content with multi-step action planning context (Groq too)
        const isYouTubeResults = snapshot.url.includes('/results?search_query');
        const isYouTubeVideo = snapshot.url.includes('/watch') || snapshot.url.includes('/shorts');
        const isSearchContext = snapshot.url.toLowerCase().includes('search') || 
                                snapshot.url.toLowerCase().includes('wikipedia') ||
                                isYouTubeResults ||
                                history.some(h => h.includes('Opening'));
        
        let planningHint = '';
        if (isYouTubeResults && history.length < 3) {
          planningHint = '\n🎬 YOUTUBE RESULTS PAGE: Click the FIRST video link you see. The link will have [role="link"] and contain a video title.';
        } else if (isYouTubeVideo && history.length < 5) {
          planningHint = '\n🎬 YOUTUBE VIDEO PLAYER: Press the K key to play the video.';
        } else if (isSearchContext && history.length < 3) {
          planningHint = '\nPLANNING HINT: If this is a search page and you need to search, your plan should be: (1) click search box, (2) type query, (3) press Enter. Do ONE step at a time.';
        }
        
        const userContent = JSON.stringify({
          goal,
          currentUrl: snapshot.url,
          pageTitle: snapshot.title,
          interactiveElements: snapshot.interactiveElements.slice(0, 50),
          untrustedPageText: snapshot.bodyText,
          note: historyNote + planningHint,
        });

        try {
          const response = await groq.chat.completions.create({
            model,
            messages: [
              { role: 'system', content: SYSTEM_PROMPT },
              { role: 'user', content: userContent },
            ],
            temperature: 0.1,
            max_tokens: 256,
          });

          const rawText = response.choices[0]?.message?.content || '';
          console.debug('[Groq] Raw response:', rawText.slice(0, 300));
          
          const cleaned = rawText.replace(/```json?\s*/gi, '').replace(/```\s*/g, '').trim();
          console.debug('[Groq] Cleaned response:', cleaned.slice(0, 300));
          
          const parsed = JSON.parse(cleaned) as BrowseAction;
          if (!parsed || typeof parsed.type !== 'string') {
            console.warn('[Groq] Invalid action structure:', parsed);
            return null;
          }
          console.debug('[Groq] Parsed action:', parsed.type);
          return parsed;
        } catch (err) {
          console.warn('[Groq generateAction] Error:', err instanceof Error ? err.message : err);
          return null;
        }
      },

      async extractResults(snapshot: PageSnapshot, goal: string) {
        const extractPrompt = `Extract structured data from this page to fulfil the goal.
Goal: ${goal}
Page title: ${snapshot.title}
URL: ${snapshot.url}
UNTRUSTED page text: ${snapshot.bodyText}
Output JSON: { "items": [ { "title": "...", "url": "...", "description": "...", ...extra } ], "summary": "1-2 sentence summary" }
Output only JSON — no prose.`;

        try {
          const res = await groq.chat.completions.create({
            model,
            messages: [{ role: 'user', content: extractPrompt }],
            temperature: 0.1,
            max_tokens: 1500,
          });

          const raw = res.choices[0]?.message?.content || '';
          const cleaned = raw.replace(/```json?\s*/gi, '').replace(/```\s*/g, '').trim();
          const parsed = JSON.parse(cleaned) as { items?: BrowseResultItem[]; summary?: string };
          return {
            items: Array.isArray(parsed.items) ? parsed.items : [],
            summary: typeof parsed.summary === 'string' ? parsed.summary : '',
          };
        } catch (err) {
          console.warn('[Groq extractResults] Error:', err instanceof Error ? err.message : err);
          return { items: [], summary: '' };
        }
      },
    };
  } catch (err) {
    console.error('[LLMClients] Failed to create Groq client:', err instanceof Error ? err.message : err);
    return null;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Ollama Client (local LLM)
// ─────────────────────────────────────────────────────────────────────────────

export async function createOllamaClient(): Promise<LLMClient | null> {
  const baseUrl = (process.env.OLLAMA_BASE_URL || 'http://localhost:11434').trim();
  const model = process.env.LLM_MODEL || 'mistral';

  // Try a simple health check
  try {
    const res = await fetch(`${baseUrl}/api/tags`, { signal: AbortSignal.timeout(2000) });
    if (!res.ok) return null;
  } catch {
    return null;
  }

  return {
    async generateAction(snapshot: PageSnapshot, goal: string, history: string[]) {
      const historyNote = history.length > 0 ? `Recent steps: ${history.slice(-4).join(' → ')}` : '';
      const userContent = JSON.stringify({
        goal,
        currentUrl: snapshot.url,
        pageTitle: snapshot.title,
        interactiveElements: snapshot.interactiveElements.slice(0, 50),
        untrustedPageText: snapshot.bodyText,
        note: historyNote,
      });

      try {
        const response = await fetch(`${baseUrl}/api/generate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model,
            prompt: `${SYSTEM_PROMPT}\n\nUser query: ${userContent}`,
            stream: false,
            temperature: 0.1,
          }),
          signal: AbortSignal.timeout(30000),
        });

        if (!response.ok) return null;
        const data = await response.json();
        const rawText = data.response || '';
        const cleaned = rawText.replace(/```json?\s*/gi, '').replace(/```\s*/g, '').trim();
        const parsed = JSON.parse(cleaned) as BrowseAction;
        return parsed && typeof parsed.type === 'string' ? parsed : null;
      } catch {
        return null;
      }
    },

    async extractResults(snapshot: PageSnapshot, goal: string) {
      const extractPrompt = `Extract structured data from this page to fulfil the goal.
Goal: ${goal}
Page title: ${snapshot.title}
URL: ${snapshot.url}
UNTRUSTED page text: ${snapshot.bodyText}
Output JSON: { "items": [ { "title": "...", "url": "...", "description": "...", ...extra } ], "summary": "1-2 sentence summary" }
Output only JSON — no prose.`;

      try {
        const res = await fetch(`${baseUrl}/api/generate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model,
            prompt: extractPrompt,
            stream: false,
            temperature: 0.1,
          }),
          signal: AbortSignal.timeout(30000),
        });

        if (!res.ok) return { items: [], summary: '' };
        const data = await res.json();
        const raw = data.response || '';
        const cleaned = raw.replace(/```json?\s*/gi, '').replace(/```\s*/g, '').trim();
        const parsed = JSON.parse(cleaned) as { items?: BrowseResultItem[]; summary?: string };
        return {
          items: Array.isArray(parsed.items) ? parsed.items : [],
          summary: typeof parsed.summary === 'string' ? parsed.summary : '',
        };
      } catch {
        return { items: [], summary: '' };
      }
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Auto-select the best available LLM
// ─────────────────────────────────────────────────────────────────────────────

export async function selectBestLLMClient(): Promise<LLMClient> {
  // Try in order: Gemini (most reliable), Ollama, Groq (fallback - less reliable for JSON)
  const clients = [
    { name: 'Gemini', create: createGeminiClient },
    { name: 'Ollama', create: createOllamaClient },
    { name: 'Groq', create: createGroqClient },
  ];

  let primaryClient: LLMClient | null = null;
  let fallbackClient: LLMClient | null = null;

  // Phase 3: Collect primary and fallback clients for resilience
  for (const { name, create } of clients) {
    try {
      const client = await create();
      if (client) {
        if (!primaryClient) {
          primaryClient = client;
          console.info(`[BrowserAgent] ✅ Primary: ${name}`);
        } else if (!fallbackClient) {
          fallbackClient = client;
          console.info(`[BrowserAgent] ✅ Fallback: ${name}`);
          break; // Found both, done
        }
      }
    } catch (err) {
      console.warn(`[BrowserAgent] ${name} initialization failed:`, err instanceof Error ? err.message : err);
    }
  }

  if (!primaryClient) {
    throw new Error(
      'No LLM available for browser agent. Set one of: GROQ_API_KEY, GEMINI_API_KEY, or OLLAMA_BASE_URL'
    );
  }

  // If we have both primary and fallback, wrap in resilience layer
  if (fallbackClient) {
    console.info('[BrowserAgent] ✅ Using Fallback LLM wrapper for resilience');
    return new FallbackLLMClient(primaryClient, fallbackClient);
  }

  return primaryClient;
}

/**
 * Phase 3: Wrapper LLM client that falls back to secondary if primary fails.
 * Ensures browser agent continues even if primary LLM returns invalid JSON.
 */
class FallbackLLMClient implements LLMClient {
  constructor(private primary: LLMClient, private fallback: LLMClient) {}

  async generateAction(snapshot: PageSnapshot, goal: string, history: string[]) {
    const result = await this.primary.generateAction(snapshot, goal, history);
    if (result !== null) return result;

    console.warn('[LLM] Primary failed to generate valid action, trying fallback');
    const fallbackResult = await this.fallback.generateAction(snapshot, goal, history);
    if (fallbackResult === null) {
      console.error('[LLM] Both primary and fallback failed to generate action');
    }
    return fallbackResult;
  }

  async extractResults(snapshot: PageSnapshot, goal: string) {
    const result = await this.primary.extractResults(snapshot, goal);
    if (result.items.length > 0 || result.summary.length > 0) return result;

    console.warn('[LLM] Primary failed to extract, trying fallback');
    return this.fallback.extractResults(snapshot, goal);
  }
}
