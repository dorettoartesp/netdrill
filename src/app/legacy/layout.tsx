import type { ReactNode } from 'react';
import { requirePageSession } from '@/lib/learning/page-session';

/** Protects the transitional legacy screens with a signed session. */
export default function LegacyLayout({ children }: { children: ReactNode }) {
  requirePageSession();
  return children;
}
