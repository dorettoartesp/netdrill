import { expect, it } from 'vitest';
import { canConfirmImport, requiresNewImportPreview } from '@/components/learning/PackImport';

it('binds confirmation to the previewed payload', () => {
  expect(canConfirmImport('A', 'A', false)).toBe(true);
  expect(canConfirmImport('A', 'B', false)).toBe(false);
  expect(canConfirmImport('A', 'A', true)).toBe(false);
});

it('requires a new preview after a definitive rejection', () => {
  expect(requiresNewImportPreview(400)).toBe(true);
  expect(requiresNewImportPreview(413)).toBe(true);
});

it('keeps the preview valid after retryable failures', () => {
  for (const status of [408, 429, 500, 503]) expect(requiresNewImportPreview(status)).toBe(false);
});
