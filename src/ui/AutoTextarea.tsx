import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { createPortal } from 'react-dom';
import { registerBackHandler } from '../app/back.ts';
import { appStore } from '../app/appStore.ts';
import { matchesShortcut } from '../app/shortcuts.ts';
import { ignoreWord, isIgnoredWord, registerSpellSuggest } from '../app/spell.ts';
import {
  findMisspelled,
  replaceWordAt,
  wordAtCaret,
  type WordRange,
} from '../core/spellcheck.ts';
import { useSpellcheck } from './useSpellcheck.ts';

type AutoTextareaProps = Omit<ComponentProps<'textarea'>, 'rows'> & {
  ref?: Ref<HTMLTextAreaElement>;
  /** Change this (for example editor text size) to re-measure wrapping. */
  resizeKey?: string | number;
};

interface PopoverState {
  word: WordRange;
  suggestions: string[];
  left: number;
  top: number;
  width: number;
}

const POPOVER_WIDTH = 220;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

/**
 * A borderless textarea that grows with its content. Used for every writing
 * surface in the editor and story tools so blocks never clip or scroll
 * internally. When spell check is on, a mirrored layer draws wavy underlines
 * and tapping a flagged word opens replacement suggestions.
 */
export function AutoTextarea({
  ref,
  value,
  className,
  resizeKey,
  onChange,
  onClick,
  ...rest
}: AutoTextareaProps) {
  const innerRef = useRef<HTMLTextAreaElement | null>(null);
  const mirrorRef = useRef<HTMLDivElement | null>(null);
  const pendingCaret = useRef<number | null>(null);
  const openFromCaretRef = useRef<(element: HTMLTextAreaElement) => boolean>(() => false);
  const [popover, setPopover] = useState<PopoverState | null>(null);
  const spell = useSpellcheck();

  const text = typeof value === 'string' ? value : '';

  const flagged = useMemo(() => {
    if (!spell) return [];
    return findMisspelled(text, spell.checker).filter((range) => !isIgnoredWord(range.word));
  }, [spell, text]);

  const mirrorContent = useMemo(() => {
    if (flagged.length === 0) return null;
    const parts: ReactNode[] = [];
    let cursor = 0;
    for (const range of flagged) {
      if (range.start > cursor) parts.push(text.slice(cursor, range.start));
      parts.push(
        <mark
          key={`spell-${range.start}-${range.end}`}
          className="spell-mark"
          data-spell-start={range.start}
          data-spell-end={range.end}
        >
          {text.slice(range.start, range.end)}
        </mark>,
      );
      cursor = range.end;
    }
    if (cursor < text.length) parts.push(text.slice(cursor));
    return parts;
  }, [flagged, text]);

  const setRef = useCallback(
    (element: HTMLTextAreaElement | null) => {
      innerRef.current = element;
      if (typeof ref === 'function') ref(element);
      else if (ref) (ref as { current: HTMLTextAreaElement | null }).current = element;
    },
    [ref],
  );

  const resize = useCallback(() => {
    const element = innerRef.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${element.scrollHeight}px`;
  }, []);

  useLayoutEffect(() => {
    resize();
  }, [value, resizeKey, resize]);

  useLayoutEffect(() => {
    const element = innerRef.current;
    if (!element || pendingCaret.current === null) return;
    const caret = pendingCaret.current;
    pendingCaret.current = null;
    element.focus();
    element.setSelectionRange(caret, caret);
  }, [value]);

  useEffect(() => {
    const element = innerRef.current;
    if (!element) return;
    let lastWidth = element.clientWidth;
    const observer = new ResizeObserver(() => {
      const width = element.clientWidth;
      if (Math.abs(width - lastWidth) > 0.5) {
        lastWidth = width;
        resize();
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [resize]);

  // Any text or spell-state change invalidates an open popover's offsets.
  useEffect(() => {
    setPopover(null);
  }, [text, spell]);

  useEffect(() => {
    if (!spell) setPopover(null);
  }, [spell]);

  useEffect(() => {
    if (!popover) return;
    const unregisterBack = registerBackHandler(() => {
      setPopover(null);
      return true;
    });
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (target?.closest('.spell-popover')) return;
      if (target === innerRef.current) return;
      setPopover(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (!matchesShortcut(event, 'cancel')) return;
      event.preventDefault();
      event.stopPropagation();
      setPopover(null);
    };
    const onScroll = () => setPopover(null);
    const onResize = () => setPopover(null);
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      unregisterBack();
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [popover]);

  const openFromCaret = (element: HTMLTextAreaElement): boolean => {
    if (!spell || flagged.length === 0) {
      setPopover(null);
      return false;
    }
    const caret = element.selectionStart ?? 0;
    const word = wordAtCaret(flagged, caret);
    if (!word) {
      setPopover(null);
      return false;
    }
    const suggestions = spell.checker.suggest(word.word).slice(0, 5);
    const mark = mirrorRef.current?.querySelector<HTMLElement>(
      `[data-spell-start="${word.start}"]`,
    );
    const rect = mark?.getBoundingClientRect();
    const viewportWidth = window.innerWidth || 384;
    const viewportHeight = window.innerHeight || 690;
    const width = Math.min(POPOVER_WIDTH, Math.max(160, viewportWidth - 16));
    const estimatedHeight = 60 + 44 * Math.max(1, suggestions.length) + 100;
    let left = rect ? rect.left : 12;
    let top = rect ? rect.bottom + 6 : 64;
    left = clamp(left, 8, viewportWidth - width - 8);
    if (rect && rect.bottom + estimatedHeight > viewportHeight - 8) {
      top = Math.max(8, rect.top - estimatedHeight - 6);
    }
    setPopover({ word, suggestions, left, top, width });
    return true;
  };

  openFromCaretRef.current = openFromCaret;

  useEffect(
    () =>
      registerSpellSuggest(() => {
        const element = innerRef.current;
        if (!element || document.activeElement !== element) return false;
        return openFromCaretRef.current(element);
      }),
    [],
  );

  const applySuggestion = (suggestion: string) => {
    if (!popover) return;
    const element = innerRef.current;
    if (!element) return;
    const current = element.value;
    const { text: nextText, caret } = replaceWordAt(current, popover.word, suggestion);
    pendingCaret.current = caret;
    setPopover(null);
    const setter = Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      'value',
    )?.set;
    setter?.call(element, nextText);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  };

  const addToDictionary = (word: string) => {
    const state = appStore.getState();
    const lower = word.toLowerCase();
    const already = state.settings.customWords.some((item) => item.toLowerCase() === lower);
    if (!already) {
      state.setSettings({ customWords: [...state.settings.customWords, word] });
    }
    state.pushToast(`Added “${word}” to the dictionary.`, 'success');
    setPopover(null);
  };

  return (
    <div className="auto-textarea-wrap">
      {spell && mirrorContent ? (
        <div
          ref={mirrorRef}
          className={`auto-textarea auto-textarea-mirror${className ? ` ${className}` : ''}`}
          aria-hidden="true"
        >
          {mirrorContent}
        </div>
      ) : null}
      <textarea
        {...rest}
        ref={setRef}
        value={value}
        rows={1}
        className={`auto-textarea${className ? ` ${className}` : ''}`}
        spellCheck={spell ? false : rest.spellCheck}
        onChange={(event) => {
          setPopover(null);
          onChange?.(event);
        }}
        onClick={(event: ReactMouseEvent<HTMLTextAreaElement>) => {
          onClick?.(event);
          openFromCaret(event.currentTarget);
        }}
      />
      {popover && spell
        ? createPortal(
            <div
              className="spell-popover"
              role="dialog"
              aria-label={`Spelling suggestions for ${popover.word.word}`}
              style={{ left: popover.left, top: popover.top, width: popover.width }}
            >
              <div className="spell-popover-head">
                <span className="spell-word">{popover.word.word}</span>
                <span className="spell-popover-label">Suggestions</span>
              </div>
              <div className="spell-suggestions">
                {popover.suggestions.length > 0 ? (
                  popover.suggestions.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      className="spell-suggestion"
                      onClick={() => applySuggestion(suggestion)}
                    >
                      {suggestion}
                    </button>
                  ))
                ) : (
                  <p className="spell-empty">No suggestions</p>
                )}
              </div>
              <div className="spell-actions">
                <button
                  type="button"
                  className="spell-action"
                  onClick={() => addToDictionary(popover.word.word)}
                >
                  Add to dictionary
                </button>
                <button
                  type="button"
                  className="spell-action"
                  onClick={() => {
                    ignoreWord(popover.word.word);
                    setPopover(null);
                  }}
                >
                  Ignore
                </button>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
