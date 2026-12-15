/**
 * Security Redactor - Redacts sensitive data from logs and responses
 * Prevents passwords, tokens, cookies, and card numbers from appearing in:
 * - Tool results
 * - Timeline events
 * - Log files
 * - LLM context
 */

export interface RedactionResult {
  redacted: string;
  hadSensitiveData: boolean;
  redactedCount: number;
}

/**
 * Redact sensitive data from text
 */
export function redactSensitiveData(text: string): RedactionResult {
  if (!text || typeof text !== 'string') {
    return {
      redacted: text,
      hadSensitiveData: false,
      redactedCount: 0,
    };
  }

  let redacted = text;
  let count = 0;

  // 1. Credit card numbers (various formats)
  const cardPatterns = [
    /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g,
    /\b\d{4}[\s-]?\d{6}[\s-]?\d{5}\b/g, // Amex
  ];

  for (const pattern of cardPatterns) {
    const matches = redacted.match(pattern);
    if (matches) {
      count += matches.length;
      redacted = redacted.replace(pattern, '[REDACTED_CARD]');
    }
  }

  // 2. Email addresses (potential usernames)
  const emailPattern = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g;
  const emailMatches = redacted.match(emailPattern);
  if (emailMatches && emailMatches.length > 2) {
    // Only redact if many emails (avoid redacting legitimate content)
    count += emailMatches.length;
    redacted = redacted.replace(emailPattern, '[REDACTED_EMAIL]');
  }

  // 3. JWT tokens
  const jwtPattern = /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g;
  const jwtMatches = redacted.match(jwtPattern);
  if (jwtMatches) {
    count += jwtMatches.length;
    redacted = redacted.replace(jwtPattern, '[REDACTED_TOKEN]');
  }

  // 4. API keys (various patterns)
  const apiKeyPatterns = [
    /\b[A-Za-z0-9]{32,64}\b/g, // Generic long alphanumeric
    /sk-[A-Za-z0-9]{32,}/g, // OpenAI style
    /gsk_[A-Za-z0-9]{32,}/g, // Groq style
    /pk_[A-Za-z0-9]{32,}/g, // Public keys
    /api[_-]key[=:]\s*[A-Za-z0-9]{16,}/gi,
    /token[=:]\s*[A-Za-z0-9]{16,}/gi,
  ];

  for (const pattern of apiKeyPatterns) {
    const matches = redacted.match(pattern);
    if (matches) {
      count += matches.length;
      redacted = redacted.replace(pattern, '[REDACTED_KEY]');
    }
  }

  // 5. Passwords in forms/JSON
  const passwordPatterns = [
    /"password"\s*:\s*"[^"]+"/gi,
    /'password'\s*:\s*'[^']+'/gi,
    /password[=:]\s*[^\s&]+/gi,
    /"pwd"\s*:\s*"[^"]+"/gi,
    /"pass"\s*:\s*"[^"]+"/gi,
  ];

  for (const pattern of passwordPatterns) {
    if (pattern.test(redacted)) {
      count++;
      redacted = redacted.replace(pattern, '"password":"[REDACTED]"');
    }
  }

  // 6. Session cookies (common names)
  const cookiePatterns = [
    /session[_-]?id[=:][A-Za-z0-9]+/gi,
    /auth[_-]?token[=:][A-Za-z0-9]+/gi,
    /csrf[_-]?token[=:][A-Za-z0-9]+/gi,
    /access[_-]?token[=:][A-Za-z0-9]+/gi,
  ];

  for (const pattern of cookiePatterns) {
    if (pattern.test(redacted)) {
      count++;
      redacted = redacted.replace(pattern, 'session_id=[REDACTED]');
    }
  }

  // 7. Phone numbers
  const phonePattern = /\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/g;
  const phoneMatches = redacted.match(phonePattern);
  if (phoneMatches && phoneMatches.length > 1) {
    // Only redact if multiple (avoid false positives)
    count += phoneMatches.length;
    redacted = redacted.replace(phonePattern, '[REDACTED_PHONE]');
  }

  // 8. Social Security Numbers
  const ssnPattern = /\b\d{3}-\d{2}-\d{4}\b/g;
  if (ssnPattern.test(redacted)) {
    count++;
    redacted = redacted.replace(ssnPattern, '[REDACTED_SSN]');
  }

  // 9. Bearer tokens
  const bearerPattern = /Bearer\s+[A-Za-z0-9._-]{20,}/gi;
  if (bearerPattern.test(redacted)) {
    count++;
    redacted = redacted.replace(bearerPattern, 'Bearer [REDACTED]');
  }

  // 10. Private keys (PEM format)
  const pemPattern = /-----BEGIN\s+(?:RSA\s+)?PRIVATE\s+KEY-----[\s\S]+?-----END\s+(?:RSA\s+)?PRIVATE\s+KEY-----/gi;
  if (pemPattern.test(redacted)) {
    count++;
    redacted = redacted.replace(pemPattern, '[REDACTED_PRIVATE_KEY]');
  }

  return {
    redacted,
    hadSensitiveData: count > 0,
    redactedCount: count,
  };
}

/**
 * Redact sensitive data from an object (recursive)
 */
export function redactObject<T>(obj: T): T {
  if (!obj || typeof obj !== 'object') {
    return obj;
  }

  if (typeof obj === 'string') {
    return redactSensitiveData(obj).redacted as T;
  }

  if (Array.isArray(obj)) {
    return obj.map(item => redactObject(item)) as T;
  }

  const redacted: any = {};
  for (const [key, value] of Object.entries(obj)) {
    // Redact known sensitive keys entirely
    const keyLower = key.toLowerCase();
    if (
      keyLower.includes('password') ||
      keyLower.includes('token') ||
      keyLower.includes('secret') ||
      keyLower.includes('key') ||
      keyLower.includes('auth') ||
      keyLower.includes('cookie') ||
      keyLower.includes('session')
    ) {
      redacted[key] = '[REDACTED]';
    } else if (typeof value === 'string') {
      redacted[key] = redactSensitiveData(value).redacted;
    } else if (typeof value === 'object') {
      redacted[key] = redactObject(value);
    } else {
      redacted[key] = value;
    }
  }

  return redacted as T;
}

/**
 * Check if text contains sensitive data (without redacting)
 */
export function containsSensitiveData(text: string): boolean {
  const result = redactSensitiveData(text);
  return result.hadSensitiveData;
}

/**
 * Redact from logs (console.log wrapper)
 */
export function safeLog(message: string, ...args: any[]): void {
  const redactedMessage = redactSensitiveData(message).redacted;
  const redactedArgs = args.map(arg => {
    if (typeof arg === 'string') {
      return redactSensitiveData(arg).redacted;
    }
    if (typeof arg === 'object') {
      return redactObject(arg);
    }
    return arg;
  });

  console.log(redactedMessage, ...redactedArgs);
}

/**
 * Create a safe tool result (for returning to LLM)
 */
export function createSafeToolResult(result: any): any {
  // Redact the entire result object
  const redacted = redactObject(result);

  // Add flag if redaction occurred
  const resultStr = JSON.stringify(result);
  const redactedStr = JSON.stringify(redacted);

  if (resultStr !== redactedStr) {
    console.warn('[SecurityRedactor] ⚠️ Sensitive data was redacted from tool result');
    return {
      ...redacted,
      _redacted: true,
      _warning: 'Some sensitive data was redacted for security',
    };
  }

  return redacted;
}
