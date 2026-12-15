# OpenRouter Free Model Hard Caps

## Overview

Hard caps are **absolute maximum limits** that cannot be exceeded for OpenRouter free models. Unlike soft rate limits that reset periodically, hard caps enforce strict quotas.

**Features**:
- **Global Hard Cap**: Maximum total requests from all users per day
- **Per-User Hard Cap**: Maximum requests per individual user per day
- **Strict Enforcement**: Rejects requests when cap is hit
- **UTC Daily Reset**: Resets at 00:00 UTC (midnight UTC)
- **Configurable**: All values in .env
- **Persistent Storage**: Tracks across server restarts

---

## Configuration

### Environment Variables

```env
# Global hard cap: max total requests all users combined per day
OPENROUTER_FREE_HARD_CAP_GLOBAL_PER_DAY=500

# Per-user hard cap: max requests per individual user per day
OPENROUTER_FREE_HARD_CAP_PER_USER_PER_DAY=50

# Enforcement mode: "strict" (reject) or "queue" (future)
OPENROUTER_FREE_HARD_CAP_MODE=strict
```

### Default Values

| Variable | Default | Description |
|----------|---------|-------------|
| GLOBAL_PER_DAY | 500 | Max requests from all users combined per day |
| PER_USER_PER_DAY | 50 | Max requests per individual user per day |
| MODE | strict | How to handle when cap is hit |

---

## How It Works

### Request Flow

```
User Request for :free model
    ↓
Check Rate Limits (per-minute/day)
    ↓
Check Hard Caps (global + per-user)
    ├─ Global: < 500 for day ✓
    ├─ Per-user: < 50 for day ✓
    └─ Count this request
        ↓
    Make API Request
        ↓
    Success → Return response
```

### Hard Cap Windows

#### Global Hard Cap
- **Scope**: All users combined
- **Duration**: UTC midnight to UTC midnight (24 hours)
- **Purpose**: Prevent server overload
- **Example**: If 500/day, all users together can make max 500 requests

#### Per-User Hard Cap
- **Scope**: Individual user (by ID or IP)
- **Duration**: UTC midnight to UTC midnight (24 hours)
- **Purpose**: Fair usage, prevent one user consuming all quota
- **Example**: If 50/day per user, each user can make max 50 requests

### Reset Timing

- **Reset Time**: 00:00:00 UTC (midnight UTC)
- **Consistency**: Same reset time globally
- **Automatic**: No manual intervention needed
- **Persistence**: Resets persist across server restarts

---

## Error Messages

### Global Hard Cap Exceeded

```
OpenRouter free models: global hard cap reached (500/500) for today. Resets at Wed, 25 Dec 2024 00:00:00 GMT.
HTTP Status: 429
```

**Meaning**: All users combined have used up the daily quota.

### Per-User Hard Cap Exceeded

```
OpenRouter free models: your daily limit reached (50/50). Resets at Wed, 25 Dec 2024 00:00:00 GMT.
HTTP Status: 429
```

**Meaning**: You (as a user) have used up your daily quota.

---

## Storage

### Store File
- **Path**: `.openrouter-hard-caps.json` (project root)
- **Format**: JSON
- **Size**: ~1 KB for 100 active users
- **Updated**: After each request
- **Loaded**: On server startup

### Structure
```json
{
  "globalUsedToday": 125,
  "globalDayStart": 1703462400000,
  "userUsedToday": {
    "uid:user-123": 15,
    "uid:user-456": 8,
    "ip:192.168.1.1": 5
  }
}
```

---

## Configuration Examples

### Development (Low Caps)
```env
OPENROUTER_FREE_HARD_CAP_GLOBAL_PER_DAY=50
OPENROUTER_FREE_HARD_CAP_PER_USER_PER_DAY=5
OPENROUTER_FREE_HARD_CAP_MODE=strict
```

### Production (Recommended)
```env
OPENROUTER_FREE_HARD_CAP_GLOBAL_PER_DAY=500
OPENROUTER_FREE_HARD_CAP_PER_USER_PER_DAY=50
OPENROUTER_FREE_HARD_CAP_MODE=strict
```

### High Volume
```env
OPENROUTER_FREE_HARD_CAP_GLOBAL_PER_DAY=1000
OPENROUTER_FREE_HARD_CAP_PER_USER_PER_DAY=100
OPENROUTER_FREE_HARD_CAP_MODE=strict
```

---

## Rate Limits vs Hard Caps

### Rate Limits (Soft)
- **Granularity**: Per-minute and per-day
- **Rolling**: Windows roll forward automatically
- **Purpose**: Prevent bursts, fair per-user distribution
- **Reset**: Auto-resets every minute/day
- **Response**: 429 error with retry hint

### Hard Caps (Hard)
- **Granularity**: Daily only
- **Fixed**: UTC midnight to midnight
- **Purpose**: Prevent daily quota abuse
- **Reset**: Only at UTC midnight
- **Response**: 429 error with reset time

### Combined Example

User with limits:
- Rate limit: 18/min, 45/day
- Hard cap: 50/day global (all users), 50/day per user

Scenario:
```
Day 1, 00:00: User makes 45 requests ✓
Day 1, 10:00: User tries request 46 → Hard cap allows (45/50) ✓
Day 1, 10:30: User tries request 51 → Hard cap blocks (50/50) ✗
Day 1, 23:59: User waits 1 minute for UTC midnight ⏳
Day 2, 00:00: Counter resets, user can make 50 more ✓
```

---

## Monitoring

### Check Current Usage

**Store File**:
```bash
cat .openrouter-hard-caps.json | jq .
```

**Output**:
```json
{
  "globalUsedToday": 234,
  "globalDayStart": 1703462400000,
  "userUsedToday": {
    "uid:user-123": 15,
    "ip:192.168.1.1": 8
  }
}
```

### Interpret Results

```
Global: 234/500 (47% of capacity)
User 123: 15/50 (30% of capacity)
IP user: 8/50 (16% of capacity)
```

---

## Troubleshooting

### "Global hard cap reached" on most requests

**Cause**: Global cap set too low for server load
**Solution**: Increase `OPENROUTER_FREE_HARD_CAP_GLOBAL_PER_DAY` in .env

### "Your daily limit reached" on first request

**Cause**: Per-user cap set too low or previous counter not reset
**Solution**: 
1. Check `.openrouter-hard-caps.json`
2. Verify UTC day start is correct
3. Increase `OPENROUTER_FREE_HARD_CAP_PER_USER_PER_DAY`

### Cap not resetting at midnight

**Cause**: Server timezone issue or daylight saving time
**Solution**: Server uses UTC internally (correct), check `.openrouter-hard-caps.json` for `globalDayStart`

### Store file keeps growing

**Cause**: Many users accumulating in `userUsedToday`
**Solution**: Daily auto-cleanup when new day starts (users removed from dict)

---

## Implementation Details

### Core Functions

**checkAndConsumeOpenRouterHardCaps(userKey)**
- Checks both global and per-user caps
- Resets if new UTC day detected
- Increments counters if allowed
- Saves to persistent store
- Returns detailed status

**saveOpenRouterHardCapStore()**
- Writes counter to `.openrouter-hard-caps.json`
- Called after each check
- Automatic backup on disk

### Key Logic

1. **Day Detection**: Compare `globalDayStart` with current UTC day start
2. **Reset**: If different day, clear all counters
3. **Global Check**: Is `globalUsedToday < GLOBAL_CAP`?
4. **User Check**: Is `userUsedToday[key] < USER_CAP`?
5. **Consume**: Increment both counters
6. **Persist**: Save to file

---

## Security & Fairness

✅ **Fair Distribution**
- Per-user caps prevent one user consuming all quota
- Global cap prevents server overload

✅ **No Workarounds**
- Caps checked at API layer
- Can't bypass with different model
- Can't bypass with retries/fallbacks

✅ **Data Privacy**
- Only user key stored (ID or IP)
- No personal information
- No tracking beyond quotas

---

## Limitations & Future Work

### Current Limitations
- Daily-only reset (no hourly/weekly options yet)
- Strict mode only (queue mode not implemented)
- No gradual backoff
- No request prioritization

### Future Enhancements
- [ ] Hourly/weekly/monthly caps
- [ ] Queue mode (queue requests when near cap)
- [ ] Gradual backoff (slower responses when near limit)
- [ ] Tiered caps (different limits for different user types)
- [ ] Cap usage dashboard
- [ ] Email notifications when near limit

---

## Examples

### Scenario 1: Normal Usage
```
Global cap: 500/day
Per-user cap: 50/day

User A: Makes 25 requests ✓ (25/50)
User B: Makes 10 requests ✓ (10/50)
Global: 35/500 ✓

Result: Both succeed
```

### Scenario 2: User Exceeds Personal Cap
```
User A: Already used 50/50 (at limit)
User A: Tries to make another request

Error: "your daily limit reached (50/50). Resets at 2024-12-26 00:00:00 GMT."
HTTP 429
Result: Request rejected
```

### Scenario 3: Global Cap Hit
```
All users combined: 500/500 (at limit)
User C: Tries to make request

Error: "global hard cap reached (500/500) for today. Resets at 2024-12-26 00:00:00 GMT."
HTTP 429
Result: Request rejected (even if User C has remaining personal quota)
```

### Scenario 4: Day Resets
```
Day 1, 23:59: Global 495/500, User A 48/50
Day 2, 00:00: UTC midnight - counters reset
Day 2, 00:01: Global 1/500, User A 1/50 ✓

Result: New day, fresh quota for everyone
```

---

## References

- UTC Timezone: https://en.wikipedia.org/wiki/UTC
- Rate Limiting: https://en.wikipedia.org/wiki/Rate_limiting
- Hard Caps Pattern: Common in SaaS/cloud services

---

## Summary

Hard caps provide strict, enforceable limits on OpenRouter free model usage:
- **Global**: All users combined can't exceed daily total
- **Per-User**: Individual users can't exceed daily quota
- **Reset**: Automatic at UTC midnight
- **Persistent**: Survives server restarts
- **Configurable**: All values in .env
- **Fair**: Prevents abuse while maintaining service availability

---

**Version**: 1.0  
**Status**: ✅ Production Ready  
**Last Updated**: December 2024
