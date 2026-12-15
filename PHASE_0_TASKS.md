# Phase 0: Bug Fixes & Stabilization - Task List

## Overview
Fix critical issues in existing Aivis Live audio relay before adding camera, screen, browser, and Google integrations.

**Timeline**: This week  
**Goal**: Stable Live foundation with proper text streaming, language detection, and tool honesty

---

## Task 0.1: Fix Text Streaming (Merge Output Chunks)

**Status**: Not started  
**Files affected**: `src/live/liveClient.ts`, `src/live/LiveUI.tsx`  
**Estimated**: 2 hours  

### Description
Currently, when the agent streams multi-chunk responses, each `output_transcript` event displays as a separate fragment in the timeline. This breaks readability for long responses.

### Current Behavior
```
Timeline shows:
- "The capital of"
- "France is"
- "Paris, which is"
- "a beautiful city"
```

### Expected Behavior
```
Timeline shows:
- "The capital of France is Paris, which is a beautiful city"
```

### Implementation Plan
1. In `liveClient.ts`: Add text debouncer that waits 500ms between events
2. If new text arrives within 500ms, merge it instead of sending to UI
3. When 500ms passes without new text, finalize and send merged chunk to UI
4. Update `LiveUI.tsx` to handle merged text events

### Acceptance Criteria
- [ ] Multiple output_transcript events within 500ms merge into one display
- [ ] Long responses (10+ sentences) show as single timeline item
- [ ] User sees no fragmentation or stutter in text display
- [ ] No lag or delay in showing final text

### Testing Steps
1. Start server: `npm run dev`
2. Open browser: `http://localhost:5173`
3. Send a request that generates a 5+ sentence response
4. Verify: Response appears as single item, not fragments

---

## Task 0.2: Fix Language Detection

**Status**: Not started  
**Files affected**: `server/liveRelay.ts`, `server/live/` (audio processing)  
**Estimated**: 1.5 hours  

### Description
Language auto-detection sometimes fails or selects wrong language, causing TTS voice to not match input language.

### Expected Behavior
- Input language correctly detected from user's spoken audio
- Fallback to English if detection fails (no crashes)
- TTS voice matches detected language

### Implementation Plan
1. Review current language detection logic in `liveRelay.ts`
2. Add debug logging: `[Language] Detected: {lang} from input`
3. Ensure fallback to English if detection fails
4. Test with multiple languages: English, Spanish, French, German
5. Verify TTS voice voices file has matching languages

### Acceptance Criteria
- [ ] Language correctly detected for EN, ES, FR, DE
- [ ] No crashes on unknown languages (fallback to EN)
- [ ] TTS voice file includes voice variants for detected languages
- [ ] Debug logs show detection: `[Language] Detected: ES from Spanish input`

### Testing Steps
1. Start server: `npm run dev`
2. Speak in Spanish to agent
3. Verify: Language detector shows "ES"
4. Verify: TTS voice is Spanish
5. Listen: Voice output sounds like Spanish speaker
6. Repeat for EN, FR, DE

---

## Task 0.3: Enforce Tool Result Honesty

**Status**: Not started  
**Files affected**: `server/liveRelay.ts`, `server/live/toolExecution.ts` (or similar)  
**Estimated**: 1 hour  

### Description
When tools execute, the LLM sometimes claims success even if the tool failed. This is especially problematic for browser agent (blank Chrome pages, missing data).

### Current Behavior
Tool execution:
```json
{
  "tool": "browse_web",
  "args": { "url": "https://invalid-url-xyz.com" },
  "result": { "error": "Network error" }
}
```

LLM response:
```
"I successfully visited the website and found the information."
```
(But it didn't!)

### Expected Behavior
1. Tool result includes explicit `success` field
2. Failed results include `error` reason
3. LLM forced to acknowledge failure, not hide it

```json
{
  "tool": "browse_web",
  "args": { "url": "https://devpost.com/hackathons" },
  "result": { "success": false, "error": "Network timeout after 10s" }
}
```

LLM response:
```
"I attempted to visit Devpost but encountered a network timeout. 
Let me try a different approach..."
```

### Implementation Plan
1. Find tool execution layer in `liveRelay.ts`
2. Wrap tool results with `{ success: boolean, error?: string, ... }`
3. Add debug logging: `[Tool] {toolName} → {success ? 'success' : 'failed'}: {msg}`
4. Update LLM system prompt to enforce acknowledging tool failures
5. Test with intentional tool failures

### Acceptance Criteria
- [ ] All tool results include explicit `success` field
- [ ] Failed results include `error` field with reason
- [ ] Browser agent respects failed actions (doesn't claim success on blank page)
- [ ] Debug logs show: `[Tool] browse_web → failed: Network error`
- [ ] LLM explicitly acknowledges failures in responses

### Testing Steps
1. Set up browser agent with invalid URL
2. Verify error logged: `[Tool] browse_web → failed`
3. Verify LLM response acknowledges failure
4. Try valid URL, verify success logged and browser shows page

---

## Phase 0 Integration Test

**Files**: All above  
**Estimated**: 30 minutes  

### Full End-to-End Test
1. Start server: `npm run dev`
2. Open browser: `http://localhost:5173`
3. Test multi-chunk response (Task 0.1):
   - Ask: "Tell me about the history of AI in 10 sentences"
   - Verify: Response appears as single item, not fragments
4. Test language detection (Task 0.2):
   - Speak in Spanish
   - Verify: "ES" language selected
   - Verify: Spanish voice plays response
5. Test tool honesty (Task 0.3):
   - Trigger browser agent with invalid URL
   - Verify: Error logged and displayed
   - Verify: LLM acknowledges failure

### Exit Criteria
- [ ] All three bug fixes implemented and tested
- [ ] No breaking changes to existing Live features
- [ ] Debug logging enabled for diagnostics
- [ ] Ready to move to Phase 1 (Camera/Screen)

---

## Debug Logging Checklist
Add these debug logs to verify fixes:

```typescript
// Task 0.1: Text merging
console.log('[Text] Received chunk:', text);
console.log('[Text] Merged buffer:', mergedText);
console.log('[Text] Finalized:', finalText);

// Task 0.2: Language detection
console.log('[Language] Detected:', detectedLang, 'from input');
console.log('[Language] TTS voice:', voiceFile);

// Task 0.3: Tool honesty
console.log('[Tool]', toolName, '→', success ? 'success' : 'failed', ':', result);
console.log('[Tool] Error:', error);
```

---

## Related Issues to Address After Phase 0
- [ ] Browser agent Groq JSON parsing (Phase 3 blocker)
- [ ] Streamed video frame handling (Phase 1 preparation)
- [ ] OAuth flow for Google integrations (Phase 2 prep)
- [ ] Database schema for memory/tasks (Phase 4 prep)

---

## Notes
- Keep all changes backward compatible
- No new dependencies unless necessary
- Test in browser before moving to next phase
- Document any gotchas or workarounds
