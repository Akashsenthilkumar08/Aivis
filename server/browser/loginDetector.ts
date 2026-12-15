/**
 * Login Detector - Identifies when a page requires user login
 * Returns true when human-in-the-loop login flow should be triggered
 * 
 * Detection methods:
 * 1. Password input fields visible on page
 * 2. URL contains login/signin/auth keywords
 * 3. Page title/text mentions "Sign in" or "Log in"
 * 4. Common login page patterns (OAuth, SSO)
 */

export interface LoginDetectionResult {
  needsLogin: boolean;
  confidence: 'high' | 'medium' | 'low';
  reasons: string[];
  siteName?: string;
}

/**
 * Detect if page requires login
 */
export async function detectLoginPage(
  page: any, // Playwright Page
  url: string
): Promise<LoginDetectionResult> {
  const reasons: string[] = [];
  let confidence: 'high' | 'medium' | 'low' = 'low';

  try {
    // Extract site name from URL
    const siteName = extractSiteName(url);

    // 1. Check URL patterns
    const urlLower = url.toLowerCase();
    const urlPatterns = [
      '/login',
      '/signin',
      '/sign-in',
      '/auth',
      '/authenticate',
      '/sso',
      '/oauth',
      '/account/login',
      '/user/login',
      '/log-in',
      'login.php',
      'signin.php',
    ];

    if (urlPatterns.some(pattern => urlLower.includes(pattern))) {
      reasons.push('URL contains login path');
      confidence = 'high';
    }

    // 2. Check for password fields (visible ones)
    const hasPasswordField = await page.evaluate(() => {
      const passwordInputs = Array.from(
        document.querySelectorAll<HTMLInputElement>('input[type="password"]')
      );
      
      // Filter for visible inputs only
      return passwordInputs.some(input => {
        const rect = input.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && rect.top >= 0;
      });
    }).catch(() => false);

    if (hasPasswordField) {
      reasons.push('Password input field detected');
      confidence = 'high';
    }

    // 3. Check page title
    const title = await page.title().catch(() => '');
    const titleLower = title.toLowerCase();
    
    const titlePatterns = [
      'sign in',
      'log in',
      'login',
      'signin',
      'authentication',
      'verify your identity',
      'enter password',
    ];

    if (titlePatterns.some(pattern => titleLower.includes(pattern))) {
      reasons.push(`Page title: "${title}"`);
      if (confidence !== 'high') confidence = 'medium';
    }

    // 4. Check page text content
    const bodyText = await page.evaluate(() => {
      const body = document.body?.innerText || '';
      return body.slice(0, 2000); // First 2000 chars
    }).catch(() => '');

    const bodyLower = bodyText.toLowerCase();
    
    const bodyPatterns = [
      'sign in to',
      'log in to',
      'please sign in',
      'please log in',
      'enter your password',
      'forgot password',
      'create account',
      'don\'t have an account',
      'authentication required',
      'you must be logged in',
      'login required',
    ];

    const matchedPatterns = bodyPatterns.filter(pattern => 
      bodyLower.includes(pattern)
    );

    if (matchedPatterns.length > 0) {
      reasons.push(`Page text: "${matchedPatterns[0]}"`);
      if (confidence === 'low') confidence = 'medium';
    }

    // 5. Check for common login form elements
    const hasLoginForm = await page.evaluate(() => {
      // Look for email/username + password combination
      const inputs = Array.from(document.querySelectorAll('input'));
      const hasEmailOrUsername = inputs.some(input => {
        const type = (input.type || '').toLowerCase();
        const name = (input.name || '').toLowerCase();
        const id = (input.id || '').toLowerCase();
        const placeholder = (input.placeholder || '').toLowerCase();
        
        return (
          type === 'email' ||
          name.includes('email') ||
          name.includes('username') ||
          name.includes('user') ||
          id.includes('email') ||
          id.includes('username') ||
          placeholder.includes('email') ||
          placeholder.includes('username')
        );
      });
      
      const hasPassword = inputs.some(input => input.type === 'password');
      
      return hasEmailOrUsername && hasPassword;
    }).catch(() => false);

    if (hasLoginForm) {
      reasons.push('Login form detected (email/username + password)');
      confidence = 'high';
    }

    // 6. Check for OAuth/SSO buttons
    const hasOAuthButtons = await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button, a'));
      return buttons.some(btn => {
        const text = (btn.textContent || '').toLowerCase();
        return (
          text.includes('sign in with google') ||
          text.includes('sign in with facebook') ||
          text.includes('sign in with apple') ||
          text.includes('sign in with microsoft') ||
          text.includes('continue with google') ||
          text.includes('log in with')
        );
      });
    }).catch(() => false);

    if (hasOAuthButtons) {
      reasons.push('OAuth/SSO login buttons detected');
      if (confidence === 'low') confidence = 'medium';
    }

    // Final decision
    const needsLogin = reasons.length > 0 && (
      confidence === 'high' || 
      (confidence === 'medium' && reasons.length >= 2)
    );

    return {
      needsLogin,
      confidence,
      reasons,
      siteName,
    };
  } catch (err) {
    console.error('[LoginDetector] Error:', err);
    return {
      needsLogin: false,
      confidence: 'low',
      reasons: ['Error during detection'],
    };
  }
}

/**
 * Extract clean site name from URL
 */
function extractSiteName(url: string): string {
  try {
    const hostname = new URL(url).hostname;
    // Remove www. and .com/.org/etc
    return hostname
      .replace(/^www\./, '')
      .replace(/\.(com|org|net|co|io|app|dev)$/, '')
      .split('.')[0]
      .charAt(0).toUpperCase() + 
      hostname
        .replace(/^www\./, '')
        .replace(/\.(com|org|net|co|io|app|dev)$/, '')
        .split('.')[0]
        .slice(1);
  } catch {
    return 'this site';
  }
}

/**
 * Wait for user to complete login
 * Returns true if login appears successful, false if still on login page
 */
export async function waitForLoginCompletion(
  page: any, // Playwright Page
  url: string,
  timeoutMs = 300_000 // 5 minutes
): Promise<boolean> {
  const startTime = Date.now();
  const startUrl = url;

  while (Date.now() - startTime < timeoutMs) {
    // Wait a bit
    await page.waitForTimeout(2000);

    const currentUrl = await page.url().catch(() => startUrl);
    const detection = await detectLoginPage(page, currentUrl);

    // If URL changed AND no longer on login page, assume success
    if (currentUrl !== startUrl && !detection.needsLogin) {
      console.log('[LoginDetector] ✅ Login appears complete (URL changed, no login detected)');
      return true;
    }

    // If still on same domain but no login indicators, assume success
    if (!detection.needsLogin) {
      console.log('[LoginDetector] ✅ Login complete (no login indicators)');
      return true;
    }
  }

  // Timeout - still on login page
  console.warn('[LoginDetector] ⏱️ Login wait timeout');
  return false;
}

/**
 * Check if page requires 2FA/OTP
 */
export async function detect2FA(page: any): Promise<boolean> {
  try {
    const bodyText = await page.evaluate(() => {
      return document.body?.innerText?.toLowerCase() || '';
    }).catch(() => '');

    const patterns = [
      'verification code',
      'enter code',
      '2fa',
      'two-factor',
      'two factor',
      'authenticator',
      'security code',
      'otp',
      'one-time password',
      'text message code',
      'sms code',
    ];

    return patterns.some(pattern => bodyText.includes(pattern));
  } catch {
    return false;
  }
}

/**
 * Check if page has CAPTCHA
 */
export async function detectCAPTCHA(page: any): Promise<boolean> {
  try {
    const bodyText = await page.evaluate(() => {
      return document.body?.innerText?.toLowerCase() || '';
    }).catch(() => '');

    const bodyHtml = await page.content().catch(() => '');

    const patterns = [
      'captcha',
      'recaptcha',
      'hcaptcha',
      'are you human',
      'verify you are human',
      'i am not a robot',
      'prove you are human',
    ];

    return patterns.some(pattern => 
      bodyText.includes(pattern) || bodyHtml.toLowerCase().includes(pattern)
    );
  } catch {
    return false;
  }
}
