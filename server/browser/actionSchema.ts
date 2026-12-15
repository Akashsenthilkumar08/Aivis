/**
 * Strict action schema validation for browser automation
 * Prevents "LLM repeatedly failed to generate valid actions" errors
 * Phase 6: Validated Action System
 */

import { z } from 'zod';

// ═══════════════════════════════════════════════════════════════════════════
// VALIDATED ACTION TYPES
// ═══════════════════════════════════════════════════════════════════════════

export const GotoActionSchema = z.object({
  type: z.literal('goto'),
  url: z.string().url('Invalid URL format'),
});

export const ClickActionSchema = z.object({
  type: z.literal('click'),
  target: z.string().min(1, 'Target selector required'),
  label: z.string().optional(),
});

export const TypeActionSchema = z.object({
  type: z.literal('type'),
  target: z.string().min(1, 'Target selector required'),
  text: z.string().min(1, 'Text content required'),
});

export const PressActionSchema = z.object({
  type: z.literal('press'),
  key: z.enum([
    'Enter',
    'Escape',
    'Space',
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'Tab',
    'Backspace',
    'Delete',
    'K', // YouTube play/pause
    'F', // YouTube fullscreen
    'M', // YouTube mute
    'J', // YouTube -10s
    'L', // YouTube +10s
  ]),
});

export const ScrollActionSchema = z.object({
  type: z.literal('scroll'),
  direction: z.enum(['up', 'down', 'left', 'right']),
});

export const WaitActionSchema = z.object({
  type: z.literal('wait'),
  ms: z.number().int().min(100).max(5000), // 100ms - 5s max
});

export const ExtractActionSchema = z.object({
  type: z.literal('extract'),
});

export const DoneActionSchema = z.object({
  type: z.literal('done'),
  reason: z.string().min(1),
});

// YouTube-specific actions
export const YouTubeControlActionSchema = z.object({
  type: z.literal('youtube_control'),
  control: z.enum(['play', 'pause', 'mute', 'unmute', 'seek_forward', 'seek_backward', 'fullscreen', 'exit_fullscreen']),
  value: z.number().optional(), // For volume/seek operations
});

// Live search action (Phase 8)
export const SearchWebActionSchema = z.object({
  type: z.literal('search_web'),
  query: z.string().min(1),
  engine: z.enum(['google', 'duckduckgo', 'bing', 'wikipedia', 'youtube', 'github', 'stackoverflow']).optional(),
});

// Union of all valid actions
export const BrowseActionSchema = z.discriminatedUnion('type', [
  GotoActionSchema,
  ClickActionSchema,
  TypeActionSchema,
  PressActionSchema,
  ScrollActionSchema,
  WaitActionSchema,
  ExtractActionSchema,
  DoneActionSchema,
  YouTubeControlActionSchema,
  SearchWebActionSchema,
]);

export type ValidatedBrowseAction = z.infer<typeof BrowseActionSchema>;

// ═══════════════════════════════════════════════════════════════════════════
// VALIDATION FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Validate and parse raw LLM output into a validated action
 * Returns null if validation fails
 */
export function validateBrowseAction(raw: unknown): ValidatedBrowseAction | null {
  try {
    const result = BrowseActionSchema.safeParse(raw);
    
    if (!result.success) {
      console.warn('[ActionSchema] Validation failed:', result.error.issues);
      return null;
    }
    
    return result.data;
  } catch (err) {
    console.error('[ActionSchema] Validation error:', err);
    return null;
  }
}

/**
 * Repair common LLM output issues before validation
 * - Strip markdown code fences
 * - Fix trailing commas
 * - Normalize whitespace
 * - Convert common typos
 */
export function repairAndParseAction(rawText: string): ValidatedBrowseAction | null {
  if (!rawText || typeof rawText !== 'string') return null;

  try {
    // Strip markdown code fences
    let cleaned = rawText.replace(/```json?\s*/gi, '').replace(/```\s*/g, '').trim();

    // Fix trailing commas before } or ]
    cleaned = cleaned.replace(/,(\s*[}\]])/g, '$1');

    // Normalize common typos in action types
    cleaned = cleaned
      .replace(/"type"\s*:\s*"click_element"/gi, '"type":"click"')
      .replace(/"type"\s*:\s*"type_text"/gi, '"type":"type"')
      .replace(/"type"\s*:\s*"press_key"/gi, '"type":"press"')
      .replace(/"type"\s*:\s*"navigate"/gi, '"type":"goto"')
      .replace(/"type"\s*:\s*"finish"/gi, '"type":"done"');

    // Try to parse JSON
    const parsed = JSON.parse(cleaned);

    // Validate with Zod schema
    return validateBrowseAction(parsed);
  } catch (err) {
    console.warn('[ActionSchema] Failed to repair and parse:', err);
    return null;
  }
}

/**
 * Generate helpful validation error message for debugging
 */
export function getValidationErrorMessage(raw: unknown): string {
  try {
    const result = BrowseActionSchema.safeParse(raw);
    
    if (result.success) {
      return 'No validation errors';
    }
    
    const errors = result.error.issues.map((e: any) => `${e.path.join('.')}: ${e.message}`).join(', ');
    return `Validation errors: ${errors}`;
  } catch (err) {
    return `Parse error: ${err instanceof Error ? err.message : String(err)}`;
  }
}

/**
 * Check if action is safe to execute (no sensitive operations)
 */
export function isSafeAction(action: ValidatedBrowseAction): { safe: boolean; reason?: string } {
  // Block password typing (handled at execution level too)
  if (action.type === 'type') {
    if (action.target.toLowerCase().includes('password')) {
      return { safe: false, reason: 'Password field typing is blocked for security' };
    }
  }

  // Block sensitive goto URLs
  if (action.type === 'goto') {
    const url = action.url.toLowerCase();
    const blockedPatterns = [
      'delete',
      'remove',
      'purchase',
      'checkout',
      'payment',
      'billing',
      'admin',
      'settings',
      'confirm',
    ];
    
    for (const pattern of blockedPatterns) {
      if (url.includes(pattern)) {
        return { safe: false, reason: `URL contains sensitive pattern: ${pattern}` };
      }
    }
  }

  return { safe: true };
}

// ═══════════════════════════════════════════════════════════════════════════
// ACTION METADATA FOR LLM PROMPT
// ═══════════════════════════════════════════════════════════════════════════

export const ACTION_SCHEMA_DOCUMENTATION = `
Available action types (output ONLY ONE valid JSON object):

1. NAVIGATE TO URL
   {"type":"goto","url":"https://example.com"}

2. CLICK ELEMENT
   {"type":"click","target":"[N]","label":"description"}
   - target: Element index from interactiveElements list (e.g., "[3]")
   - label: Optional human-readable description

3. TYPE TEXT
   {"type":"type","target":"[N]","text":"search query"}
   - target: Element index (must be input field)
   - text: Text to type

4. PRESS KEY
   {"type":"press","key":"Enter"}
   - key: One of: Enter, Escape, Space, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, Tab, K (YouTube play), F (YouTube fullscreen), M (mute), J/L (seek)

5. SCROLL PAGE
   {"type":"scroll","direction":"down"}
   - direction: One of: up, down, left, right

6. WAIT
   {"type":"wait","ms":1500}
   - ms: Milliseconds to wait (100-5000)

7. EXTRACT RESULTS
   {"type":"extract"}
   - Use when page shows the final results you need

8. DONE/FINISH
   {"type":"done","reason":"goal achieved"}
   - Use when task is complete

9. YOUTUBE CONTROLS (Phase 6)
   {"type":"youtube_control","control":"play"}
   - control: One of: play, pause, mute, unmute, seek_forward, seek_backward, fullscreen, exit_fullscreen

10. SEARCH WEB (Phase 8)
    {"type":"search_web","query":"search terms","engine":"google"}
    - query: Search terms
    - engine: Optional search engine (default: google)

CRITICAL RULES:
✅ Output ONLY valid JSON - no prose, no markdown, no explanations
✅ Use exact field names and types as shown
✅ One action per turn
✅ Use element indices from the provided interactiveElements list
✅ Never use made-up selectors or indices
✅ If CAPTCHA detected: {"type":"done","reason":"CAPTCHA_DETECTED"}
`;
