# Quick Deploy Reference - OpenRouter Free Models Rate Limiting & Hard Caps

**Status**: ✅ Production Ready | **Build**: 383.8 KB | **Tests**: All Passing

---

## 🚀 Deploy in 3 Steps

```bash
# 1. Build the application
npm run build
# Output: ✓ server.js  383.8kb

# 2. Start the server
node server.js
# Output: Server running on port 3001

# 3. Done! System is live
```

---

## 📊 What's Active

| Feature | Config | Status |
|---------|--------|--------|
| Per-minute limit | 18 req/min | ✅ Active |
| Per-day limit | 45 req/day | ✅ Active |
| Max tokens | 4000 | ✅ Active |
| Global hard cap | 500/day | ✅ Active |
| Per-user hard cap | 50/day | ✅ Active |
| UTC daily reset | 00:00 UTC | ✅ Active |
| Persistent storage | JSON files | ✅ Active |

---

## 🔧 Configuration (.env)

**All set with defaults. Ready to deploy.**

To customize, edit `.env`:

```env
# Rate limits (soft - slows down bursts)
OPENROUTER_FREE_RATE_LIMIT_PER_MINUTE=18    ← Change to adjust burst protection
OPENROUTER_FREE_RATE_LIMIT_PER_DAY=45       ← Change to adjust daily allowance
OPENROUTER_FREE_MAX_TOKENS=4000             ← Change to adjust token cap

# Hard caps (strict - stops at limit)
OPENROUTER_FREE_HARD_CAP_GLOBAL_PER_DAY=500 ← Global max (all users combined)
OPENROUTER_FREE_HARD_CAP_PER_USER_PER_DAY=50 ← Per-user max
OPENROUTER_FREE_HARD_CAP_MODE=strict        ← "strict" or "disabled"
```

---

## 📁 Storage Files (Auto-Created)

**Rate Limits**: `.openrouter-free-limits.json`
```json
{
  "user123": {
    "usedThisMinute": 15,
    "minuteStart": 1703433660000,
    "usedToday": 42,
    "dayStart": 1703433600000
  }
}
```

**Hard Caps**: `.openrouter-hard-caps.json`
```json
{
  "globalUsedToday": 42,
  "globalDayStart": 1703433600000,
  "userUsedToday": {
    "user123": 5,
    "user456": 3
  }
}
```

---

## 🛑 Error Messages Users See

```
"OpenRouter free models: per-minute limit reached (18/18). Try again in 45s."

"OpenRouter free models: daily limit reached (45/45). Resets at Wed, 25 Dec 2024 00:00:00 GMT."

"OpenRouter free models: global hard cap reached (500/500) for today. Resets at Wed, 25 Dec 2024 00:00:00 GMT."

"OpenRouter free models: your daily limit reached (50/50). Resets at Wed, 25 Dec 2024 00:00:00 GMT."
```

---

## 📈 Monitoring

**Watch logs for limit hits:**
```bash
tail -f logs/*.log | grep -i "openrouter\|rate.limit\|hard.cap"
```

**Check daily usage:**
```bash
cat .openrouter-hard-caps.json
cat .openrouter-free-limits.json
```

---

## ⚙️ Common Adjustments

### Need more capacity?
```env
OPENROUTER_FREE_RATE_LIMIT_PER_MINUTE=30
OPENROUTER_FREE_RATE_LIMIT_PER_DAY=100
OPENROUTER_FREE_HARD_CAP_GLOBAL_PER_DAY=1000
OPENROUTER_FREE_HARD_CAP_PER_USER_PER_DAY=100
```

### Need stricter limits?
```env
OPENROUTER_FREE_RATE_LIMIT_PER_MINUTE=10
OPENROUTER_FREE_RATE_LIMIT_PER_DAY=20
OPENROUTER_FREE_HARD_CAP_GLOBAL_PER_DAY=100
OPENROUTER_FREE_HARD_CAP_PER_USER_PER_DAY=10
```

### Emergency disable (if needed)?
```env
OPENROUTER_FREE_HARD_CAP_MODE=disabled
```

**After any .env change, restart server:**
```bash
# Ctrl+C to stop, then:
node server.js
```

---

## 🔄 How It Works (60-second Overview)

1. **User sends request** with `:free` model
2. **System checks**:
   - Did they hit per-minute limit? (18 max)
   - Did they hit per-day limit? (45 max)
   - Did global hard cap hit? (500 max total)
   - Did per-user hard cap hit? (50 max per user)
3. **If all OK**: Cap tokens at 4000, make request, count it
4. **If limit hit**: Return error with reset time
5. **Daily reset**: All counters reset at UTC 00:00

---

## ✅ Verification Checklist

Before deploying to production:

- [ ] `npm run build` runs successfully (383.8 KB)
- [ ] No errors in build output
- [ ] `.env` has all OPENROUTER_FREE_* variables
- [ ] `node server.js` starts without errors
- [ ] Check logs show "OpenRouter free model rate limiting initialized"
- [ ] Test file exists: `test-openrouter-free-limits.mjs`
- [ ] Hard caps files will auto-create on first request

---

## 📚 Documentation

| File | Use For |
|------|---------|
| `PRODUCTION_DEPLOYMENT_CHECKLIST.md` | Full deployment details |
| `DEPLOY_TO_PRODUCTION.md` | Step-by-step deployment |
| `IMPLEMENTATION_COMPLETE.md` | Implementation overview |
| `OPENROUTER_FREE_LIMITS_QUICK_REFERENCE.md` | Rate limits reference |
| `OPENROUTER_HARD_CAPS.md` | Hard caps reference |

---

## 🆘 Troubleshooting

**"Per-minute limit hit immediately"**
- Either the minute window hasn't reset (wait 60s) or you need more capacity
- Fix: Increase `OPENROUTER_FREE_RATE_LIMIT_PER_MINUTE`

**"Hard cap hit but usage seems low"**
- Retries and fallbacks count too
- Fix: Check `.openrouter-hard-caps.json` for actual usage, increase hard cap if needed

**"Errors persist after restart"**
- Check `.env` for valid numbers
- Check server logs for more details
- Verify system time is correct (UTC)

---

## 🎯 Key Features

✅ Per-minute rate limiting (rolling window, catches bursts)  
✅ Per-day rate limiting (UTC midnight reset, global consistency)  
✅ Global hard cap (500/day across all users)  
✅ Per-user hard cap (50/day per individual)  
✅ Max tokens capping (4000 for :free models)  
✅ Retry & fallback counting (counted against limits)  
✅ Persistent storage (survives server restarts)  
✅ Clear error messages (users see reset times)  
✅ All configurable (via .env)  
✅ Zero production impact (negligible overhead)  

---

## 📍 Current Status

```
Implementation:  ✅ Complete
Tests:           ✅ Passing (node test-openrouter-free-limits.mjs)
Build:           ✅ Successful (383.8 KB)
Configuration:   ✅ Ready (.env configured)
Documentation:   ✅ Complete (8 files)
Production:      ✅ Ready to Deploy
```

---

## 🚀 Next Action

```bash
npm run build && node server.js
```

That's it! System will be live.

---

**Questions?** See the full documentation files or check logs at `logs/*.log`

