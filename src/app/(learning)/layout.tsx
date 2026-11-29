import React from 'react';
import { requirePageSession } from '@/lib/learning/page-session';
import { LearningTheme } from '@/components/learning/LearningTheme';
import './learning.css';

/** Protects the learning pages and renders their common navigation. */
export default function LearningLayout({ children }: { children: React.ReactNode }) {
  requirePageSession();
  return <LearningTheme>
    <main id="learning-main">{children}</main>
  </LearningTheme>;
}
