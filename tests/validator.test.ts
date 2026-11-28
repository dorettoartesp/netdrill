import { describe, it, expect } from 'vitest';
import { normalizeLine, compareBlock, isExitCommand, resolveTerminalSubmission, shouldSubmitTerminalInput } from '../src/lib/validator';

describe('Drill Validator', () => {
  it('should normalize single line trimming extra outer spaces', () => {
    expect(normalizeLine('  diagnose sys top 2 10  ')).toBe('diagnose sys top 2 10');
  });

  it('should validate single-line command ignoring edge whitespaces', () => {
    const res = compareBlock(['  diagnose sys top 2 10  '], 'diagnose sys top 2 10');
    expect(res.isMatch).toBe(true);
    expect(res.mismatchLine).toBeUndefined();
  });

  it('should validate FortiOS multi-line hierarchical block with varied indentation', () => {
    const target = `config system interface\n    edit port2\n        set ip 10.0.0.1 255.255.255.0\n    next\nend`;
    const input = [
      'config system interface',
      'edit port2',
      'set ip 10.0.0.1 255.255.255.0',
      'next',
      'end',
    ];
    const res = compareBlock(input, target);
    expect(res.isMatch).toBe(true);
  });

  it('should detect mismatch line when input diverges from target', () => {
    const target = `config system interface\n    edit port2\n    next\nend`;
    const input = [
      'config system interface',
      'edit port3', // error!
    ];
    const res = compareBlock(input, target);
    expect(res.isMatch).toBe(false);
    expect(res.mismatchLine).toBe(1);
  });

  it('should detect exit commands :done and pronto', () => {
    expect(isExitCommand(':done')).toBe(true);
    expect(isExitCommand('  :DONE ')).toBe(true);
    expect(isExitCommand('pronto')).toBe(true);
    expect(isExitCommand(':exit')).toBe(true);
    expect(isExitCommand('config firewall')).toBe(false);
  });
});

describe('Terminal submission', () => {
  const targets = [
    'ss -tulpn',
    'config system interface\n    edit port1\n    next\nend',
  ];

  it.each(targets)('routes :done to blind recall instead of validation for %s', (target) => {
    expect(resolveTerminalSubmission(':done', target)).toEqual({ kind: 'blind-test' });
    expect(resolveTerminalSubmission('  :DONE \n', target)).toEqual({ kind: 'blind-test' });
    expect(resolveTerminalSubmission(':done', target)).toEqual({ kind: 'blind-test' });
  });

  it.each(['pronto', ':exit', ':q', 'done'])('preserves the %s control alias on submission', (alias) => {
    expect(resolveTerminalSubmission(alias, targets[0])).toEqual({ kind: 'blind-test' });
  });

  it.each(targets)('validates ordinary answers without changing comparison rules for %s', (target) => {
    expect(resolveTerminalSubmission(target, target)).toEqual({
      kind: 'validation',
      result: { isMatch: true },
    });
    expect(resolveTerminalSubmission('wrong', target)).toMatchObject({
      kind: 'validation',
      result: { isMatch: false },
    });
  });

  it('does not intercept a control-like token embedded in a configuration block', () => {
    const target = 'echo start\n:done\necho finish';
    expect(resolveTerminalSubmission(target, target)).toMatchObject({
      kind: 'validation',
      result: { isMatch: true },
    });
  });

  it('submits a standalone :done with Enter in both terminal modes', () => {
    expect(shouldSubmitTerminalInput(':done', false, false)).toBe(true);
    expect(shouldSubmitTerminalInput(':done', true, false)).toBe(true);
    expect(shouldSubmitTerminalInput('  :DONE ', true, false)).toBe(true);
    expect(shouldSubmitTerminalInput(':done', true, true)).toBe(true);
  });

  it('preserves multiline editing and explicit block submission', () => {
    expect(shouldSubmitTerminalInput('config system interface', true, false)).toBe(false);
    expect(shouldSubmitTerminalInput('echo start\n:done', true, false)).toBe(false);
    expect(shouldSubmitTerminalInput('done', true, false)).toBe(false);
    expect(shouldSubmitTerminalInput('config system interface', true, true)).toBe(true);
    expect(shouldSubmitTerminalInput('ss -tulpn', false, false)).toBe(true);
  });
});
