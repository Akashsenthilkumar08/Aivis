import React, { useState } from "react";
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  Loader2,
  Sparkles,
  Bot,
  MessageSquare,
  ArrowRight,
} from "lucide-react";
import { signInWithSocialProvider, type SocialProvider } from "../../lib/firebase";
import {
  signInWithEmail,
  signInWithGoogleOAuth,
  exchangeSocialLogin,
} from "../../lib/authService";
import { isSupabaseFrontendConfigured } from "../../lib/supabase";

// ============================================================================
// CUSTOMIZATION
// Change BOT_NAME, TAGLINE, or PRIMARY_COLOR classes below to rebrand quickly.
// ============================================================================
const BOT_NAME = "Aivis";
const TAGLINE = "Your AI assistant, always ready";
const LOGIN_VIDEOS = [
  "/gemini_generated_video_bcf0ba58.mp4",
  "/gemini_generated_video_74968b87.mp4",
  "/gemini_generated_video_5d3241db.mp4",
];

// Primary indigo/violet theme tokens (change these to swap the accent color)
const PRIMARY_BTN =
  "bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 focus-visible:ring-indigo-500 text-white";
const PRIMARY_TEXT = "text-indigo-600 dark:text-indigo-400";
const PRIMARY_RING =
  "focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:focus:border-indigo-400 dark:focus:ring-indigo-400/20";

export interface AuthUser {
  id?: string;
  name: string;
  email: string;
}

export interface LoginPageProps {
  /** Called after validation & submission succeed. Connect your backend here. */
  onLogin?: (user: AuthUser, rememberMe: boolean) => Promise<void> | void;
  /** Called when the user clicks "Sign up". */
  onSwitchToSignUp?: () => void;
}

/** Derive a clean display name from an email address (e.g. "akash.kumar@..." -> "Akash Kumar"). */
function deriveNameFromEmail(email: string): string {
  const local = email.split("@")[0] || "User";
  return local
    .replace(/[._-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

export function LoginPage({ onLogin, onSwitchToSignUp }: LoginPageProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [videoIndex, setVideoIndex] = useState(0);
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({});

  const validate = () => {
    const nextErrors: { email?: string; password?: string } = {};
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!email.trim()) {
      nextErrors.email = "Email address is required.";
    } else if (!emailRegex.test(email.trim())) {
      nextErrors.email = "Please enter a valid email address.";
    }

    if (!password) {
      nextErrors.password = "Password is required.";
    } else if (password.length < 8) {
      nextErrors.password = "Password must be at least 8 characters.";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  // Real backend authentication (Supabase Auth when configured, else JWT + SQLite API)
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate() || isSubmitting) return;

    setIsSubmitting(true);
    setErrors({});
    try {
      const session = await signInWithEmail(email.trim(), password, rememberMe);
      await onLogin?.(session.user, rememberMe);
    } catch (err: any) {
      setErrors({ form: err?.message || "Sign in failed. Please try again." });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSocialLogin = async (provider: SocialProvider) => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setErrors({});
    try {
      if (provider === "google" && isSupabaseFrontendConfigured) {
        await signInWithGoogleOAuth();
        return;
      }
      const socialUser = await signInWithSocialProvider(provider);
      const session = await exchangeSocialLogin(socialUser.email, socialUser.name);
      await onLogin?.(session.user, rememberMe);
    } catch (err: any) {
      setErrors({
        form: err?.message || `${provider} sign-in failed. Please try again.`,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex bg-slate-50 text-slate-900 dark:bg-[#090b0f] dark:text-slate-100 transition-colors duration-200">
      {/* Left Panel (Desktop only): Auto-playing Video + Logo + Tagline */}
      <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden flex-col justify-between p-12 bg-[#090b0f] text-white">
        <video
          key={LOGIN_VIDEOS[videoIndex]}
          src={LOGIN_VIDEOS[videoIndex]}
          autoPlay
          muted
          playsInline
          disablePictureInPicture
          controlsList="nodownload noplaybackrate"
          onEnded={() => setVideoIndex((prev) => (prev + 1) % LOGIN_VIDEOS.length)}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-black/50"
        />

        {/* Brand */}
        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 backdrop-blur-md border border-white/20 shadow-sm">
            <Sparkles className="h-5 w-5 text-white" />
          </div>
          <span className="text-2xl font-semibold tracking-tight">{BOT_NAME}</span>
        </div>

        {/* Bottom Tagline + Footer */}
        <div className="relative z-10 space-y-4">
          <h2 className="text-3xl font-semibold tracking-tight leading-tight">
            {TAGLINE}
          </h2>
          <div className="text-xs text-white/70">
            © {new Date().getFullYear()} {BOT_NAME}. All rights reserved.
          </div>
        </div>
      </div>

      {/* Right Panel: Centered Login Card */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="relative overflow-hidden w-full max-w-md rounded-2xl bg-white dark:bg-[#141821] border border-slate-200 dark:border-[#232937] shadow-xl shadow-slate-200/60 dark:shadow-black/40 p-7 sm:p-9">
          {/* ShineBorder / Border Beam */}
          <div
            aria-hidden="true"
            style={
              {
                "--border-width": "1.5px",
                "--duration": "10s",
                backgroundImage:
                  "radial-gradient(transparent, transparent, #A07CFE, #FE8FB5, #FFBE7B, transparent, transparent)",
                backgroundSize: "300% 300%",
                mask: "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
                WebkitMask: "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
                WebkitMaskComposite: "xor",
                maskComposite: "exclude",
                padding: "var(--border-width)",
              } as React.CSSProperties
            }
            className="pointer-events-none absolute inset-0 rounded-[inherit] motion-safe:animate-shine"
          />
          {/* Mobile brand header */}
          <div className="flex lg:hidden items-center gap-2.5 mb-6">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <Sparkles className="h-4 w-4" />
            </div>
            <span className="text-xl font-semibold tracking-tight">{BOT_NAME}</span>
          </div>

          <div className="mb-7">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Welcome back
            </h1>
            <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
              Sign in to continue to {BOT_NAME}
            </p>
          </div>

          {errors.form && (
            <div
              role="alert"
              className="mb-5 rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-400"
            >
              {errors.form}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {/* Email */}
            <div>
              <label
                htmlFor="login-email"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Email address
              </label>
              <div className="relative">
                <Mail
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                  }}
                  placeholder="you@example.com"
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? "login-email-error" : undefined}
                  className={`w-full rounded-xl border bg-slate-50 dark:bg-[#0b0d12] pl-10 pr-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 outline-none transition-all duration-150 ${
                    errors.email
                      ? "border-red-400 focus:ring-2 focus:ring-red-500/20"
                      : `border-slate-200 dark:border-[#232937] ${PRIMARY_RING}`
                  }`}
                />
              </div>
              {errors.email && (
                <p id="login-email-error" role="alert" className="mt-1.5 text-xs text-red-500">
                  {errors.email}
                </p>
              )}
            </div>

            {/* Password */}
            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                />
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
                  }}
                  placeholder="••••••••"
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={errors.password ? "login-password-error" : undefined}
                  className={`w-full rounded-xl border bg-slate-50 dark:bg-[#0b0d12] pl-10 pr-10 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 outline-none transition-all duration-150 ${
                    errors.password
                      ? "border-red-400 focus:ring-2 focus:ring-red-500/20"
                      : `border-slate-200 dark:border-[#232937] ${PRIMARY_RING}`
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password && (
                <p id="login-password-error" role="alert" className="mt-1.5 text-xs text-red-500">
                  {errors.password}
                </p>
              )}
            </div>

            {/* Remember me & Forgot password */}
            <div className="flex items-center justify-between pt-0.5">
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                />
                Remember me
              </label>

              <a
                href="#forgot-password"
                onClick={(e) => {
                  e.preventDefault();
                }}
                className={`text-xs font-medium ${PRIMARY_TEXT} hover:underline`}
              >
                Forgot password?
              </a>
            </div>

            {/* Primary Sign in button */}
            <button
              type="submit"
              disabled={isSubmitting}
              className={`w-full flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium shadow-sm transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer ${PRIMARY_BTN}`}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Signing in...</span>
                </>
              ) : (
                <>
                  <span>Sign in</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          {/* Divider */}
          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center" aria-hidden="true">
              <div className="w-full border-t border-slate-200 dark:border-[#232937]" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="bg-white dark:bg-[#141821] px-3 text-slate-400">
                or continue with
              </span>
            </div>
          </div>

          {/* Social buttons */}
          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => handleSocialLogin("Google")}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#232937] bg-white dark:bg-[#0b0d12] px-2.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1a1f2b] transition-colors cursor-pointer disabled:opacity-60"
            >
              <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>Google</span>
            </button>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => handleSocialLogin("GitHub")}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#232937] bg-white dark:bg-[#0b0d12] px-2.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1a1f2b] transition-colors cursor-pointer disabled:opacity-60"
            >
              <svg
                className="h-4 w-4 shrink-0 fill-current"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
              </svg>
              <span>GitHub</span>
            </button>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => handleSocialLogin("Microsoft")}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#232937] bg-white dark:bg-[#0b0d12] px-2.5 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1a1f2b] transition-colors cursor-pointer disabled:opacity-60"
            >
              <svg className="h-4 w-4 shrink-0" viewBox="0 0 21 21" aria-hidden="true">
                <rect x="1" y="1" width="9" height="9" fill="#f25022" />
                <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
                <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
                <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
              </svg>
              <span>Microsoft</span>
            </button>
          </div>

          {/* Footer */}
          <p className="mt-6 text-center text-xs text-slate-500 dark:text-slate-400">
            Don&apos;t have an account?{" "}
            <button
              type="button"
              onClick={onSwitchToSignUp}
              className={`font-medium ${PRIMARY_TEXT} hover:underline cursor-pointer`}
            >
              Sign up
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
export default LoginPage;
