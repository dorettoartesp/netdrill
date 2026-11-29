import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { hasLearningSession } from './session-auth';

/** Redirects page requests without a valid signed NetDrill session. */
export async function requirePageSession(): Promise<void> {
  if (!hasLearningSession((await cookies()).get('netdrill_session')?.value)) redirect('/login');
}
