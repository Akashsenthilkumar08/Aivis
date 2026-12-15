# OpenRouter Free Models - Rate Limiting Quick Reference

## TL;DR

- **Per Minute**: 18 requests (default)
- **Per Day**: 45 requests (resets at UTC midnight)
- **Max Tokens**: 4000 per request
- **Shared**: Across all :free models (Nemotron, Gemma 4, Auto)
- **Counted**: Main requests + retries + fallbacks
- **Persistent**: Saved in `.openrouter-free-limits.json`
- **Configurable**: Via .env file

## Configuration (.env)

```env
OPENROUTER_FREE_RATE_LIMIT_PER_MINUTE=18
OPENROUTER_FREE_RATE_LIMIT_PER_DAY=45
OPENROUTER_FREE_MAX_TOKENS=4000
```

## Common Scenarios

### Scenario 1: Normal Request
```
Request → Check (5/18 min, 23/45 day) ✓ → API call → Success
```

### Scenario 2: Minute Limit Hit
```
Request → Check (18/18 min, 32/45 day) ✗ → Error "Try again in 45s"
```

### Scenario 3: Day Limit Hit
```
Request → Check (12/18 min, 45/45 day) ✗ → Error "Resets at 2024-12-26 00:00:00 UTC"
```

### Scenario 4: Retry
```
Request → Check ✓ (count 1)
→ API fails → Retry Check ✓ (count 2) → Retry succeeds
```

### Scenario 5: Fallback
```
Request (Nemotron) → Check ✓ (count 1)
→ Fails → Retry Check ✓ (count 2)
→ Fails → Fallback to Gemma Check ✓ (count 3)
→ Gemma succeeds
```

## Error Messages

### Per-Minute Exceeded
```
OpenRouter free models: per-minute limit reached (18/18). Try again in 45s.
```
**Action**: Wait ~1 minute, retry

### Per-Day Exceeded
```
OpenRouter free models: daily limit reached (45/45). Resets at Wed, 25 Dec 2024 00:00:00 GMT.
```
**Action**: Wait until UTC midnight, or use other providers

## Storage

**File**: `.openrouter-free-limits.json`

**Auto-Created**: After first request with :free model

**Format**:
```json
{
  "uid:user-123": {
    "usedThisMinute": 5,
    "minuteStart": 1703520000000,
    "usedToday": 23,
    "dayStart": 1703462400000
  }
}
```

**Persistence**: Automatically saved after each check

## Testing

```bash
# Verify implementation
node test-openrouter-free-limits.mjs

# Expected: ✓ All Implementation Checks Passed
```

## Implementation Points

✓ Per-minute window (60 sec rolling)  
✓ Per-day window (UTC midnight reset)  
✓ Shared across all :free models  
✓ Counts: main + retry + fallback  
✓ Max tokens capped at 4000  
✓ Persistent across restarts  
✓ UTC timezone globally consistent  
✓ Clear error messages with reset times  
✓ All configurable via .env  

## Troubleshooting

| Problem | Solution |
|---------|----------|
| "Limit exceeded" on first request | Check OPENROUTER_FREE_RATE_LIMIT_PER_MINUTE in .env |
| Store file not created | Make a request with :free model |
| Day doesn't reset at midnight | Server uses UTC internally (correct) |
| Limits seem wrong | Check .openrouter-free-limits.json and .env |

## Files Involved

| File | Purpose |
|------|---------|
| `server.ts` | Main implementation |
| `.env` | Configuration values |
| `.openrouter-free-limits.json` | Runtime counter storage |
| `test-openrouter-free-limits.mjs` | Verification script |
| `OPENROUTER_FREE_LIMITS.md` | Full documentation |

## Key Functions

| Function | Purpose |
|----------|---------|
| `getUTCDayStart()` | Calculate UTC midnight |
| `getOpenRouterFreeCounter()` | Get/create user counter |
| `checkAndConsumeOpenRouterFreeLimit()` | Check and count request |
| `saveOpenRouterFreeStore()` | Persist to file |

## Example: Override Limits

**For Testing** (3 per minute, 5 per day):
```env
OPENROUTER_FREE_RATE_LIMIT_PER_MINUTE=3
OPENROUTER_FREE_RATE_LIMIT_PER_DAY=5
```

**For Production** (keep defaults):
```env
OPENROUTER_FREE_RATE_LIMIT_PER_MINUTE=18
OPENROUTER_FREE_RATE_LIMIT_PER_DAY=45
```

**For High Volume** (increase if needed):
```env
OPENROUTER_FREE_RATE_LIMIT_PER_MINUTE=30
OPENROUTER_FREE_RATE_LIMIT_PER_DAY=100
```

---

**Default Limits**: 18/min, 45/day, 4000 tokens  
**Updated**: Now with configurable rate limiting  
**Status**: ✓ Production Ready
