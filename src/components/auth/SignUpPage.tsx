import React, { useState } from "react";
import {
  User,
  Mail,
  Lock,
  Eye,
  EyeOff,
  Loader2,
  Sparkles,
  Bot,
  MessageSquare,
  ArrowRight,
  Check,
  CheckCircle2,
} from "lucide-react";
import { LegalModal, type LegalDocType } from "./LegalModal";
import { signInWithSocialProvider, type SocialProvider } from "../../lib/firebase";
import {
  signUpWithEmail,
  signInWithGoogleOAuth,
  exchangeSocialLogin,
} from "../../lib/authService";
import { isSupabaseFrontendConfigured } from "../../lib/supabase";

// ============================================================================
// CUSTOMIZATION
// Change BOT_NAME, TAGLINE, or PRIMARY_* classes below to rebrand quickly.
// ============================================================================
const BOT_NAME = "Aivis";
const TAGLINE = "Start chatting with your AI assistant in seconds";
const SIGNUP_VIDEOS = [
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

export interface SignUpPayload {
  name: string;
  email: string;
  password: string;
}

export interface SignUpPageProps {
  /** Backend registration stub: receives { name, email, password }. */
  onSubmit?: (payload: SignUpPayload) => Promise<void> | void;
  /** Called when the user clicks "Sign in" in the footer or after verification. */
  onSwitchToLogin?: () => void;
  /** Called when social sign-up succeeds. */
  onSocialSignUp?: (user: { id?: string; name: string; email: string }) => Promise<void> | void;
}

type FieldName = "name" | "email" | "password" | "confirmPassword" | "terms";

export function SignUpPage({
  onSubmit,
  onSwitchToLogin,
  onSocialSignUp,
}: SignUpPageProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [agreedToTerms, setAgreedToTerms] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [videoIndex, setVideoIndex] = useState(0);
  const [legalDoc, setLegalDoc] = useState<LegalDocType | null>(null);
  const [errors, setErrors] = useState<Partial<Record<FieldName | "form", string>>>({});

  // Password rules
  const rules = {
    length: password.length >= 8,
    uppercase: /[A-Z]/.test(password),
    number: /\d/.test(password),
    special: /[^A-Za-z0-9]/.test(password),
  };
  const metCount = Object.values(rules).filter(Boolean).length;
  const allRulesMet = metCount === 4;

  const strength =
    metCount <= 1
      ? { label: "Weak", color: "bg-red-500", text: "text-red-500", width: "w-1/3" }
      : metCount <= 3
      ? { label: "Medium", color: "bg-amber-500", text: "text-amber-500", width: "w-2/3" }
      : { label: "Strong", color: "bg-emerald-500", text: "text-emerald-500", width: "w-full" };

  const validateField = (field: FieldName): string | undefined => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    switch (field) {
      case "name":
        return name.trim() ? undefined : "Full name is required.";
      case "email":
        if (!email.trim()) return "Email address is required.";
        return emailRegex.test(email.trim())
          ? undefined
          : "Please enter a valid email address.";
      case "password":
        if (!password) return "Password is required.";
        return allRulesMet ? undefined : "Password must meet all requirements below.";
      case "confirmPassword":
        if (!confirmPassword) return "Please confirm your password.";
        return confirmPassword === password ? undefined : "Passwords do not match.";
      case "terms":
        return agreedToTerms
          ? undefined
          : "You must agree to the Terms of Service and Privacy Policy.";
    }
  };

  const handleBlur = (field: FieldName) => {
    const err = validateField(field);
    setErrors((prev) => ({ ...prev, [field]: err }));
  };

  const validateAll = () => {
    const nextErrors: Partial<Record<FieldName, string>> = {
      name: validateField("name"),
      email: validateField("email"),
      password: validateField("password"),
      confirmPassword: validateField("confirmPassword"),
      terms: validateField("terms"),
    };
    setErrors(nextErrors);
    return !Object.values(nextErrors).some(Boolean);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateAll() || isSubmitting) return;

    setIsSubmitting(true);
    setErrors({});
    try {
      if (onSubmit) {
        await onSubmit({
          name: name.trim(),
          email: email.trim(),
          password,
        });
      } else {
        const session = await signUpWithEmail(name.trim(), email.trim(), password);
        if (session.accessToken) {
          await onSocialSignUp?.(session.user);
          return;
        }
      }
      setIsSuccess(true);
    } catch (err: any) {
      setErrors({ form: err?.message || "Could not create account. Please try again." });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSocial = async (provider: SocialProvider) => {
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
      await onSocialSignUp?.(session.user);
    } catch (err: any) {
      setErrors({
        form: err?.message || `${provider} sign-up failed. Please try again.`,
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
          key={SIGNUP_VIDEOS[videoIndex]}
          src={SIGNUP_VIDEOS[videoIndex]}
          autoPlay
          muted
          playsInline
          disablePictureInPicture
          controlsList="nodownload noplaybackrate"
          onEnded={() => setVideoIndex((prev) => (prev + 1) % SIGNUP_VIDEOS.length)}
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

      {/* Right Panel: Centered Sign-up Card */}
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

          {isSuccess ? (
            <div className="py-6 text-center space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
                Check your email to verify your account
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                We sent a verification link to{" "}
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  {email}
                </span>
                .
              </p>
              <button
                type="button"
                onClick={onSwitchToLogin}
                className={`mt-2 w-full flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition-all duration-150 cursor-pointer ${PRIMARY_BTN}`}
              >
                <span>Back to Sign in</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <>
              <div className="mb-6">
                <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
                  Create your account
                </h1>
                <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                  Get started with {BOT_NAME} in seconds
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
                {/* Full name */}
                <div>
                  <label
                    htmlFor="signup-name"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Full name
                  </label>
                  <div className="relative">
                    <User
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                    />
                    <input
                      id="signup-name"
                      type="text"
                      autoComplete="name"
                      value={name}
                      onBlur={() => handleBlur("name")}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                      }}
                      placeholder="Alex Johnson"
                      aria-invalid={Boolean(errors.name)}
                      aria-describedby={errors.name ? "signup-name-error" : undefined}
                      className={`w-full rounded-xl border bg-slate-50 dark:bg-[#0b0d12] pl-10 pr-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 outline-none transition-all duration-150 ${
                        errors.name
                          ? "border-red-400 focus:ring-2 focus:ring-red-500/20"
                          : `border-slate-200 dark:border-[#232937] ${PRIMARY_RING}`
                      }`}
                    />
                  </div>
                  {errors.name && (
                    <p id="signup-name-error" role="alert" className="mt-1.5 text-xs text-red-500">
                      {errors.name}
                    </p>
                  )}
                </div>

                {/* Email */}
                <div>
                  <label
                    htmlFor="signup-email"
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
                      id="signup-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onBlur={() => handleBlur("email")}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                      }}
                      placeholder="you@example.com"
                      aria-invalid={Boolean(errors.email)}
                      aria-describedby={errors.email ? "signup-email-error" : undefined}
                      className={`w-full rounded-xl border bg-slate-50 dark:bg-[#0b0d12] pl-10 pr-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 outline-none transition-all duration-150 ${
                        errors.email
                          ? "border-red-400 focus:ring-2 focus:ring-red-500/20"
                          : `border-slate-200 dark:border-[#232937] ${PRIMARY_RING}`
                      }`}
                    />
                  </div>
                  {errors.email && (
                    <p id="signup-email-error" role="alert" className="mt-1.5 text-xs text-red-500">
                      {errors.email}
                    </p>
                  )}
                </div>

                {/* Password */}
                <div>
                  <label
                    htmlFor="signup-password"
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
                      id="signup-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      value={password}
                      onBlur={() => handleBlur("password")}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
                      }}
                      placeholder="••••••••"
                      aria-invalid={Boolean(errors.password)}
                      aria-describedby={errors.password ? "signup-password-error" : undefined}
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
                    <p
                      id="signup-password-error"
                      role="alert"
                      className="mt-1.5 text-xs text-red-500"
                    >
                      {errors.password}
                    </p>
                  )}

                  {/* Password strength bar */}
                  {password.length > 0 && (
                    <div className="mt-2.5 space-y-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-500 dark:text-slate-400">
                          Password strength
                        </span>
                        <span className={`font-medium ${strength.text}`}>{strength.label}</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-[#232937] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${strength.color} ${strength.width}`}
                        />
                      </div>
                    </div>
                  )}

                  {/* Rules checklist */}
                  <ul className="mt-2.5 grid grid-cols-2 gap-1.5 text-[11px]">
                    {[
                      { key: "length", label: "8+ characters", met: rules.length },
                      { key: "uppercase", label: "One uppercase", met: rules.uppercase },
                      { key: "number", label: "One number", met: rules.number },
                      { key: "special", label: "One special char", met: rules.special },
                    ].map((item) => (
                      <li
                        key={item.key}
                        className={`flex items-center gap-1.5 transition-colors ${
                          item.met
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-slate-400 dark:text-slate-500"
                        }`}
                      >
                        <Check className="h-3 w-3 shrink-0" />
                        <span>{item.label}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Confirm password */}
                <div>
                  <label
                    htmlFor="signup-confirm-password"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Confirm password
                  </label>
                  <div className="relative">
                    <Lock
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                    />
                    <input
                      id="signup-confirm-password"
                      type={showConfirmPassword ? "text" : "password"}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onBlur={() => handleBlur("confirmPassword")}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (errors.confirmPassword) {
                          setErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                        }
                      }}
                      placeholder="••••••••"
                      aria-invalid={Boolean(errors.confirmPassword)}
                      aria-describedby={
                        errors.confirmPassword ? "signup-confirm-error" : undefined
                      }
                      className={`w-full rounded-xl border bg-slate-50 dark:bg-[#0b0d12] pl-10 pr-10 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 outline-none transition-all duration-150 ${
                        errors.confirmPassword
                          ? "border-red-400 focus:ring-2 focus:ring-red-500/20"
                          : `border-slate-200 dark:border-[#232937] ${PRIMARY_RING}`
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  {errors.confirmPassword && (
                    <p
                      id="signup-confirm-error"
                      role="alert"
                      className="mt-1.5 text-xs text-red-500"
                    >
                      {errors.confirmPassword}
                    </p>
                  )}
                </div>

                {/* Terms checkbox */}
                <div>
                  <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={agreedToTerms}
                      onChange={(e) => {
                        setAgreedToTerms(e.target.checked);
                        if (errors.terms) setErrors((prev) => ({ ...prev, terms: undefined }));
                      }}
                      aria-invalid={Boolean(errors.terms)}
                      aria-describedby={errors.terms ? "signup-terms-error" : undefined}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                    />
                    <span>
                      I agree to the{" "}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          setLegalDoc("terms");
                        }}
                        className={`font-medium ${PRIMARY_TEXT} hover:underline cursor-pointer`}
                      >
                        Terms of Service
                      </button>{" "}
                      and{" "}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          setLegalDoc("privacy");
                        }}
                        className={`font-medium ${PRIMARY_TEXT} hover:underline cursor-pointer`}
                      >
                        Privacy Policy
                      </button>
                    </span>
                  </label>
                  {errors.terms && (
                    <p id="signup-terms-error" role="alert" className="mt-1.5 text-xs text-red-500">
                      {errors.terms}
                    </p>
                  )}
                </div>

                {/* Primary Create account button */}
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className={`w-full flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium shadow-sm transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer ${PRIMARY_BTN}`}
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Creating account...</span>
                    </>
                  ) : (
                    <>
                      <span>Create account</span>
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
                    or sign up with
                  </span>
                </div>
              </div>

              {/* Social buttons */}
              <div className="grid grid-cols-3 gap-2.5">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleSocial("Google")}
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
                  onClick={() => handleSocial("GitHub")}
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
                  onClick={() => handleSocial("Microsoft")}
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
                Already have an account?{" "}
                <button
                  type="button"
                  onClick={onSwitchToLogin}
                  className={`font-medium ${PRIMARY_TEXT} hover:underline cursor-pointer`}
                >
                  Sign in
                </button>
              </p>
            </>
          )}
        </div>
      </div>

      <LegalModal
        open={legalDoc !== null}
        doc={legalDoc ?? "terms"}
        onClose={() => setLegalDoc(null)}
        onSwitchDoc={(next) => setLegalDoc(next)}
      />
    </div>
  );
}

export default SignUpPage;
