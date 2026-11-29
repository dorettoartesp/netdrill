import type { ReactNode } from 'react';
import { requirePageSession } from '@/lib/learning/page-session';

/** Protects the transitional legacy screens with a signed session. */
export default async function LegacyLayout({ children }: { children: ReactNode }) {
  await requirePageSession();
  return children;
}
