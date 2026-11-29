import { expect, it } from 'vitest';
import { practiceInputAction } from '@/components/learning/PracticeSession';

it('dispatches the exit command and preserves literal multiline input', () => {
  expect(practiceInputAction(' :done ')).toEqual({ type: 'finish-no-recall' });
  expect(practiceInputAction('ss -lt\nss -nt')).toEqual({ type: 'submit', response: { type: 'text', text: 'ss -lt\nss -nt' } });
  expect(practiceInputAction('   ')).toBeUndefined();
});
