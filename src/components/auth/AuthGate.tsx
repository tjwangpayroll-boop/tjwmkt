import React, { useEffect, useState } from 'react';
import { ArrowLeft, Clock, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { AuthUser } from '../../types/auth';
import { authService } from '../../lib/auth';
import { TjwLogo } from '../TjwLogo';

interface AuthGateProps {
  idleLogoutNotice?: string | null;
  initialMfaChallenge?: { mfaChallengeToken: string; email: string } | null;
  initialPendingUser?: { name: string; email: string } | null;
  onAuthenticated: (user: AuthUser) => void;
}

type AuthScreen = 'login' | 'register' | 'mfa' | 'pending' | 'bootstrap';

export const AuthGate: React.FC<AuthGateProps> = ({
  idleLogoutNotice,
  initialMfaChallenge,
  initialPendingUser,
  onAuthenticated,
}) => {
  const [screen, setScreen] = useState<AuthScreen>(() => {
    if (initialMfaChallenge) return 'mfa';
    if (initialPendingUser) return 'pending';
    return 'login';
  });
  const [checkingBootstrap, setCheckingBootstrap] = useState(
    !initialMfaChallenge && !initialPendingUser
  );
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);

  // Controlled form state
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // MFA challenge state
  const [mfaChallengeToken, setMfaChallengeToken] = useState(
    initialMfaChallenge?.mfaChallengeToken || ''
  );
  const [mfaEmail, setMfaEmail] = useState(initialMfaChallenge?.email || '');
  const [totpCode, setTotpCode] = useState('');

  // Pending user state
  const [pendingUser, setPendingUser] = useState<{ name: string; email: string } | null>(
    initialPendingUser || null
  );

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (initialMfaChallenge) {
      setMfaChallengeToken(initialMfaChallenge.mfaChallengeToken);
      setMfaEmail(initialMfaChallenge.email);
      setTotpCode('');
      setScreen('mfa');
      setCheckingBootstrap(false);
      return;
    }
    if (initialPendingUser) {
      setPendingUser(initialPendingUser);
      setScreen('pending');
      setCheckingBootstrap(false);
      return;
    }

    let active = true;
    authService
      .getBootstrapStatus()
      .then((res) => {
        if (!active) return;
        setNeedsAdminSetup(res.needsAdminSetup);
        if (res.needsAdminSetup) {
          setScreen('bootstrap');
          setName('TJW Admin');
          setEmail('tjwangpayroll@gmail.com');
        } else {
          setScreen('login');
        }
      })
      .catch(() => {
        if (!active) return;
        setScreen('login');
      })
      .finally(() => {
        if (active) setCheckingBootstrap(false);
      });
    return () => {
      active = false;
    };
  }, [initialMfaChallenge, initialPendingUser]);

  const resetFormErrors = () => {
    setErrorMessage('');
  };

  const handleBootstrapSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetFormErrors();
    if (password.length < 8) {
      setErrorMessage('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await authService.bootstrapAdmin({
        name: name.trim(),
        email: email.trim(),
        password,
      });
      onAuthenticated(res.user);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to create administrator account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetFormErrors();
    setSubmitting(true);
    try {
      const res = await authService.login({ email: email.trim(), password });
      if (res.status === 'authenticated') {
        onAuthenticated(res.user);
        return;
      }
      if (res.status === 'mfa_required') {
        setMfaChallengeToken(res.mfaChallengeToken);
        setMfaEmail(res.email);
        setTotpCode('');
        setScreen('mfa');
        return;
      }
      if (res.status === 'pending') {
        setPendingUser({ name: res.user.name, email: res.user.email });
        setScreen('pending');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Sign in failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetFormErrors();
    if (password.length < 8) {
      setErrorMessage('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await authService.register({
        name: name.trim(),
        email: email.trim(),
        password,
      });
      setPendingUser({ name: res.user.name, email: res.user.email });
      setPassword('');
      setConfirmPassword('');
      setScreen('pending');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    resetFormErrors();
    if (!/^\d{6}$/.test(totpCode.trim())) {
      setErrorMessage('Enter the 6-digit verification code from your authenticator app.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await authService.verifyTwoFactor({
        mfaChallengeToken,
        code: totpCode.trim(),
      });
      onAuthenticated(res.user);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F9FC] flex flex-col justify-between px-4 py-10">
      <div className="mx-auto w-full max-w-[440px] my-auto">
        <div className="mb-7 flex justify-center">
          <TjwLogo />
        </div>

        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          {checkingBootstrap ? (
            <div className="p-8 space-y-4">
              <div className="h-5 w-40 rounded bg-slate-100" />
              <div className="h-3.5 w-64 rounded bg-slate-100" />
              <div className="pt-2 space-y-3">
                <div className="h-10 w-full rounded bg-slate-100" />
                <div className="h-10 w-full rounded bg-slate-100" />
              </div>
            </div>
          ) : screen === 'bootstrap' ? (
            <form onSubmit={handleBootstrapSubmit} className="p-7 space-y-5">
              <div>
                <h1 className="text-lg font-semibold text-[#0F294A]">
                  Initial Administrator Setup
                </h1>
                <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                  Create the first TJW Marketing Hub Administrator account. Once created, new team
                  registrations require Admin approval before accessing marketing data.
                </p>
              </div>

              {errorMessage && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                  {errorMessage}
                </div>
              )}

              <div className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Full Name
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Johnny Wang"
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Corporate Email
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@tjwang.com.my"
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Password (min. 8 characters)
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="new-password"
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Confirm Password
                  </label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    autoComplete="new-password"
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-md bg-[#0F294A] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#163A66] disabled:opacity-50 transition-colors"
              >
                <ShieldCheck className="h-4 w-4" />
                {submitting ? 'Creating Admin Account...' : 'Create Admin Account & Sign In'}
              </button>
            </form>
          ) : screen === 'pending' ? (
            <div className="p-7 text-center space-y-4">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-amber-50 border border-amber-200 text-amber-700">
                <Clock className="h-5 w-5" />
              </div>

              <div>
                <h1 className="text-lg font-semibold text-[#0F294A]">Account Pending Approval</h1>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Thank you{pendingUser?.name ? `, ${pendingUser.name}` : ''}. Your account{' '}
                  {pendingUser?.email ? (
                    <span className="font-mono text-xs text-slate-800">{pendingUser.email}</span>
                  ) : null}{' '}
                  is currently awaiting Administrator review.
                </p>
                <p className="mt-2 text-xs text-slate-500 leading-relaxed">
                  For security, TJW Marketing Hub data remains restricted until an Administrator
                  approves your account and assigns your role.
                </p>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMessage('');
                    setPassword('');
                    setScreen('login');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-[#0F294A] hover:bg-slate-50 transition-colors"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to Sign In
                </button>
              </div>
            </div>
          ) : screen === 'mfa' ? (
            <form onSubmit={handleVerifyMfa} className="p-7 space-y-5">
              <div>
                <div className="flex items-center gap-2 text-[#0F294A]">
                  <KeyRound className="h-4 w-4" />
                  <h1 className="text-lg font-semibold">Two-Factor Verification</h1>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Enter the 6-digit code from your authenticator app for{' '}
                  <span className="font-mono text-slate-700">{mfaEmail}</span>.
                </p>
              </div>

              {errorMessage && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                  {errorMessage}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  6-Digit Authenticator Code
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-center font-mono text-xl tracking-[0.35em] text-[#0F294A] tabular-nums focus:border-[#1D5B9B] focus:outline-none"
                  required
                  autoFocus
                />
              </div>

              <div className="space-y-2.5">
                <button
                  type="submit"
                  disabled={submitting || totpCode.length !== 6}
                  className="w-full rounded-md bg-[#0F294A] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#163A66] disabled:opacity-50 transition-colors"
                >
                  {submitting ? 'Verifying...' : 'Verify & Sign In'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void authService.cancelPendingMfa();
                    setMfaChallengeToken('');
                    setTotpCode('');
                    setErrorMessage('');
                    setScreen('login');
                  }}
                  className="w-full rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 transition-colors"
                >
                  Back to Sign In
                </button>
              </div>
            </form>
          ) : (
            <div>
              {/* Login / Register Segmented Header */}
              <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50/70">
                <button
                  type="button"
                  onClick={() => {
                    setScreen('login');
                    setErrorMessage('');
                  }}
                  className={`py-3 text-xs font-semibold transition-colors ${
                    screen === 'login'
                      ? 'bg-white text-[#0F294A] border-b-2 border-[#0F294A]'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScreen('register');
                    setErrorMessage('');
                  }}
                  disabled={needsAdminSetup}
                  className={`py-3 text-xs font-semibold transition-colors ${
                    screen === 'register'
                      ? 'bg-white text-[#0F294A] border-b-2 border-[#0F294A]'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Request Access
                </button>
              </div>

              {screen === 'login' ? (
                <form onSubmit={handleLoginSubmit} className="p-7 space-y-5">
                  <div>
                    <h1 className="text-lg font-semibold text-[#0F294A]">Sign in to Workspace</h1>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Internal marketing portal for TJW Group team members.
                    </p>
                  </div>

                  {idleLogoutNotice && (
                    <div className="rounded-md border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
                      {idleLogoutNotice}
                    </div>
                  )}

                  {errorMessage && (
                    <div className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                      {errorMessage}
                    </div>
                  )}

                  <div className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">
                        Email Address
                      </label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        autoComplete="email"
                        placeholder="name@tjwang.com.my"
                        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D5B9B] focus:outline-none"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">
                        Password
                      </label>
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        autoComplete="current-password"
                        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
                        required
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex w-full items-center justify-center gap-2 rounded-md bg-[#0F294A] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#163A66] disabled:opacity-50 transition-colors"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    {submitting ? 'Signing In...' : 'Sign In'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleRegisterSubmit} className="p-7 space-y-5">
                  <div>
                    <h1 className="text-lg font-semibold text-[#0F294A]">Register Team Account</h1>
                    <p className="mt-0.5 text-xs text-slate-500">
                      New accounts require Administrator approval before accessing workspace data.
                    </p>
                  </div>

                  {errorMessage && (
                    <div className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                      {errorMessage}
                    </div>
                  )}

                  <div className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">
                        Full Name
                      </label>
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Nurin Aisyah"
                        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D5B9B] focus:outline-none"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">
                        Email Address
                      </label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        autoComplete="email"
                        placeholder="name@tjwang.com.my"
                        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D5B9B] focus:outline-none"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">
                        Password (min. 8 characters)
                      </label>
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        autoComplete="new-password"
                        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">
                        Confirm Password
                      </label>
                      <input
                        type="password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        autoComplete="new-password"
                        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1D5B9B] focus:outline-none"
                        required
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-md bg-[#0F294A] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#163A66] disabled:opacity-50 transition-colors"
                  >
                    {submitting ? 'Submitting Registration...' : 'Submit for Admin Approval'}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>

      <footer className="mt-8 text-center text-xs text-slate-400">
        TJW Group Internal Marketing Portal · tjwang.com.my
      </footer>
    </div>
  );
};
