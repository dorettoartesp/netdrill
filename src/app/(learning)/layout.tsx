import React from 'react';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { hasLearningSession } from '@/lib/learning/session-auth';
import { LearningTheme } from '@/components/learning/LearningTheme';
import './learning.css';

/** Protects the learning pages and renders their common navigation. */
export default function LearningLayout({ children }: { children: React.ReactNode }) {
  if (!hasLearningSession(cookies().get('netdrill_session')?.value)) redirect('/login');
  return <LearningTheme>
    <main id="learning-main">{children}</main>
  </LearningTheme>;
}
