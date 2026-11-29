import { isValidSessionToken } from '../auth';

/** Checks a signed session and requires an explicit signing secret in production. */
export function hasLearningSession(token?: string): boolean {
  const secret = process.env.SESSION_SECRET;
  return Boolean(token && (process.env.NODE_ENV !== 'production' || secret?.trim()) && isValidSessionToken(token, secret));
}
