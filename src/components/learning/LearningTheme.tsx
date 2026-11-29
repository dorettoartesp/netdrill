'use client';

import React from 'react';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';

/** Applies a theme preference within the learning workspace. */
export function LearningTheme({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [theme, setTheme] = useState<'light' | 'dark'>('dark');
  useEffect(() => {
    const stored = localStorage.getItem('learning-theme');
    if (stored === 'light' || stored === 'dark') setTheme(stored);
  }, []);
  return <div className="learning-shell" data-theme={theme}>
    <a className="learning-skip" href="#learning-main">Skip to content</a>
    <header className="learning-header"><Link href="/">NetDrill</Link>
      <nav aria-label="Primary"><Link aria-current={pathname.startsWith('/learn') ? 'page' : undefined} href="/learn">Learn</Link>
        <Link aria-current={pathname.startsWith('/practice') ? 'page' : undefined} href="/practice">Practice</Link>
        <Link aria-current={pathname.startsWith("/review") ? "page" : undefined} href="/review">Review</Link>
        <Link aria-current={pathname.startsWith('/reference') ? 'page' : undefined} href="/reference">Reference</Link><Link aria-current={pathname === '/import' ? 'page' : undefined} href="/import">Import</Link></nav>
    <button className="learning-theme" type="button" onClick={() => {
      const next = theme === 'dark' ? 'light' : 'dark';
      setTheme(next);
      localStorage.setItem('learning-theme', next);
    }}>{theme === 'dark' ? 'Light theme' : 'Dark theme'}</button></header>
    {children}
  </div>;
}
