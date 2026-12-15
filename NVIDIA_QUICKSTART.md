# NVIDIA Nemotron 3 Ultra - Quick Start Guide

## 🚀 Get Started in 2 Minutes

### Step 1: Get API Key
1. Visit https://openrouter.ai
2. Sign up / Log in
3. Copy your API key (looks like: `sk-or-v1-...`)

### Step 2: Configure
1. Open `.env` file
2. Find: `OPENROUTER_API_KEY=""`
3. Set: `OPENROUTER_API_KEY="sk-or-v1-YOUR-KEY-HERE"`
4. Save file

### Step 3: Run
```bash
npm run build
node server.js
```

### Step 4: Use
1. Open http://localhost:9000
2. Click "More models" in the model selector
3. Select "Nemotron 3 Ultra (Free)"
4. Type a question and press Enter
5. Watch the response stream in real-time

## ✨ Key Features

### Streaming
Real-time response as the model generates text.

### Reasoning
For complex questions:
1. Set "Effort" to "High"
2. The model's thinking process appears in the thinking panel
3. Final answer shown in the main chat

### Smart Fallback
If Nemotron is busy or down:
- Automatically retries
- Falls back to Gemma 4 31B
- Falls back to OpenRouter Auto
- You're notified which model answered

## 📊 Limits

**Per User, Per 5 Hours**: 30 requests  
**Per User, Per Day**: 100 requests  

After limit: Wait for reset or use other models (Claude, Groq, etc.)

## 🔒 Security

✓ API key stored backend-only  
✓ Never exposed to browser  
✓ Already in .gitignore  
✓ Safe to commit code (not .env)

## ❓ Common Questions

### Q: Where does the API key go?
**A**: `.env` file, backend-only. Never visible to the browser.

### Q: What if I don't have an API key?
**A**: Models won't appear. Without key, use other providers (Claude, Groq, etc.)

### Q: Is it free?
**A**: Yes! OpenRouter offers free tier with Nemotron.

### Q: How do I know which model answered?
**A**: UI shows "Nemotron 3 Ultra" or "(via fallback)" if it switched.

### Q: What if it's slow?
**A**: 
- First time load: 3-10 seconds (normal)
- Subsequent: Usually faster
- If very slow: Check internet, OpenRouter status

### Q: Can I use other OpenRouter models?
**A**: Yes! Code already supports Gemma 4, Auto, and can be extended to others.

## 🧪 Testing

Verify everything works:

```bash
# Check model discovery
node test-openrouter-discovery.mjs

# Check usage tier configuration
node test-usage-tier.mjs

# Full integration test (requires API key)
node test-openrouter.mjs
```

## 📚 More Info

- **Full Docs**: NVIDIA_NEMOTRON_INTEGRATION.md
- **Implementation**: NVIDIA_IMPLEMENTATION_CHECKLIST.md
- **Summary**: NVIDIA_INTEGRATION_SUMMARY.md

## ⚡ Examples

### Simple Question
```
You: What is photosynthesis?
Nemotron: [streams real-time response]
```

### Code Question
```
You: Write a function to sort an array
Nemotron: Provides streaming code response
```

### Reasoning Question (High Effort)
```
You: Solve this puzzle: If A=1, B=2, C=3... what is Z?
Thinking: [shows reasoning process]
Answer: Z = 26
```

## 🚨 Troubleshooting

### Models don't appear
✓ Check OPENROUTER_API_KEY is set in .env
✓ Rebuild: `npm run build`
✓ Restart server: `node server.js`

### "Authentication error"
✓ Verify API key is correct
✓ Check key hasn't expired
✓ Visit https://openrouter.ai to confirm key works

### "Rate limit exceeded"
✓ Wait 5 hours or until daily reset
✓ Use other models in the meantime
✓ Check usage at http://localhost:9000/api/usage

### "Service temporarily unavailable"
✓ OpenRouter might be down (rare)
✓ Check status: https://openrouter.ai/status
✓ Fallback models should still work

### Slow responses
✓ OpenRouter queue might be full (normal during peak)
✓ Try again in a few seconds
✓ Fallback to Gemma 4 for faster response

## 📞 Support

Having issues? Check in this order:
1. OpenRouter status: https://openrouter.ai/status
2. API key valid: https://openrouter.ai/settings/keys
3. Browser console for errors (F12)
4. Server logs for details

---

**You're all set! Start chatting with NVIDIA Nemotron. 🎉**
