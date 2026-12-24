import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Check, KeyRound, ShieldCheck, ShieldOff } from 'lucide-react';
import { AuthUser } from '../../types/auth';
import { authService } from '../../lib/auth';

interface TwoFactorSetupCardProps {
  currentUser: AuthUser;
  onUserUpdated: (user: AuthUser) => void;
}

export const TwoFactorSetupCard: React.FC<TwoFactorSetupCardProps> = ({
  currentUser,
  onUserUpdated,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [setupData, setSetupData] = useState<{
    factorId?: string;
    secret: string;
    otpAuthUri: string;
  } | null>(null);
  const [verifyCode, setVerifyCode] = useState('');
  const [disableCode, setDisableCode] = useState('');
  const [showDisableForm, setShowDisableForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!setupData || !canvasRef.current) return;
    QRCode.toCanvas(canvasRef.current, setupData.otpAuthUri, {
      width: 176,
      margin: 2,
      color: {
        dark: '#0F294A',
        light: '#FFFFFF',
      },
    }).catch(() => {
      // Fallback: user can still enter the manual Base32 key
    });
  }, [setupData]);

  const handleStartSetup = async () => {
    setFeedback(null);
    setBusy(true);
    try {
      const res = await authService.setupTwoFactor();
      setSetupData(res);
      setVerifyCode('');
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to start 2FA setup.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmEnable = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      const res = await authService.enableTwoFactor(verifyCode.trim(), setupData?.factorId);
      onUserUpdated(res.user);
      setSetupData(null);
      setVerifyCode('');
      setFeedback({
        type: 'ok',
        text: 'Two-factor authentication is now enabled on your account.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Invalid verification code.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      const res = await authService.disableTwoFactor(disableCode.trim());
      onUserUpdated(res.user);
      setShowDisableForm(false);
      setDisableCode('');
      setFeedback({
        type: 'ok',
        text: 'Two-factor authentication has been disabled on your account.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to disable 2FA.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-lg border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
        <div>
          <h2 className="text-[15px] font-semibold text-[#0F294A]">
            My Profile &amp; Two-Factor Authentication (2FA)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Signed in as <span className="font-medium text-slate-700">{currentUser.name}</span> ·{' '}
            <span className="font-mono text-slate-600">{currentUser.email}</span> · Role:{' '}
            <span className="font-medium text-[#0F294A]">{currentUser.role}</span>
          </p>
        </div>

        <div className="text-xs font-medium">
          {currentUser.mfaEnabled ? (
            <span className="inline-flex items-center gap-1.5 text-emerald-700">
              <ShieldCheck className="h-4 w-4" />
              2FA Enabled
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-amber-700">
              <KeyRound className="h-4 w-4" />
              2FA Not Enabled
            </span>
          )}
        </div>
      </div>

      <div className="p-6 space-y-4">
        {feedback && (
          <div
            className={`rounded-md border px-3.5 py-2.5 text-xs ${
              feedback.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {!currentUser.mfaEnabled && !setupData && (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="max-w-xl text-xs text-slate-600 leading-relaxed">
              Protect your TJW Marketing Hub account with a time-based 6-digit code from Google
              Authenticator, Microsoft Authenticator, Authy, or 1Password.
            </p>
            <button
              type="button"
              onClick={handleStartSetup}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0F294A] px-4 py-2 text-xs font-medium text-white hover:bg-[#163A66] disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <KeyRound className="h-3.5 w-3.5" />
              {busy ? 'Generating QR Code...' : 'Enable 2FA'}
            </button>
          </div>
        )}

        {!currentUser.mfaEnabled && setupData && (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-[200px_1fr] items-start">
            <div className="flex flex-col items-center rounded-md border border-slate-200 bg-slate-50/70 p-3">
              <canvas ref={canvasRef} aria-label="2FA Authenticator QR Code" />
              <span className="mt-2 text-[11px] text-slate-500">Scan with authenticator app</span>
            </div>

            <form onSubmit={handleConfirmEnable} className="space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-[#0F294A]">
                  1. Scan QR Code or Enter Setup Key
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Open your authenticator app and scan the QR code, or enter this manual setup key:
                </p>
                <div className="mt-2 inline-block rounded border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs tracking-wider text-[#0F294A] select-all">
                  {setupData.secret}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  2. Enter 6-Digit Verification Code to Confirm
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={verifyCode}
                    onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="w-36 rounded-md border border-slate-300 bg-white px-3 py-2 text-center font-mono text-sm tracking-[0.25em] text-[#0F294A] tabular-nums focus:border-[#1D5B9B] focus:outline-none"
                    required
                  />
                  <button
                    type="submit"
                    disabled={busy || verifyCode.length !== 6}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#0F294A] px-4 py-2 text-xs font-medium text-white hover:bg-[#163A66] disabled:opacity-50 transition-colors"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Enable 2FA
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSetupData(null);
                      setVerifyCode('');
                    }}
                    className="rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}

        {currentUser.mfaEnabled && !showDisableForm && (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-xs text-slate-600">
              Your account requires a 6-digit authenticator code at every sign-in.
            </p>
            <button
              type="button"
              onClick={() => {
                setShowDisableForm(true);
                setFeedback(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-red-50 hover:text-red-700 hover:border-red-200 transition-colors whitespace-nowrap"
            >
              <ShieldOff className="h-3.5 w-3.5" />
              Disable 2FA
            </button>
          </div>
        )}

        {currentUser.mfaEnabled && showDisableForm && (
          <form onSubmit={handleDisable} className="space-y-3 max-w-md">
            <p className="text-xs text-slate-600">
              Enter a current 6-digit code from your authenticator app to disable 2FA.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={disableCode}
                onChange={(e) => setDisableCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                className="w-36 rounded-md border border-slate-300 bg-white px-3 py-2 text-center font-mono text-sm tracking-[0.25em] text-[#0F294A] tabular-nums focus:border-[#1D5B9B] focus:outline-none"
                required
              />
              <button
                type="submit"
                disabled={busy || disableCode.length !== 6}
                className="rounded-md bg-red-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
              >
                Confirm Disable
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowDisableForm(false);
                  setDisableCode('');
                }}
                className="rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
};
