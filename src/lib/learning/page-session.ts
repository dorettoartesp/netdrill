import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { hasLearningSession } from './session-auth';

/** Redirects page requests without a valid signed NetDrill session. */
export function requirePageSession(): void {
  if (!hasLearningSession(cookies().get('netdrill_session')?.value)) redirect('/login');
}
