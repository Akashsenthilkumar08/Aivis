# Netflix & Login Auto-Fill Guide 🔐

## Overview

Aivis now supports **automatic login** to websites like Netflix, YouTube, Gmail, and Amazon. When you tell Aivis to visit a site and log in, it will:

1. **Detect** login/sign-in pages automatically
2. **Auto-fill** email and password with your stored credentials
3. **Submit** the login form automatically
4. **Continue** with your original task

No more clicking fields manually — just say "search Netflix" or "login to YouTube" and it happens.

---

## Setup: Store Your Credentials

Before Aivis can auto-login, you need to provide your credentials using the `store_credential` tool.

### Step 1: Tell Aivis Your Netflix Credentials

Say to Aivis:
```
I want you to store my Netflix credentials so you can login automatically.
My email is my-email@example.com and password is my-password-here
```

Aivis will ask for confirmation (security), then store the credentials in your `.env` file (not in the repo, not shown to anyone).

### Step 2: Verify Credentials Are Stored

Ask Aivis:
```
What credentials do I have stored?
```

Aivis will show you which sites have credentials saved (without revealing passwords).

---

## Usage Examples

### Netflix
```
User: "Search Netflix for something to watch"
Aivis: 
  1. Opens netflix.com
  2. Detects login page
  3. Auto-fills email and password
  4. Clicks "Sign In" button
  5. Waits for redirect to main page
  6. Continues with your search
```

### YouTube
```
User: "Login to YouTube and search for music"
Aivis:
  1. Opens YouTube
  2. Detects login page
  3. Auto-fills email and password
  4. Logs in
  5. Searches for music
```

### Gmail
```
User: "Check my Gmail"
Aivis:
  1. Opens Gmail
  2. Auto-fills and logs in
  3. Shows you your inbox
```

---

## Supported Sites

Aivis has built-in support for:
- **Netflix** (`netflix`, `netflix.com`)
- **YouTube** (`youtube`, `youtube.com`)
- **Gmail** (`gmail`, `gmail.com`)
- **Amazon** (`amazon`, `amazon.com`)

More sites can be added if needed.

---

## Available Tools

### 1. `store_credential` — Save login credentials
```
Tool: store_credential
Parameters:
  - site: "netflix" or "netflix.com"
  - email: "your-email@example.com" (optional, some sites only need password)
  - password: "your-password" (required)

Example:
  site: netflix
  email: akash@gmail.com
  password: MySecure123!
```

Aivis will confirm before saving. Credentials are stored in `.env` only.

### 2. `list_credentials` — See which sites have credentials
```
Tool: list_credentials
Parameters: (none)

Returns:
  sites: [
    { site: "netflix", hasEmail: true },
    { site: "youtube", hasEmail: true }
  ]
```

Shows which sites have stored credentials (passwords are never displayed).

### 3. `delete_credential` — Remove credentials for a site
```
Tool: delete_credential
Parameters:
  - site: "netflix"

Removes all stored credentials for Netflix.
```

---

## Security & Privacy

✅ **What we do:**
- Credentials stored only in `.env` file (not in code, not in git)
- Passwords never appear in logs, UI, or console output
- Each site has separate credentials (Netflix password doesn't affect YouTube)
- Credentials only used for auto-fill on login pages
- Persistent browser profile remembers logins between sessions

❌ **What we DON'T do:**
- Never upload credentials to external servers
- Never show passwords in logs, messages, or UI
- Never use credentials for anything other than auto-login
- Never share credentials with other sites

---

## How It Works

### Auto-Fill Process

When Aivis navigates to a login page:

1. **Detection**: Checks if page has password input field
2. **Lookup**: Finds stored credentials for that domain
3. **Fill**: Auto-fills email and password fields using JavaScript
4. **Submit**: Finds and clicks the "Sign In" / "Login" button
5. **Wait**: Waits 2 seconds for login to complete
6. **Resume**: Gets new page snapshot and continues

### Persistent Profile

- Chrome profile saved in `~/.aivis-browser-profile` (or custom path)
- Cookies, logins, settings persist across sessions
- First login takes ~2 seconds, subsequent visits may already be logged in
- Clear profile with `clearProfile()` if needed to force re-login

---

## Troubleshooting

### "No stored credential for this site"
**Problem**: Aivis can't auto-fill because you haven't provided credentials.
**Solution**: Use `store_credential` tool to provide email and password first.

### "Could not find login fields to fill"
**Problem**: The login page structure is different than expected.
**Solution**: 
  - Try logging in manually once (browser remembers)
  - Or adjust login page detection (let me know the site URL)

### "Login form detected but credentials not filled"
**Problem**: Auto-fill found the form but credentials didn't match the fields.
**Solution**:
  - Delete credential with `delete_credential netflix`
  - Re-store with `store_credential` (we may auto-detect better)
  - Contact support if it still doesn't work

### Password field shows "Typing into password fields is blocked"
**Problem**: This would only happen if LLM tries to type password directly (not auto-fill).
**Solution**: This is a safety feature. Auto-fill uses JavaScript, not typing. The LLM should not try to type passwords.

---

## Advanced: Manual Login First Time

If auto-fill doesn't work for a site:

1. Tell Aivis: "Open Netflix but don't auto-fill, I'll login manually"
2. Aivis opens Netflix in the browser window
3. You manually enter credentials and login
4. Browser remembers your login (cookies saved in profile)
5. Next time Aivis opens Netflix, you're already logged in
6. No auto-fill needed!

---

## Examples: Full Workflows

### Example 1: Watch Netflix
```
User: "Find something to watch on Netflix"

Aivis:
  [1] Opening netflix.com
  [2] Login form detected, auto-filling...
  [3] ✅ Auto-filled and submitted login form
  [4] Navigating to main page...
  [5] Extracting available shows...
  [6] Found 25 trending shows including "Stranger Things", "The Crown", "Squid Game"...
```

### Example 2: Check YouTube Subscriptions
```
User: "What videos does [channel name] have?"

Aivis:
  [1] Opening YouTube
  [2] Login form detected, auto-filling...
  [3] ✅ Auto-filled and logged in
  [4] Searching for [channel name]...
  [5] Found 42 videos from [channel name]:
      - Latest: "Vlog #582 - New upload" (uploaded 2 hours ago)
      - Previous: "Vlog #581" (uploaded yesterday)
      ...
```

### Example 3: Search Amazon  
```
User: "Find laptops on Amazon"

Aivis:
  [1] Opening Amazon
  [2] ✅ Already logged in (from persistent profile)
  [3] Searching for "laptops"...
  [4] Found 150 results for laptops:
      - MacBook Pro 16" (★★★★★ 2.3k reviews, $2,499)
      - Dell XPS 13 (★★★★☆ 1.8k reviews, $999)
      ...
```

---

## Workflow with Animated Cursor

When Aivis auto-fills login:

1. **Browser opens** → You see the login page
2. **Aivis detects** password field (no animated cursor needed)
3. **JavaScript fills** email and password (happens instantly)
4. **Animated cursor appears** to click the "Sign In" button
5. **Page redirects** → You're logged in
6. **Aivis continues** with original task

The animated cursor shows the click on the login button so you can follow along.

---

## Next Steps

1. **Store credentials** for the sites you want Aivis to auto-login
2. **Test** by asking Aivis to do a task on that site
3. **Report issues** if auto-fill doesn't work (include site URL)
4. **Enjoy** automatic login without clicking! 🎉

---

## Questions?

- **How do I remove credentials?** Use `delete_credential netflix`
- **Can I use multiple accounts?** Not yet — one credential per site. Contact if you need this.
- **Is it safe?** Yes — credentials only in `.env`, never shown/logged/uploaded
- **What if I change my password?** Use `delete_credential` then `store_credential` again with new password
- **Can you add more sites?** Yes! Let me know which sites and I'll add support

---

## Implementation Details (For Reference)

**Files Created:**
- `server/browser/credentialManager.ts` — Core credential storage and auto-fill logic
- `server/tools/credentialTool.ts` — LLM-accessible tools for managing credentials

**Files Modified:**
- `server/browser/agentLoop.ts` — Added auto-detection and auto-fill in main loop
- `server/tools/starterTools.ts` — Registered credential tools

**Key Features:**
- Secure `.env` storage
- Per-site credential mapping
- Auto-detect login pages (password input field presence)
- Smart form field detection (email, username, password)
- Auto-submit with configurable button text patterns
- Persistent browser profile
- Redaction of credentials from logs

**Security Model:**
- Credentials never sent to external servers
- Passwords never logged or displayed
- Each site isolated (Netflix password doesn't affect YouTube)
- Safety checks on auto-fill (only on login pages)
