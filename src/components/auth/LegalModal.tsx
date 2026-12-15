import React, { useEffect } from "react";
import { X, Shield, FileText } from "lucide-react";

export type LegalDocType = "terms" | "privacy";

interface LegalModalProps {
  open: boolean;
  doc: LegalDocType;
  onClose: () => void;
  onSwitchDoc?: (doc: LegalDocType) => void;
}

export function LegalModal({ open, doc, onClose, onSwitchDoc }: LegalModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl bg-white dark:bg-[#141821] border border-slate-200 dark:border-[#232937] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-200 dark:border-[#232937]">
          <div className="flex items-center gap-2.5">
            {doc === "terms" ? (
              <FileText className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            ) : (
              <Shield className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            )}
            <h2
              id="legal-modal-title"
              className="text-base font-semibold text-slate-900 dark:text-white"
            >
              {doc === "terms" ? "Terms of Service" : "Privacy Policy"}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {onSwitchDoc && (
              <button
                type="button"
                onClick={() => onSwitchDoc(doc === "terms" ? "privacy" : "terms")}
                className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline px-2 py-1 cursor-pointer"
              >
                {doc === "terms" ? "View Privacy Policy" : "View Terms of Service"}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="rounded-lg p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1a1f2b] transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          <p className="text-xs text-slate-400">
            Last updated: December 15, 2026 · Effective immediately
          </p>

          {doc === "terms" ? (
            <>
              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  1. Acceptance of Terms
                </h3>
                <p>
                  By accessing or using Aivis (&ldquo;the Service&rdquo;), you agree to be
                  bound by these Terms of Service. If you do not agree, please do not
                  use the Service.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  2. Eligibility
                </h3>
                <p>
                  You must be at least 13 years old (or the minimum age of digital
                  consent in your jurisdiction, such as 18 in India without parental
                  consent) to create an account and use Aivis.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  3. Account Responsibilities
                </h3>
                <p>
                  You must provide accurate registration information, keep your
                  password secure, and notify us promptly of any unauthorized access.
                  You are responsible for all activity under your account.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  4. Description of the Service
                </h3>
                <p>
                  Aivis is an AI-powered chat, research, code, and voice assistant.
                  Features, supported models, and usage limits may change or be
                  updated over time.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  5. Acceptable Use
                </h3>
                <p>
                  You may not use Aivis for illegal content, harassment, malware,
                  spam, automated scraping, or attempts to bypass rate limits,
                  security controls, or model safeguards.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  6. AI-Specific Disclaimers
                </h3>
                <ul className="list-disc pl-5 space-y-1">
                  <li>Responses are AI-generated and may be inaccurate or incomplete.</li>
                  <li>
                    Aivis does not provide professional medical, legal, or financial
                    advice.
                  </li>
                  <li>You should independently verify important information.</li>
                </ul>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  7. User Content &amp; Ownership
                </h3>
                <p>
                  You retain ownership of the prompts and content you submit. You
                  grant us a limited license to process your input solely to operate
                  and deliver the Service. Subject to applicable law, you may use
                  generated outputs for your own purposes.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  8. Intellectual Property
                </h3>
                <p>
                  The Aivis website, brand, interface, and underlying code belong to
                  us and our licensors.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  9. Payments &amp; Subscriptions
                </h3>
                <p>
                  Paid plans, if offered, are billed on a recurring cycle. You may
                  cancel at any time; refunds are handled in accordance with our
                  billing policy and applicable law.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  10. Termination
                </h3>
                <p>
                  We may suspend or terminate accounts that violate these Terms. You
                  may close your account at any time.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  11. Disclaimer of Warranties &amp; Limitation of Liability
                </h3>
                <p>
                  The Service is provided &ldquo;as is&rdquo; without warranties of
                  any kind. To the maximum extent permitted by law, our liability for
                  damages is capped at the amount you paid us in the past 12 months
                  (or ₹1,000 / $10 if using a free plan).
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  12. Changes, Governing Law &amp; Contact
                </h3>
                <p>
                  We will notify users of material updates via email or in-app
                  notice. These Terms are governed by the laws of India. Questions?
                  Contact{" "}
                  <span className="font-medium text-indigo-600 dark:text-indigo-400">
                    support@aivis.ai
                  </span>
                  .
                </p>
              </section>
            </>
          ) : (
            <>
              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  1. Information We Collect
                </h3>
                <ul className="list-disc pl-5 space-y-1">
                  <li>
                    <strong>Account data:</strong> name, email address, and password
                    (stored hashed).
                  </li>
                  <li>
                    <strong>Chat data:</strong> messages and conversation history.
                  </li>
                  <li>
                    <strong>Technical data:</strong> IP address, device, browser,
                    cookies, and usage logs.
                  </li>
                  <li>
                    <strong>Payment data:</strong> if applicable, processed securely
                    by third-party processors such as Stripe or Razorpay.
                  </li>
                </ul>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  2. How We Use Information
                </h3>
                <p>
                  We use your data to provide and improve the Service, maintain
                  security, offer support, send essential communications, and comply
                  with legal obligations.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  3. AI-Specific Privacy Practices
                </h3>
                <ul className="list-disc pl-5 space-y-1">
                  <li>
                    Your chats are not used to train third-party foundation models by
                    default, and you can opt out of any product-improvement usage.
                  </li>
                  <li>
                    Messages may be processed by third-party AI API providers (such as
                    Google Gemini, Groq, OpenAI, Anthropic, or Hugging Face) solely
                    to generate responses.
                  </li>
                  <li>
                    <strong>Warning:</strong> please do not share sensitive personal,
                    financial, or confidential information in chats.
                  </li>
                </ul>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  4. Legal Basis (GDPR) &amp; Data Sharing
                </h3>
                <p>
                  We process data based on your consent, contract performance, and
                  legitimate interests. We share data only with essential service
                  providers (hosting, analytics, AI APIs, email), when required by
                  law, or during a business transfer. <strong>We do not sell your
                  personal data.</strong>
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  5. Cookies, Retention &amp; Security
                </h3>
                <p>
                  We use essential cookies for authentication and theme preferences;
                  you can manage cookies in your browser. Chat history and account
                  data are retained while your account is active and deleted within
                  30 days of account deletion. We use encryption in transit and
                  access controls to protect your data.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  6. Your Rights &amp; Children&apos;s Privacy
                </h3>
                <p>
                  You have the right to access, correct, delete, or export your data,
                  withdraw consent, and opt out of training. The Service is not
                  intended for children under the minimum age (13, or 18 without
                  parental consent where required). Data may be transferred
                  internationally to servers operated by our AI and cloud providers.
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  7. Changes &amp; Grievance Officer (India DPDP Act / IT Rules)
                </h3>
                <p>
                  We will notify you of material policy updates. For privacy
                  requests or grievances, contact our Grievance Officer at{" "}
                  <span className="font-medium text-indigo-600 dark:text-indigo-400">
                    privacy@aivis.ai
                  </span>
                  .
                </p>
              </section>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end px-6 py-3.5 border-t border-slate-200 dark:border-[#232937] bg-slate-50 dark:bg-[#0b0d12]">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 text-xs font-medium transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
