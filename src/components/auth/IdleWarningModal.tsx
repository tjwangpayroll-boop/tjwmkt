import React from 'react';
import { Clock, LogOut } from 'lucide-react';

interface IdleWarningModalProps {
  isOpen: boolean;
  secondsRemaining: number;
  onStayLoggedIn: () => void;
  onLogoutNow: () => void;
}

export const IdleWarningModal: React.FC<IdleWarningModalProps> = ({
  isOpen,
  secondsRemaining,
  onStayLoggedIn,
  onLogoutNow,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="idle-warning-title"
    >
      <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white shadow-xl">
        <div className="p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-amber-50 border border-amber-200 text-amber-700">
              <Clock className="h-5 w-5" />
            </div>
            <div>
              <h2 id="idle-warning-title" className="text-base font-semibold text-[#0F294A]">
                Session Timeout Warning
              </h2>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                For security, you will be automatically signed out after 10 minutes of inactivity.
              </p>
            </div>
          </div>

          <div className="rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-center">
            <div className="text-xs text-slate-500">Automatic sign-out in</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-[#0F294A] tabular-nums">
              {secondsRemaining}s
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onLogoutNow}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out Now
            </button>
            <button
              type="button"
              onClick={onStayLoggedIn}
              className="rounded-md bg-[#0F294A] px-4 py-2 text-xs font-medium text-white hover:bg-[#163A66] transition-colors"
            >
              Stay Logged In
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
