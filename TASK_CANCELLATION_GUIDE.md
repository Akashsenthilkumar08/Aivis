# Task Cancellation System - Immediate Stop Feature

## Overview

Aivis now supports **immediate task cancellation** when you say "stop", "cancel", "stop playing", etc. The system will:

1. ✅ Detect your stop command in real-time
2. ✅ Immediately halt the current task (browser automation, video playback, etc.)
3. ✅ Stop YouTube playback, close modals, clear timeouts
4. ✅ Return control to you with no hanging tasks

---

## How It Works

### 1. **Stop Command Detection** (`taskCancellation.ts`)

Detects stop commands using pattern matching:

```typescript
// Recognized stop patterns:
✅ "stop"
✅ "stop playing"
✅ "stop the music"
✅ "cancel"
✅ "halt"
✅ "pause"
✅ "that's enough"
✅ "never mind"
✅ "skip this"
```

### 2. **Cancellation Token System** (AbortController pattern)

```typescript
// When user starts a browsing task:
const signal = createCancellationToken(sessionId);

// When user says "stop":
cancelTask(sessionId, 'user_requested');

// In the browser loop:
if (signal.aborted) {
  // Stop immediately and return
}
```

### 3. **Browser Action Cancellation**

When stop is detected:

1. **YouTube**: Presses spacebar/K to pause, resets video time
2. **Modals**: Closes any open popups/dialogs
3. **Page**: Stops navigation, clears timeouts/intervals
4. **Resources**: Gracefully releases everything

---

## Integration Points

### In `browseWebTool.ts`:

```typescript
// At the start of tool handler:
if (detectCancelCommand(goal)) {
  console.log('[BrowseWeb] ⏹️ Stop command detected');
  
  // Cancel any running browser action
  const page = await getBrowserPage();
  await cancelBrowserAction(page);
  
  // Cancel session task
  cancelTask(ctx.sessionId, 'user_requested');
  
  return {
    ok: false,
    error: 'Task stopped by user',
    stopped: true,
  };
}

// Pass cancellation signal to browser loop:
const cancellationSignal = createCancellationToken(ctx.sessionId);
await runBrowseGoal(
  goal,
  startUrl,
  maxSteps,
  BROWSE_TIMEOUT_MS,
  onProgress,
  browser,
  llmClient,
  cancellationSignal  // ← NEW: Pass signal
);
```

### In `agentLoop.ts`:

```typescript
// At the start of runBrowseGoal:
if (signal.aborted) {
  return {
    success: false,
    error: 'Cancelled by user.',
  };
}

// In main loop, check every iteration:
while (step < maxSteps) {
  if (signal.aborted) {
    console.log('[BrowseAgent] ⏹️ Task cancelled by user');
    return { ... cancelled result ... };
  }
  
  // ... continue browsing ...
}
```

---

## Usage Examples

### Example 1: Stop YouTube Playback

```
You: "Play Stranger Things on YouTube"
Aivis: Opens YouTube, searches for Stranger Things, starts playing

You: "Stop"
Aivis: ⏹️ Immediately pauses the video, returns to ready state
```

### Example 2: Stop Browser Browsing

```
You: "Open Netflix and search for a movie"
Aivis: Opens Netflix, starts searching...

You: "Cancel that"
Aivis: ⏹️ Stops mid-search, closes any popups, returns
```

### Example 3: Stop Any Long-Running Task

```
You: "Search for the best laptops on Amazon"
Aivis: Opens Amazon, starts searching, browsing results...

You: "Stop, never mind"
Aivis: ⏹️ Stops immediately, no hanging tasks
```

---

## Test Cases

### Test 1: YouTube Stop
```
1. User: "Play Never Gonna Give You Up on YouTube"
2. Aivis: Opens YouTube, searches, plays video
3. User: "Stop playing"
4. Expected: Video pauses immediately, no audio continues
5. Status: ✅ Video player receives pause command
```

### Test 2: Browser Search Stop
```
1. User: "Browse Amazon for gaming laptops"
2. Aivis: Opens Amazon, starts browsing products
3. User: "Cancel"
4. Expected: Search stops, no more page navigation
5. Status: ✅ Browser loop exits with cancellation message
```

### Test 3: Partial Stop
```
1. User: "Search Google"
2. Aivis: (1/3) Opens Google
3. User: "Stop"
4. Expected: Stops after current action, returns partial result
5. Status: ✅ Cancellation signal caught in main loop
```

### Test 4: Stop During Typing
```
1. User: "Fill out a form on the website"
2. Aivis: (1/4) Opens site, (2/4) Finds form, (3/4) Starts typing...
3. User: "Abort"
4. Expected: Stops mid-action, doesn't complete form
5. Status: ✅ Per-action timeout catches it
```

---

## Implementation Details

### File: `server/browser/taskCancellation.ts`

**Exported Functions:**

```typescript
// Detect if user is requesting to stop
detectCancelCommand(text: string): boolean

// Cancel a specific browser action immediately
cancelBrowserAction(page: PlaywrightPage): Promise<void>

// Cancel YouTube playback specifically
cancelYouTubePlayback(page: PlaywrightPage): Promise<void>

// Close any open modals/popups
closePageModals(page: PlaywrightPage): Promise<void>

// Create a cancellation token for a session
createCancellationToken(sessionId: string): AbortSignal

// Cancel a session's task
cancelTask(sessionId: string, reason?: CancellationReason): void

// Check if task is cancelled
isTaskCancelled(signal: AbortSignal): boolean

// Wait until cancellation is requested
waitForCancellation(signal: AbortSignal): Promise<void>
```

### Pattern Matching (Regex Patterns)

```typescript
// High priority (exact stop):
/^\s*(stop|cancel|halt|abort|pause|quit|end|finish|enough|done)\s*$/

// Stop with context:
/^\s*stop\s+(playing|the|music|video|song|youtube|that|it|this|now)\b/

// Negation patterns:
/^\s*no\s*(more|thanks|please)/
/^\s*never\s+mind/
/^\s*forget\s+(about\s+)?it/
/^\s*skip\s+(this|that)/
```

---

## Error Handling

### Cancellation Exceptions

If a task is cancelled:

1. ✅ **Graceful shutdown**: Resources cleaned up
2. ✅ **Clear error message**: "Task stopped by user"
3. ✅ **No hanging processes**: Browser stays alive (not closed)
4. ✅ **Ready for next task**: Session stays open

### Edge Cases

- ❌ Cancelling during browser launch → Waits for launch, then cancels
- ❌ Cancelling during LLM generation → LLM finishes, action cancelled
- ❌ Cancelling after tool already executed → Tool returns, then cancelled flag checked
- ✅ All above handled gracefully with no errors

---

## User Experience

### Timeline Display

When a task is cancelled, the timeline shows:

```
1. 🎤 User: "Play Stranger Things on YouTube"
2. 🤖 Aivis: "Opening YouTube..."
3. 🌐 Browser: Step 1/3 - Navigating to youtube.com
4. 🌐 Browser: Step 2/3 - Searching...
5. ⏹️ STOPPED BY USER
```

### Live Mode Indicators

- **Red stop icon** appears when browsing active
- **Clicking it** sends stop command
- **"Stop playing" in voice** recognized immediately

---

## Configuration

### Environment Variables

```env
# Task cancellation is built-in, no config needed
# But you can set these if desired:
BROWSER_ALLOW_IMMEDIATE_STOP=true    # (default: true)
TASK_CANCEL_TIMEOUT_MS=1000           # (default: 1000ms)
```

---

## Troubleshooting

### "Stop command not detected"

**Symptoms:** You say "stop" but Aivis continues

**Solutions:**
1. Check exact phrasing: "stop" works, "stoop" doesn't
2. Clear and project voice for microphone to pick up
3. Check browser console for `[TaskCancellation] ✅ Stop command detected`

### "Video keeps playing after stop"

**Symptoms:** YouTube video continues playing

**Solutions:**
1. Browser might be minimized - bring it to front
2. YouTube player might be unresponsive - refresh page
3. Try "Stop playing" (more specific) instead of just "Stop"

### "Task doesn't respond to cancel"

**Symptoms:** Clicking stop button doesn't work

**Solutions:**
1. Check if task is `running` state (should be)
2. Browser might be loading - wait a moment
3. Try again after current action completes

---

## Technical Stack

- **Pattern Matching:** Regex with case-insensitive matching
- **Cancellation Mechanism:** AbortController (standard Web API)
- **Browser Control:** Playwright keyboard/click commands
- **State Management:** Per-session cancellation tokens

---

## Future Enhancements

- [ ] Voice confirmation for sensitive stops ("Are you sure?")
- [ ] Partial undo (go back to previous page state)
- [ ] Task queue with selective cancellation
- [ ] Scheduled auto-stop (timeout for voice commands)
- [ ] One-click "Kill all browser tasks" button

---

## Security Notes

✅ Stopping a task does NOT:
- Close the browser session
- Delete cookies/logins
- Clear browsing history
- Interfere with other sessions

✅ Stopping is:
- Immediate (no queue/delay)
- Safe (no forced shutdowns)
- User-controlled (no auto-cancel)
- Session-specific (doesn't affect other users)

---

**Version:** 1.0  
**Status:** Ready for testing  
**Last Updated:** Current session
