import React from 'react';

interface TjwLogoProps {
  compact?: boolean;
}

export const TjwLogo: React.FC<TjwLogoProps> = ({ compact = false }) => {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#0F294A] text-white font-semibold tracking-tight text-xs"
        style={{ fontFamily: 'var(--font-display)' }}
        aria-hidden="true"
      >
        TJW
      </div>
      {!compact && (
        <div className="min-w-0">
          <div
            className="text-[15px] font-semibold tracking-tight text-[#0F294A] leading-tight whitespace-nowrap"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            TJW Marketing Hub
          </div>
          <div className="text-[11px] text-slate-500 leading-tight whitespace-nowrap">
            tjwang.com.my
          </div>
        </div>
      )}
    </div>
  );
};
