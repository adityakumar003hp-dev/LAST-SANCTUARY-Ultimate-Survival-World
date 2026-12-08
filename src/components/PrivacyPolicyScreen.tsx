import React, { useState } from 'react';
import { CheckCircle2, FileText, Lock, ShieldCheck, X } from 'lucide-react';
import type { PolicyDocument, PolicyStatus } from '../types/auth';
import { acceptCurrentPolicy } from '../utils/authClient';
import { soundEngine } from '../utils/audio';

interface PrivacyPolicyScreenProps {
  policy: PolicyDocument;
  policyStatus: PolicyStatus;
  reviewOnly?: boolean;
  onAccepted: (acceptedAtIso: string, version: string) => void;
  onCloseReview?: () => void;
}

export const PrivacyPolicyScreen: React.FC<PrivacyPolicyScreenProps> = ({
  policy,
  policyStatus,
  reviewOnly = false,
  onAccepted,
  onCloseReview,
}) => {
  const [checked, setChecked] = useState(policyStatus.accepted && !policyStatus.requiresRenewal);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleConfirm = async () => {
    if (!checked || submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    soundEngine.playBuildSnap();
    try {
      const res = await acceptCurrentPolicy(policy.version);
      onAccepted(res.acceptedAt, res.policyVersion);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not record policy acceptance.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#04060a] p-3 sm:p-6 overflow-y-auto">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(229,185,99,0.12),transparent_55%)]" />

      <div className="lsr-obsidian-glass lsr-corner-accent relative z-10 flex w-full max-w-3xl max-h-[92dvh] flex-col rounded-2xl text-slate-100 overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 px-5 sm:px-7 py-5 shrink-0">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[#e5b963]">
              <FileText className="h-3.5 w-3.5" />
              <span>Privacy Policy &amp; Terms</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>Version {policy.version}</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>Effective {policy.effectiveDate}</span>
            </div>
            <h1 className="mt-1.5 font-display text-xl sm:text-2xl font-bold text-white tracking-tight">
              LAST SANCTUARY: Data &amp; Account Security Charter
            </h1>
            {policyStatus.requiresRenewal && (
              <p className="mt-1 text-xs font-medium text-amber-300">
                The Privacy Policy version has been updated. Renewed acceptance is required before entering your account.
              </p>
            )}
          </div>

          {reviewOnly && onCloseReview && (
            <button
              type="button"
              onClick={onCloseReview}
              className="rounded-xl p-2 bg-white/[0.04] border border-white/10 text-slate-400 hover:text-white cursor-pointer shrink-0"
              aria-label="Close Privacy Policy"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Scrollable Sections */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-5 flex flex-col gap-4">
          {policyStatus.accepted && policyStatus.acceptedAt && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-950/35 px-4 py-2.5 text-xs">
              <span className="inline-flex items-center gap-2 text-emerald-300 font-semibold">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Accepted Version {policy.version}</span>
              </span>
              <span className="font-mono text-[11px] text-emerald-200/80 tabular-nums">
                Timestamp: {new Date(policyStatus.acceptedAt).toLocaleString()}
              </span>
            </div>
          )}

          {policy.sections.map((section) => (
            <section
              key={section.id}
              className="rounded-xl border border-white/10 bg-[#06090f]/75 p-4 sm:p-5"
            >
              <h2 className="font-display text-sm sm:text-base font-bold text-[#f4d58d]">
                {section.title}
              </h2>
              <ul className="mt-2.5 flex flex-col gap-2 text-xs sm:text-[13px] text-slate-300 leading-relaxed">
                {section.points.map((pt, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#e5b963] shrink-0" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}

          {errorMsg && (
            <div className="rounded-xl border border-rose-500/45 bg-rose-950/75 px-4 py-2.5 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Acceptance Footer */}
        <div className="border-t border-white/10 bg-[#05080e]/90 px-5 sm:px-7 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0">
          {reviewOnly ? (
            <>
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <Lock className="h-3.5 w-3.5 text-[#e5b963]" />
                <span>Policy version and acceptance timestamps are stored securely on the server.</span>
              </div>
              {onCloseReview && (
                <button
                  type="button"
                  onClick={onCloseReview}
                  className="lsr-cta-gold rounded-xl px-5 py-2.5 text-xs font-display font-bold cursor-pointer whitespace-nowrap"
                >
                  Return
                </button>
              )}
            </>
          ) : (
            <>
              <label className="flex items-start gap-2.5 text-xs text-slate-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => setChecked(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-white/20 cursor-pointer"
                />
                <span>
                  I have read and accept the Privacy Policy &amp; Terms (<span className="font-mono text-[#f4d58d]">v{policy.version}</span>), including server-side credential hashing and save storage terms.
                </span>
              </label>

              <button
                type="button"
                disabled={!checked || submitting}
                onClick={handleConfirm}
                className="lsr-cta-gold inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-xs sm:text-sm font-display font-bold tracking-wide disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="h-4 w-4 text-[#090b10]" />
                <span>{submitting ? 'Recording Acceptance...' : 'Accept & Continue'}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
