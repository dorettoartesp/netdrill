'use client';

import React, { useRef, useEffect } from 'react';
import { shouldSubmitTerminalInput } from '@/lib/validator';

interface TerminalPromptProps {
  isMultiLine: boolean;
  target: string;
  value: string;
  onChange: (val: string) => void;
  onSubmit: () => void;
  onExitTrigger: () => void;
  onExitBlindTest?: () => void;
  isBlindTest?: boolean;
  repetitionCount?: number;
  onOpenMan?: (cmd: string) => void;
  /** Called when the command field gains (true) or loses (false) focus. */
  onFocusChange?: (focused: boolean) => void;
}

/**
 * Terminal prompt component supporting single-line commands and multi-line snippets.
 * Ensures 100% keyboard ergonomics: Ctrl+Enter submits multi-line, Tab indents 4 spaces,
 * and an escape hatch restores reference in blind test mode.
 */
export function TerminalPrompt({
  isMultiLine,
  target,
  value,
  onChange,
  onSubmit,
  onExitTrigger,
  onExitBlindTest,
  isBlindTest = false,
  repetitionCount = 1,
  onOpenMan,
  onFocusChange,
}: TerminalPromptProps) {
  const singleLineRef = useRef<HTMLTextAreaElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (isMultiLine && textareaRef.current) {
      textareaRef.current.focus();
    } else if (!isMultiLine && singleLineRef.current) {
      singleLineRef.current.focus();
    }
  }, [isMultiLine, isBlindTest]);

  // Grow the single-line textarea with its wrapped content (CSS max-height caps it and enables scrolling)
  useEffect(() => {
    const el = singleLineRef.current;
    if (isMultiLine || !el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value, isMultiLine]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    // Escape hatch from blind test
    if (e.key === 'Escape' && isBlindTest && onExitBlindTest) {
      e.preventDefault();
      onExitBlindTest();
      return;
    }

    // Multi-line keyboard controls
    if (isMultiLine) {
      // Ctrl+Shift+Enter -> Blind test trigger
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.shiftKey) {
        e.preventDefault();
        onExitTrigger();
        return;
      }

      // Submit a standalone control command or explicitly validate the block.
      if (e.key === 'Enter' && shouldSubmitTerminalInput(value, isMultiLine, e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        onSubmit();
        return;
      }

      // Tab key -> Insert 4 spaces without losing focus
      if (e.key === 'Tab' && textareaRef.current) {
        e.preventDefault();
        const textarea = textareaRef.current;
        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        const indent = '    ';
        const nextVal = value.substring(0, start) + indent + value.substring(end);
        onChange(nextVal);
        requestAnimationFrame(() => {
          textarea.selectionStart = textarea.selectionEnd = start + indent.length;
        });
        return;
      }
      return;
    }

    // Single-line keyboard controls: Enter (with or without Shift) submits, since commands never span lines
    if (e.key === 'Enter') {
      e.preventDefault();
      const trimmed = value.trim();
      if (trimmed.startsWith(':man') && onOpenMan) {
        const cmd = trimmed.replace(/^:man\s*/, '') || target.split(' ')[0];
        onOpenMan(cmd);
        onChange('');
        return;
      }
      onSubmit();
    }
  };

  const lineCount = target.split('\n').length;
  const minHeightPx = Math.max(260, lineCount * 24 + 40);

  if (isMultiLine) {
    return (
      <div className="w-full space-y-4 font-mono">
        {/* Split view on desktop / stacked on mobile */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
          {/* Reference Snippet (Hidden or Replaced in Blind Test) */}
          <div
            style={{ '--ref-min-h': `${minHeightPx}px` } as React.CSSProperties}
            className={`lg:min-h-[var(--ref-min-h)] border rounded-lg p-4 flex flex-col justify-between transition-colors ${
              isBlindTest
                ? 'bg-[#0f111a] border-amber-500/40 border-dashed'
                : 'bg-[#12141c] border-gray-800'
            }`}
          >
            <div>
              <div className="flex justify-between items-center text-xs text-gray-400 mb-2 border-b border-gray-800/60 pb-2">
                <span>
                  {isBlindTest ? '// ANSWER HIDDEN' : `// REFERENCE ANSWER (${lineCount} lines)`}
                </span>
                <span className={isBlindTest ? 'text-amber-400 font-bold' : 'text-green-400'}>
                  {isBlindTest ? 'Blind test' : 'Exact syntax'}
                </span>
              </div>

              {isBlindTest ? (
                <div className="py-12 px-4 text-center space-y-3">
                  <div className="text-amber-400 font-bold text-sm tracking-wider">
                    BLIND TEST ACTIVE
                  </div>
                  <p className="text-xs text-gray-400">
                    The answer is hidden. Type the full block from memory.
                  </p>
                  {onExitBlindTest && (
                    <button
                      type="button"
                      onClick={onExitBlindTest}
                      className="text-xs bg-[#12151e] hover:bg-[#1a202c] border border-gray-700 text-gray-300 hover:text-white px-3 py-1.5 rounded transition cursor-pointer"
                    >
                      [ Esc ] Give up and show answer
                    </button>
                  )}
                </div>
              ) : (
                <pre className="text-[13px] md:text-sm text-green-300 font-mono leading-relaxed whitespace-pre-wrap break-all lg:whitespace-pre lg:break-normal lg:overflow-x-auto selection:bg-transparent">
                  {target}
                </pre>
              )}
            </div>

            <div className="text-[11px] text-gray-500 pt-2 border-t border-gray-800/60 flex justify-between">
              <span>{isBlindTest ? 'Type everything without looking' : 'Build muscle memory'}</span>
              <span>Indent with 4 spaces (Tab)</span>
            </div>
          </div>

          {/* User Typing Textarea */}
          <div
            style={{ '--ref-min-h': `${minHeightPx}px` } as React.CSSProperties}
            className="lg:min-h-[var(--ref-min-h)] bg-black border border-green-500/40 rounded-lg p-4 flex flex-col justify-between shadow-lg focus-within:border-green-400 transition"
          >
            <div>
              <div className="flex justify-between items-center text-xs text-gray-400 mb-2 border-b border-gray-800/60 pb-2">
                <span className="text-amber-400 font-semibold">
                  {isBlindTest
                    ? 'Recall test (no answer shown)'
                    : `[Attempt #${repetitionCount}] Type the code`}
                </span>
                <span className="text-gray-400 hidden sm:inline">
                  Validate: <kbd className="bg-gray-800 text-gray-200 px-1 py-0.5 rounded border border-gray-700">Ctrl+↵</kbd>
                </span>
              </div>

              <textarea
                ref={textareaRef}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                onKeyDown={handleKeyDown}
                onFocus={() => onFocusChange?.(true)}
                onBlur={() => onFocusChange?.(false)}
                placeholder={
                  isBlindTest
                    ? 'Type the full block from memory…'
                    : 'Type the reference line by line…'
                }
                rows={Math.max(6, lineCount)}
                className="w-full bg-transparent text-green-300 font-mono text-[16px] md:text-sm leading-relaxed border-none outline-none resize-none focus:ring-0 p-0 placeholder-gray-600"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                autoComplete="off"
              />
            </div>

            <div className="text-[11px] text-gray-500 pt-2 border-t border-gray-800/60 flex justify-between items-center">
              <span>Tab: 4 spaces</span>
              <span>Ctrl+↵ to validate</span>
            </div>
          </div>
        </div>

        {/* Action bar below split layout (desktop only: the mobile dock provides these actions) */}
        <div className="hidden lg:flex flex-wrap justify-between items-center text-xs text-gray-400 gap-2 pt-1">
          <div className="hidden sm:flex items-center gap-4">
            <span>
              <kbd className="bg-gray-800 px-1.5 py-0.5 rounded text-gray-200 border border-gray-700">Ctrl+↵</kbd> Validate block
            </span>
            <span>
              <kbd className="bg-gray-800 px-1.5 py-0.5 rounded text-gray-200 border border-gray-700">Tab</kbd> Indentar
            </span>
            {!isBlindTest && (
              <span>
                <kbd className="bg-gray-800 px-1.5 py-0.5 rounded text-gray-200 border border-gray-700">Ctrl+Shift+↵</kbd> or <kbd className="bg-gray-800 px-1.5 py-0.5 rounded text-gray-200 border border-gray-700">:done</kbd> + Enter: Blind test
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
            {!isBlindTest ? (
              <button
                type="button"
                onClick={onExitTrigger}
                className="text-amber-400 hover:text-amber-300 text-xs font-mono font-bold border border-amber-500/40 bg-amber-500/10 px-3 py-2 rounded transition flex items-center gap-1.5"
              >
                <span>Blind test (:done)</span>
              </button>
            ) : (
              onExitBlindTest && (
                <button
                  type="button"
                  onClick={onExitBlindTest}
                  className="text-xs bg-[#12151e] hover:bg-[#1a202c] border border-gray-700 text-gray-300 hover:text-white px-3 py-2 rounded transition font-mono"
                >
                  [ Esc ] Give up and show answer
                </button>
              )
            )}
            <button
              type="button"
              onClick={onSubmit}
              className="bg-green-600 hover:bg-green-500 active:bg-green-700 text-black font-bold px-5 py-2 rounded text-xs transition flex items-center justify-center gap-1.5 shadow active:scale-95"
            >
              <span>Validate block</span>
              <span className="text-[10px] bg-black/20 px-1.5 py-0.5 rounded font-normal">Ctrl+↵</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Single line command layout: auto-growing, word-wrapping textarea (Enter submits)
  return (
    <div className="w-full space-y-3 lg:space-y-4 font-mono">
      {!isBlindTest && (
        <div className="bg-[#12141c] border border-gray-800 rounded-lg px-4 py-3 lg:p-4 text-sm text-green-300">
          <div className="text-xs text-gray-400 mb-1">Reference answer:</div>
          <code className="block whitespace-pre-wrap break-all text-[15px] lg:text-sm leading-relaxed">{target}</code>
        </div>
      )}

      <div className="bg-black border border-green-500/40 rounded-lg px-4 py-3 lg:p-4 shadow-lg focus-within:border-green-400 transition">
        <div className="flex justify-between text-xs text-gray-400 mb-2">
          <label htmlFor="terminal-command" className="text-amber-400 font-semibold">
            {isBlindTest ? 'Recall test (no answer shown)' : `[Attempt #${repetitionCount}] Type the command`}
          </label>
          <span className="text-gray-400 hidden lg:inline">Press Enter or select Validate</span>
        </div>

        <div className="flex items-start text-green-300 text-base gap-2">
          <span className="text-green-500 font-bold leading-relaxed" aria-hidden="true">&gt;</span>
          <textarea
            id="terminal-command"
            ref={singleLineRef}
            rows={2}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
                onFocus={() => onFocusChange?.(true)}
                onBlur={() => onFocusChange?.(false)}
            placeholder={isBlindTest ? 'Type the command from memory…' : 'Type the command'}
            className="flex-1 min-w-0 max-h-[168px] bg-transparent border-none outline-none resize-none text-green-300 focus:ring-0 font-mono p-0 leading-relaxed whitespace-pre-wrap break-all"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            autoComplete="off"
            enterKeyHint="send"
          />
          <button
            type="button"
            onClick={onSubmit}
            className="hidden lg:flex bg-green-600 hover:bg-green-500 active:bg-green-700 text-black font-bold px-3.5 py-1.5 rounded text-xs items-center gap-1 shrink-0 transition select-none shadow active:scale-95"
          >
            <span>Validate</span>
            <span className="text-[10px] font-normal bg-black/20 px-1 py-0.5 rounded">↵</span>
          </button>
        </div>
      </div>

      <div className="hidden lg:flex flex-wrap justify-between items-center text-xs text-gray-400 gap-2 pt-1">
        <span>
          Press <kbd className="bg-gray-800 px-1 py-0.5 rounded text-gray-300">Enter</kbd> to validate, or type <kbd className="bg-gray-800 px-1 py-0.5 rounded text-gray-300">:done</kbd> for the blind test.
        </span>
        {!isBlindTest ? (
          <button
            type="button"
            onClick={onExitTrigger}
            className="text-amber-400 hover:text-amber-300 text-xs font-mono font-medium underline-offset-2 hover:underline transition"
          >
            Go to blind test (:done) →
          </button>
        ) : (
          onExitBlindTest && (
            <button
              type="button"
              onClick={onExitBlindTest}
              className="text-xs bg-[#12151e] hover:bg-[#1a202c] border border-gray-700 text-gray-300 hover:text-white px-3 py-1 rounded transition font-mono"
            >
              [ Esc ] Give up and show answer
            </button>
          )
        )}
      </div>
    </div>
  );
}
