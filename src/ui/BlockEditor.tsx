import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, Plus } from 'lucide-react';
import { registerBackHandler } from '../app/back.ts';
import { matchesShortcut } from '../app/shortcuts.ts';
import { useApp } from '../app/useApp.ts';
import { BLOCK_META, BLOCK_TYPES, cycleBlockType, isScriptBlock } from '../core/formats.ts';
import { blockPlaceholder, SHORTCUT_BLOCK_TYPES } from '../core/editor.ts';
import {
  SHORTCUTS,
  bindingFromEvent,
  formatShortcutLabel,
  hasModifier,
  resolveShortcuts,
  type ShortcutId,
} from '../core/shortcuts.ts';
import {
  addBlock,
  mergeBlockWithPrevious,
  removeBlock,
  setBlockType,
  updateBlockText,
} from '../core/project.ts';
import type { Block, BlockType, FormatId, Section } from '../core/types.ts';
import { AutoTextarea } from './AutoTextarea.tsx';

const GUTTER: Record<BlockType, string> = {
  paragraph: '¶',
  heading: 'H',
  quote: '“',
  verse: 'V',
  'scene-heading': 'SC',
  action: 'AC',
  character: 'CH',
  parenthetical: '()',
  dialogue: 'DL',
  transition: '→',
  act: 'ACT',
  caption: 'CAP',
  choice: '◇',
  sfx: '♪',
};

const NO_COALESCE = undefined;

type Caret = 'start' | 'end' | number;

interface PendingFocus {
  blockId: string;
  caret: Caret;
}

interface MenuState {
  blockId: string;
  left: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
}

export function BlockEditor({
  format,
  section,
  autoFocus = false,
}: {
  format: FormatId;
  section: Section;
  autoFocus?: boolean;
}) {
  const mutate = useApp((state) => state.mutate);
  const editorSize = useApp((state) => state.settings.editorSize);
  const shortcutOverrides = useApp((state) => state.settings.shortcuts);
  const shortcuts = useMemo(() => resolveShortcuts(shortcutOverrides), [shortcutOverrides]);
  const fieldsRef = useRef(new Map<string, HTMLTextAreaElement>());
  const pendingFocus = useRef<PendingFocus | null>(null);
  const [focusTick, setFocusTick] = useState(0);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const autoFocusDone = useRef(false);

  const requestFocus = useCallback((blockId: string, caret: Caret) => {
    pendingFocus.current = { blockId, caret };
    setFocusTick((tick) => tick + 1);
  }, []);

  const registerField = useCallback((blockId: string, element: HTMLTextAreaElement | null) => {
    if (element) fieldsRef.current.set(blockId, element);
    else fieldsRef.current.delete(blockId);
  }, []);

  // Focus the first block when a brand-new section opens.
  useEffect(() => {
    if (!autoFocus || autoFocusDone.current) return;
    const first = section.blocks[0];
    if (!first) return;
    autoFocusDone.current = true;
    pendingFocus.current = { blockId: first.id, caret: 'end' };
    setFocusTick((tick) => tick + 1);
  }, [autoFocus, section.blocks]);

  // Apply focus and caret requests after React has committed new blocks.
  useEffect(() => {
    const request = pendingFocus.current;
    if (!request) return;
    pendingFocus.current = null;
    const element = fieldsRef.current.get(request.blockId);
    if (!element) return;
    element.focus({ preventScroll: true });
    const length = element.value.length;
    const position =
      request.caret === 'end' ? length : request.caret === 'start' ? 0 : Math.min(request.caret, length);
    try {
      element.setSelectionRange(position, position);
    } catch {
      // Some browsers disallow selection changes on hidden fields.
    }
    element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [focusTick]);

  // Close the style menu on outside press or Escape.
  useEffect(() => {
    if (!menu) return;
    const unregister = registerBackHandler(() => {
      setMenu(null);
      return true;
    });
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (target?.closest('.type-menu')) return;
      setMenu(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (!matchesShortcut(event, 'cancel')) return;
      event.preventDefault();
      event.stopPropagation();
      setMenu(null);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      unregister();
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [menu]);

  const changeText = (blockId: string, text: string) => {
    mutate((draft) => {
      updateBlockText(draft, section.id, blockId, text);
    }, `text:${section.id}:${blockId}`);
  };

  const mergeOrRemoveAtStart = (event: { preventDefault: () => void }, block: Block, index: number) => {
    if (index <= 0) return;
    const previous = section.blocks[index - 1];
    if (block.text.length === 0) {
      event.preventDefault();
      mutate((draft) => {
        removeBlock(draft, section.id, block.id);
      });
      requestFocus(previous.id, 'end');
      return;
    }
    if (block.type !== previous.type && (isScriptBlock(block.type) || isScriptBlock(previous.type))) {
      return;
    }
    event.preventDefault();
    const caret = previous.text.length;
    mutate((draft) => {
      mergeBlockWithPrevious(draft, section.id, block.id);
    });
    requestFocus(previous.id, caret);
  };

  const handleKeyDown = (
    event: ReactKeyboardEvent<HTMLTextAreaElement>,
    block: Block,
    index: number,
  ) => {
    if (event.nativeEvent.isComposing) return;
    const element = event.currentTarget;
    const pressed = bindingFromEvent(event);

    if (!pressed) return;

    for (const type of SHORTCUT_BLOCK_TYPES) {
      if (pressed === shortcuts[`style-${type}` as ShortcutId]) {
        event.preventDefault();
        mutate((draft) => {
          setBlockType(draft, section.id, block.id, type);
        });
        return;
      }
    }

    if (pressed === shortcuts['line-break']) {
      event.preventDefault();
      const start = element.selectionStart ?? element.value.length;
      const end = element.selectionEnd ?? start;
      const nextText = `${element.value.slice(0, start)}\n${element.value.slice(end)}`;
      mutate((draft) => {
        updateBlockText(draft, section.id, block.id, nextText);
      }, NO_COALESCE);
      requestFocus(block.id, start + 1);
      return;
    }

    if (pressed === shortcuts['new-block']) {
      event.preventDefault();
      const start = element.selectionStart ?? element.value.length;
      const end = element.selectionEnd ?? start;
      const before = element.value.slice(0, start);
      const after = element.value.slice(end);
      let createdId: string | null = null;
      mutate((draft) => {
        if (before !== block.text) {
          updateBlockText(draft, section.id, block.id, before);
        }
        const added = addBlock(draft, section.id, block.id);
        if (after.length > 0) updateBlockText(draft, section.id, added.id, after);
        createdId = added.id;
      }, NO_COALESCE);
      if (createdId) requestFocus(createdId, 'start');
      return;
    }

    if (pressed === shortcuts['next-block-style'] || pressed === shortcuts['prev-block-style']) {
      event.preventDefault();
      const direction = pressed === shortcuts['next-block-style'] ? 1 : -1;
      const next = cycleBlockType(format, block.type, direction);
      mutate((draft) => {
        setBlockType(draft, section.id, block.id, next);
      });
      return;
    }

    if (pressed === shortcuts['move-block-up']) {
      const binding = shortcuts['move-block-up'];
      const atStart = element.selectionStart === 0 && element.selectionEnd === 0;
      if (hasModifier(binding) || atStart) {
        event.preventDefault();
        if (index > 0) requestFocus(section.blocks[index - 1].id, 'end');
        return;
      }
    }

    if (pressed === shortcuts['move-block-down']) {
      const binding = shortcuts['move-block-down'];
      const atEnd =
        element.selectionStart === element.value.length && element.selectionEnd === element.value.length;
      if (hasModifier(binding) || atEnd) {
        event.preventDefault();
        const next = section.blocks[index + 1];
        if (next) requestFocus(next.id, 'start');
        return;
      }
    }

    if (pressed === shortcuts['merge-block']) {
      if (element.selectionStart === 0 && element.selectionEnd === 0) {
        mergeOrRemoveAtStart(event, block, index);
      }
      return;
    }

    // Enter belongs to Start a new block / Line break. If both moved away, do
    // not leave a hidden native newline behind unless an app shortcut owns Enter.
    if (event.key === 'Enter') {
      const ownedByApp = SHORTCUTS.some(
        (definition) => definition.scope === 'app' && shortcuts[definition.id] === pressed,
      );
      if (!ownedByApp) event.preventDefault();
    }
  };

  // Soft keyboards sometimes skip keydown for Backspace on an empty field.
  const handleBeforeInput = (
    event: FormEvent<HTMLTextAreaElement>,
    block: Block,
    index: number,
  ) => {
    const native = event.nativeEvent as InputEvent;
    if (!native.inputType || !native.inputType.startsWith('delete')) return;
    const element = event.currentTarget;
    if (element.selectionStart !== 0 || element.selectionEnd !== 0) return;
    if (index <= 0) return;
    mergeOrRemoveAtStart(event, block, index);
  };

  const openMenu = (event: ReactMouseEvent<HTMLButtonElement>, blockId: string) => {
    event.stopPropagation();
    if (menu?.blockId === blockId) {
      setMenu(null);
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const width = 270;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const left = Math.min(Math.max(8, rect.left - 6), Math.max(8, viewportWidth - width - 8));
    const spaceBelow = viewportHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUp = spaceBelow < 360 && spaceAbove > spaceBelow;
    setMenu({
      blockId,
      left,
      ...(openUp
        ? { bottom: viewportHeight - rect.top + 6 }
        : { top: rect.bottom + 6 }),
      maxHeight: Math.max(200, Math.min(460, openUp ? spaceAbove : spaceBelow)),
    });
  };

  const applyType = (blockId: string, type: BlockType) => {
    const element = fieldsRef.current.get(blockId);
    const caret: Caret = element ? (element.selectionStart ?? element.value.length) : 'end';
    mutate((draft) => {
      setBlockType(draft, section.id, blockId, type);
    });
    setMenu(null);
    requestFocus(blockId, caret);
  };

  const addTrailingBlock = () => {
    const last = section.blocks[section.blocks.length - 1];
    let createdId: string | null = null;
    mutate((draft) => {
      const added = last ? addBlock(draft, section.id, last.id) : addBlock(draft, section.id);
      createdId = added.id;
    }, NO_COALESCE);
    if (createdId) requestFocus(createdId, 'start');
  };

  const menuBlock = menu ? section.blocks.find((block) => block.id === menu.blockId) : undefined;

  return (
    <div className="blocks">
      {section.blocks.map((block, index) => (
        <div
          key={block.id}
          className={`block block--${block.type}${block.text.length === 0 ? ' is-empty' : ''}`}
          data-block-id={block.id}
        >
          <button
            type="button"
            className="block-gutter"
            aria-label={`Block style: ${BLOCK_META[block.type].label}. Change style`}
            aria-haspopup="menu"
            aria-expanded={menu?.blockId === block.id}
            title={`${BLOCK_META[block.type].label} — change style`}
            onClick={(event) => openMenu(event, block.id)}
          >
            <span className="gutter-code">{GUTTER[block.type]}</span>
          </button>
          <AutoTextarea
            ref={(element) => registerField(block.id, element)}
            className="block-input"
            value={block.text}
            onChange={(event) => changeText(block.id, event.target.value)}
            onKeyDown={(event) => handleKeyDown(event, block, index)}
            onBeforeInput={(event) => handleBeforeInput(event, block, index)}
            placeholder={blockPlaceholder(block.type, format, index === 0)}
            aria-label={`${BLOCK_META[block.type].label}${index === 0 ? ' — first block' : ''}`}
            resizeKey={editorSize}
            spellCheck
            autoCapitalize="sentences"
            autoCorrect="on"
            enterKeyHint="enter"
          />
        </div>
      ))}

      <div className="block-add-row">
        <button type="button" className="add-block-btn" onClick={addTrailingBlock}>
          <Plus size={15} aria-hidden="true" />
          Add block
        </button>
        <span className="block-add-hint">
          <kbd>{formatShortcutLabel(shortcuts['new-block'])}</kbd> next block ·{' '}
          <kbd>{formatShortcutLabel(shortcuts['next-block-style'])}</kbd> restyle
        </span>
      </div>

      {menu && menuBlock
        ? createPortal(
            <div
              className="type-menu"
              role="menu"
              aria-label="Block style"
              style={{
                left: menu.left,
                ...(menu.top !== undefined ? { top: menu.top } : { bottom: menu.bottom }),
                maxHeight: menu.maxHeight,
              }}
            >
              {(['Prose', 'Script'] as const).map((group) => (
                <div key={group} className="type-menu-group">
                  <p className="type-menu-heading">{group}</p>
                  {BLOCK_TYPES.filter((type) => BLOCK_META[type].group === group).map((type) => {
                    const active = menuBlock.type === type;
                    const shortcutIndex = SHORTCUT_BLOCK_TYPES.indexOf(type);
                    const shortcutLabel =
                      shortcutIndex >= 0
                        ? formatShortcutLabel(shortcuts[`style-${type}` as ShortcutId])
                        : '';
                    return (
                      <button
                        key={type}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        className={`type-menu-item${active ? ' is-active' : ''}`}
                        onClick={() => applyType(menu.blockId, type)}
                      >
                        <span className="type-menu-code" aria-hidden="true">
                          {GUTTER[type]}
                        </span>
                        <span className="type-menu-copy">
                          <span className="type-menu-label">{BLOCK_META[type].label}</span>
                          <span className="type-menu-hint">{BLOCK_META[type].hint}</span>
                        </span>
                        {shortcutIndex >= 0 ? (
                          <kbd className="type-menu-kbd" title={shortcutLabel}>
                            {shortcutLabel}
                          </kbd>
                        ) : null}
                        {active ? <Check size={15} className="type-menu-check" aria-hidden="true" /> : null}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
