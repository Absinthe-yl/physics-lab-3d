import React from 'react';

interface FloatingCardProps {
  className?: string;
  children: React.ReactNode;
}

export const FloatingCard: React.FC<FloatingCardProps> = ({
  className = '',
  children,
}) => (
  <aside
    className={`pointer-events-auto flex max-h-[calc(100vh-88px)] flex-col rounded-2xl border border-slate-200/80 bg-white/88 p-5 shadow-[0_8px_32px_rgba(15,23,42,0.07)] backdrop-blur-xl ${className}`}
  >
    {children}
  </aside>
);
