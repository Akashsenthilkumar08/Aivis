# NVIDIA Nemotron 3 Ultra Integration

## Overview
This document describes the integration of NVIDIA Nemotron 3 Ultra model (via OpenRouter) into the Aivis chatbot.

## Implementation Summary

### 1. Model Registry (server.ts)
**Location**: Lines 240-253 (KNOWN_MODEL_LABELS)
- Added: `'nvidia/nemotron-3-ultra-550b-a55b:free'` with NVIDIA provider
- Description: "Advanced reasoning and long-context understanding via OpenRouter"

**Location**: Lines 495-523 (OpenRouter provider initialization)
- Conditional registration when `OPENROUTER_API_KEY` environment variable is set
- Three models available:
  - `nvidia/nemotron-3-ultra-550b-a55b:free` (Nemotron 3 Ultra) - with reasoning support
  - `google/gemma-4-31b:free` (Gemma 4 31B) - fallback option
  - `openrouter/auto` (OpenRouter Auto) - automatic model selection

### 2. Provider Support (server.ts & models.ts)
**Updated Types**:
- `ProviderName` type: Added "NVIDIA"
- `UsageTier` type: Added "openrouter"
- `ServerModelInfo.source`: Added "openrouter"
- `ModelInfo.source` (models.ts): Added "openrouter"

**Provider Color**: NVIDIA color is `#76b900` (green, matches NVIDIA branding)

**Provider Inference**: Updated `inferProviderFromModel()` and `mapPrefixToProvider()` to recognize NVIDIA models

### 3. Chat Handler (server.ts)
**Location**: Lines 2529-2683 (callOpenRouterChat function)

Features:
- **Streaming Support**: Full SSE streaming of responses
- **Reasoning Parameter**: Sends `reasoning: { effort: "high", type: "enabled" }` when effort level is "High"
- **Thinking Block Parsing**: Strips `<thinking>` tags from streamed output for clean UX
- **Retry Logic**: 
  - Retries once on 429 (rate limit), 5xx errors, or timeout
  - Fallback chain on second failure:
    1. `google/gemma-4-31b:free` (Gemma 4)
    2. `openrouter/auto` (OpenRouter Auto)
  - User is notified of fallback via `model_selected` event
- **Error Handling**: Maps OpenRouter errors to structured error responses

### 4. Usage Tier Configuration (server.ts)
**New Tier**: "openrouter"
- Label: "OpenRouter (Free)"
- 5-hour rolling limit: 30 requests
- Daily limit: 100 requests

### 5. API Integration (server.ts)
**Endpoint**: `POST /api/chat/completions` (via /api/chat/agent)

**Request Flow**:
1. User selects NVIDIA Nemotron model
2. Request routed to executeModelCall() with source="openrouter"
3. callOpenRouterChat() called
4. Sends request to `https://openrouter.ai/api/v1/chat/completions`

**Request Headers**:
```
Authorization: Bearer ${OPENROUTER_API_KEY}
Content-Type: application/json
HTTP-Referer: https://localhost:9000
X-Title: Aivis Chatbot
```

**Request Body**:
```json
{
  "model": "nvidia/nemotron-3-ultra-550b-a55b:free",
  "messages": [...],
  "max_tokens": 4096,
  "temperature": 0.7,
  "stream": true,
  "reasoning": {
    "effort": "high",
    "type": "enabled"
  }
}
```

### 6. Environment Configuration
**File**: `.env`

Add:
```
OPENROUTER_API_KEY=""  # Leave empty or set to your OpenRouter API key
```

Note: This variable is backend-only and never exposed to frontend. Already in .gitignore via `.env*` pattern.

## Usage

### Prerequisites
1. OpenRouter account: https://openrouter.ai
2. Set `OPENROUTER_API_KEY` in `.env`

### For Programming Questions
The chatbot automatically:
- Recognizes programming/code questions
- Uses appropriate model capabilities (reasoning for Nemotron)
- Avoids sending passwords/cookies/sensitive auth data to free models

### For General Questions with Reasoning
1. Select "Nemotron 3 Ultra (Free)" from model picker
2. Set effort level to "High"
3. Streamed response includes reasoning process
4. Thinking blocks shown in thinking panel

### Error Handling & Fallback
- If Nemotron fails (429/5xx/timeout):
  1. First retry: same model
  2. Second attempt: fallback to Gemma 4
  3. Third attempt: fallback to OpenRouter Auto
  4. UI notifies user of active model

## Testing

Run test scripts:
```bash
# Test model discovery
node test-openrouter-discovery.mjs

# Test full integration (requires real API key)
node test-openrouter.mjs
```

## Files Modified

### Backend
- `server.ts`: 
  - Model registry configuration
  - OpenRouter provider handler
  - Usage tier management
  - Routing logic

- `src/types/models.ts`:
  - Provider type definitions
  - Model source types
  - Usage tier definitions

### Configuration
- `.env`: Added OPENROUTER_API_KEY placeholder

## Deployment Notes

1. **API Key Management**: 
   - Store OPENROUTER_API_KEY in production environment secrets
   - Never commit to git (`.env*` is in .gitignore)
   - Backend-only, not exposed to frontend

2. **Rate Limiting**:
   - Per-user rate limits tracked in `.usage-store.json`
   - 5-hour rolling window + daily limits
   - Limits prevent abuse of free tier

3. **Fallback Chain**:
   - Automatic fallback ensures users don't get stuck
   - Falls back to alternative free models on provider failure
   - User is informed of model switch

## Performance Characteristics

**Nemotron 3 Ultra**:
- Context Length: 131,072 tokens
- Strong reasoning capability
- Suitable for complex analysis, code generation, research
- Latency: ~3-10 seconds depending on prompt length

**Gemma 4 (Fallback)**:
- Lightweight, fast alternative
- Good for simple questions and coding
- Latency: ~1-3 seconds

## Security

✓ API key stored backend-only  
✓ No sensitive data sent to free models  
✓ Per-user rate limiting  
✓ Error messages don't expose internal details  
✓ Fallback chain prevents service degradation  

## References

- OpenRouter API: https://openrouter.ai/docs
- NVIDIA Nemotron model: https://openrouter.ai/nvidia/nemotron-3-ultra-550b-a55b:free
- Gemma model: https://openrouter.ai/google/gemma-4-31b:free
