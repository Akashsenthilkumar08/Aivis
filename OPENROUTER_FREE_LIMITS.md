# OpenRouter Free Model Rate Limiting

## Overview

OpenRouter free models (`:free`) now have robust rate limiting to prevent abuse and manage server load. The limits are:
- **Per-Minute**: 18 requests (default, configurable)
- **Per-Day**: 45 requests (default, configurable, UTC midnight reset)
- **Max Tokens**: 4000 per request (default, configurable)

**Shared Across**: All free models (Nemotron, Gemma 4, OpenRouter Auto, etc.)
**Counted Against**: Main requests, retries, and fallback attempts
**Persists Across**: Server restarts
**Global**: UTC day calculation ensures consistency across timezones

## Configuration

All limits are configurable via `.env` file:

```env
# Per-minute limit for all :free models combined
OPENROUTER_FREE_RATE_LIMIT_PER_MINUTE=18

# Per-day limit (resets at 00:00 UTC)
OPENROUTER_FREE_RATE_LIMIT_PER_DAY=45

# Maximum tokens per request for :free models
OPENROUTER_FREE_MAX_TOKENS=4000
```

**Default Values**:
- `OPENROUTER_FREE_RATE_LIMIT_PER_MINUTE`: 18
- `OPENROUTER_FREE_RATE_LIMIT_PER_DAY`: 45
- `OPENROUTER_FREE_MAX_TOKENS`: 4000

## How It Works

### Request Flow

```
User Request
    ↓
Check OpenRouter Free Rate Limit?
    ├─ Per-minute: < 18 ✓
    ├─ Per-day: < 45 ✓
    └─ Count this attempt
        ↓
    Make API Request
        ↓
    Success → Return response
    OR
    Failure (429/5xx) → Retry
        ↓
        Check Rate Limit? (again)
        ↓
        Retry attempt → Count this too
        ↓
        Success → Return response
    OR
    Failure again → Fallback
        ↓
        Check Rate Limit? (again)
        ↓
        Fallback attempt → Count this too
        ↓
        Return fallback response or error
```

### What Gets Counted

Each of the following counts as 1 request against limits:

1. **Initial Request**: User sends a question using :free model
2. **Retry Attempts**: If initial request fails (429, 5xx, timeout), one automatic retry counts
3. **Fallback Attempts**: If retry fails, fallback to Gemma 4 or OpenRouter Auto counts

**Example**:
- User requests → 1 count (initial)
- Server retries → 1 count (retry)
- Server fallback → 1 count (fallback)
- **Total**: 3 counts against limit

### Rate Limit Windows

#### Per-Minute Window
- **Duration**: 60 seconds
- **Rolls Forward**: Automatically resets every minute
- **Purpose**: Prevent burst abuse
- **Example**: If limit is 18, can make max 18 requests in any 60-second window

#### Per-Day Window
- **Duration**: 24 hours UTC
- **Reset**: At 00:00:00 UTC (midnight UTC)
- **Purpose**: Prevent daily quota abuse
- **Example**: If limit is 45, can make max 45 requests per day

## Error Messages

### Per-Minute Limit Reached

```
OpenRouter free models: per-minute limit reached (18/18). Try again in 45s.
```

User should wait until the per-minute window expires before retrying.

### Per-Day Limit Reached

```
OpenRouter free models: daily limit reached (45/45). Resets at Wed, 25 Dec 2024 00:00:00 GMT.
```

User should wait until the next UTC day to use :free models again.

## Storage & Persistence

### Store File
- **Location**: `.openrouter-free-limits.json` (in project root)
- **Format**: JSON with per-user counters
- **Persistence**: Automatically saved after each request
- **Loading**: Loaded on server startup

### Structure
```json
{
  "uid:user-123": {
    "usedThisMinute": 5,
    "minuteStart": 1703520000000,
    "usedToday": 23,
    "dayStart": 1703462400000
  },
  "ip:192.168.1.1": {
    "usedThisMinute": 2,
    "minuteStart": 1703520000000,
    "usedToday": 12,
    "dayStart": 1703462400000
  }
}
```

## Implementation Details

### Key Functions

#### `getUTCDayStart(now: number): number`
- Calculates UTC midnight for any timestamp
- Ensures consistent day boundaries globally
- Returns milliseconds since epoch

**Example**:
```
Input:  1703520000000 (2024-12-25 12:00 UTC)
Output: 1703462400000 (2024-12-25 00:00 UTC)
```

#### `getOpenRouterFreeCounter(userKey: string, now: Date.now()): OpenRouterFreeCounter`
- Retrieves or creates counter for user
- Resets per-minute window if 60 seconds elapsed
- Resets per-day window if new UTC day detected
- Returns current counter state

#### `checkAndConsumeOpenRouterFreeLimit(userKey: string): OpenRouterFreeRateLimitStatus`
- Checks if request is allowed
- Consumes 1 count if allowed
- Returns detailed status object with reset times
- Persists updated counter to store

**Return Status**:
```typescript
{
  allowed: boolean;
  usedThisMinute: number;
  limitPerMinute: number;
  usedToday: number;
  limitPerDay: number;
  minuteResetAt: number;      // Unix timestamp
  dailyResetAt: number;        // Unix timestamp
  message?: string;             // Error message if !allowed
}
```

### Max Tokens Capping

For :free models, `max_tokens` is capped at the configured limit:

```typescript
let effectiveMaxTokens = getEffectiveMaxTokens();
if (resolvedModelId.includes(':free')) {
  effectiveMaxTokens = Math.min(effectiveMaxTokens, OPENROUTER_FREE_MAX_TOKENS);
}
```

This prevents runaway token consumption on free tier.

## User Experience

### Normal Request
```
User: "Tell me about Python"
Server: ✓ Request allowed (5/18 this minute, 23/45 today)
Result: Response streamed back
```

### Hit Per-Minute Limit
```
User: "Another question"
Server: ✗ Per-minute limit reached (18/18)
Message: "Try again in 45s"
Result: Request rejected with 429 status
```

### Hit Per-Day Limit
```
User: "One more question"
Server: ✗ Per-day limit reached (45/45)
Message: "Resets at 2024-12-26 00:00:00 GMT"
Result: Request rejected with 429 status
```

### Automatic Retry with Counting
```
User: "Tell me about Python"
Server: ✓ Request allowed (1/18)
        → API fails (429)
        → Retry attempt (2/18)
        → API succeeds
Result: Response returned
```

## Testing

### Test Script
Run the verification script:
```bash
node test-openrouter-free-limits.mjs
```

Output shows:
- Configuration loading
- Code implementation checks
- Storage persistence setup
- All 10 implementation checks

### Manual Testing

1. **Set Low Limits** (for testing):
   ```env
   OPENROUTER_FREE_RATE_LIMIT_PER_MINUTE=3
   OPENROUTER_FREE_RATE_LIMIT_PER_DAY=5
   ```

2. **Watch Store File**:
   ```bash
   cat .openrouter-free-limits.json | jq .
   ```

3. **Make Requests**:
   ```bash
   curl -X POST http://localhost:9000/api/chat/agent \
     -H "Content-Type: application/json" \
     -d '{
       "model": "nvidia/nemotron-3-ultra-550b-a55b:free",
       "prompt": "Hello"
     }'
   ```

4. **Verify Counting**:
   - Each request increments counter
   - Store file updates
   - After N requests, get 429 error
   - Error shows remaining time

## Migration & Updates

### From Previous Version

If you're upgrading from an earlier version without free limits:

1. Existing `.openrouter-free-limits.json` will be ignored (new format)
2. All users start with 0/18 per minute, 0/45 per day
3. Limits are enforced immediately after update

### Configuration Defaults

If `.env` values are missing:
- Per-minute: 18 (default)
- Per-day: 45 (default)
- Max tokens: 4000 (default)

Override by setting values in `.env`.

## Monitoring & Troubleshooting

### Check Current Usage
```bash
# Server logs will show rate limit checks
grep "openrouter.*limit" server.log

# Or check the store file
cat .openrouter-free-limits.json | jq '.["ip:192.168.1.1"]'
```

### Common Issues

**Problem**: "Rate limit exceeded" error on first request
- **Cause**: Per-minute limit misconfigured
- **Solution**: Check `OPENROUTER_FREE_RATE_LIMIT_PER_MINUTE` in .env
- **Default**: Should be 18, not 0

**Problem**: Store file never created
- **Cause**: No requests made yet, or store saving disabled
- **Solution**: Make a request with :free model
- **Verification**: Check `.openrouter-free-limits.json`

**Problem**: Day doesn't reset at midnight
- **Cause**: Using local time instead of UTC
- **Solution**: Check server timezone (uses UTC internally)
- **Verification**: Store file shows `dayStart` as UTC midnight

## Security & Limitations

### Shared Limits
- All :free models share the same limits
- Prevents switching between models to bypass limits
- Fair for all users

### Per-User Tracking
- Limits tracked per user (by ID header) or per IP
- Prevents single user from consuming all quota
- Respects privacy (no personal data stored)

### No Hardcoded Workarounds
- API key validation required
- No bypass mechanisms
- Limits enforced at every level (request, retry, fallback)

## Future Enhancements

Possible improvements:
- [ ] Per-model limits (Nemotron higher than Gemma)
- [ ] Tiered pricing (free, paid)
- [ ] Rate limit dashboard
- [ ] Gradual backoff (slower responses when near limit)
- [ ] User request queuing

## References

- OpenRouter API: https://openrouter.ai/docs
- Rate Limiting Best Practices: https://en.wikipedia.org/wiki/Rate_limiting
- UTC Day Calculation: https://en.wikipedia.org/wiki/UTC
