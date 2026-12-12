/**
 * Reorderable list: Harris's dragon-drop (keyboard + screen reader drag-and-drop, with dragula for
 * the mouse) plus single-pointer Move up / Move down buttons for WCAG 2.5.7 and Alt+↑/↓ shortcuts.
 *
 * Dragon-drop moves DOM nodes itself, which React doesn't know about. So when a drop finishes we read
 * the new order from data-id attributes, remount the list from state (new `key`), and put focus back.
 */
import DragonDrop from 'drag-on-drop';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

interface Props<T extends { id: string }> {
  items: T[];
  onChange: (items: T[]) => void;
  /** Short spoken name for an item, e.g. "1 tbsp yellow mustard" */
  itemLabel: (item: T, index: number) => string;
  /** What the list holds, e.g. "ingredients" */
  noun: string;
  announce: (msg: string) => void;
  renderItem: (item: T, index: number, controls: ReactNode) => ReactNode;
  className?: string;
}

type Focus = { id: string; target: 'handle' | 'up' | 'down' } | null;

export function DragonList<T extends { id: string }>({ items, onChange, itemLabel, noun, announce, renderItem, className }: Props<T>) {
  const listRef = useRef<HTMLOListElement>(null);
  const [version, setVersion] = useState(0);
  const [focus, setFocus] = useState<Focus>(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const labelRef = useRef(itemLabel);
  labelRef.current = itemLabel;

  const ids = items.map((i) => i.id).join('|');

  useEffect(() => {
    const el = listRef.current;
    if (!el || items.length < 2) return;
    const labelOf = (li: Element) => {
      const idx = itemsRef.current.findIndex((i) => i.id === (li as HTMLElement).dataset.id);
      return idx >= 0 ? labelRef.current(itemsRef.current[idx], idx) : 'Item';
    };
    const position = (li: Element, all: Element[]) => `${all.indexOf(li) + 1} of ${all.length}`;
    const dragon = new DragonDrop(el, {
      item: ':scope > li',
      handle: '.dragon-handle',
      activeClass: 'dragon-active',
      inactiveClass: 'dragon-inactive',
      announcement: {
        grabbed: (li: Element, all: Element[]) =>
          `${labelOf(li)} grabbed, position ${position(li, all)}. Use the arrow keys to move it, Space to drop, Escape to cancel.`,
        dropped: (li: Element, all: Element[]) => `${labelOf(li)} dropped at position ${position(li, all)}.`,
        reorder: (li: Element, all: Element[]) => `${labelOf(li)} moved to position ${position(li, all)}.`,
        cancel: () => 'Reorder cancelled.',
      },
    });

    const sync = (droppedLi?: Element) =>
      // Defer: on Escape, dragon-drop emits "dropped" *before* restoring the original order.
      window.setTimeout(() => {
        const order = [...el.querySelectorAll<HTMLElement>(':scope > li')].map((li) => li.dataset.id!);
        const current = itemsRef.current;
        if (order.join('|') === current.map((i) => i.id).join('|')) return;
        const byId = new Map(current.map((i) => [i.id, i]));
        const next = order.map((id) => byId.get(id)).filter((x): x is T => !!x);
        if (next.length !== current.length) return;
        const id = (droppedLi as HTMLElement | undefined)?.dataset.id;
        setFocus(id && document.activeElement?.closest('.dragon-handle') ? { id, target: 'handle' } : null);
        setVersion((v) => v + 1); // remount: React's DOM no longer matches
        onChange(next);
      }, 0);

    dragon.on('dropped', (_c: Element, li: Element) => sync(li));
    dragon.on('cancel', () => sync());
    return () => {
      dragon.dragula?.destroy();
      dragon.liveRegion?.region?.remove?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, ids]);

  useLayoutEffect(() => {
    if (!focus) return;
    const li = listRef.current?.querySelector<HTMLElement>(`:scope > li[data-id="${CSS.escape(focus.id)}"]`);
    const sel = focus.target === 'handle' ? '.dragon-handle' : `[data-move="${focus.target}"]`;
    li?.querySelector<HTMLElement>(sel)?.focus();
    setFocus(null);
  }, [focus, version, ids]);

  const move = (index: number, delta: -1 | 1, via: 'up' | 'down') => {
    const to = index + delta;
    if (to < 0 || to >= items.length) return;
    const next = [...items];
    const [it] = next.splice(index, 1);
    next.splice(to, 0, it);
    onChange(next);
    // Keep focus on the same button; if it's now at an end, it stays focusable (aria-disabled).
    setFocus({ id: it.id, target: via });
    announce(`${itemLabel(it, index)} moved to position ${to + 1} of ${items.length}.`);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLLIElement>, index: number) => {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    if ((e.target as HTMLElement).tagName === 'TEXTAREA') return;
    e.preventDefault();
    const delta = e.key === 'ArrowUp' ? -1 : 1;
    const to = index + delta;
    if (to < 0 || to >= items.length) return;
    const next = [...items];
    const [it] = next.splice(index, 1);
    next.splice(to, 0, it);
    onChange(next);
    announce(`${itemLabel(it, index)} moved to position ${to + 1} of ${items.length}.`);
    const active = document.activeElement as HTMLElement | null;
    const moveBtn = active?.closest<HTMLElement>('[data-move]');
    if (active?.closest('.dragon-handle')) setFocus({ id: it.id, target: 'handle' });
    else if (moveBtn) setFocus({ id: it.id, target: moveBtn.dataset.move as 'up' | 'down' });
    else if (active?.id) {
      const activeId = active.id;
      requestAnimationFrame(() => document.getElementById(activeId)?.focus());
    }
  };

  const iconBtn =
    'grid size-11 place-items-center rounded-control border-2 border-border bg-raised text-ink hover:border-ink aria-disabled:cursor-not-allowed aria-disabled:text-muted aria-disabled:hover:border-border';

  return (
    <ol ref={listRef} key={version} role="list" className={className} aria-label={`${noun[0].toUpperCase()}${noun.slice(1)}`}>
      {items.map((item, index) => {
        const label = itemLabel(item, index);
        const controls = (
          <div className="flex shrink-0 gap-1.5">
            {items.length > 1 && (
              <button type="button" className={`dragon-handle ${iconBtn} cursor-grab`} aria-label={`Reorder ${label}`} title="Drag, or press Space then use arrow keys">
                <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
                  {[6, 12, 18].flatMap((y) => [9, 15].map((x) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.8" />))}
                </svg>
              </button>
            )}
            <button
              type="button"
              data-move="up"
              className={iconBtn}
              aria-label={`Move ${label} up`}
              aria-disabled={index === 0}
              onClick={() => move(index, -1, 'up')}
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <path d="M12 19V5M5 12l7-7 7 7" />
              </svg>
            </button>
            <button
              type="button"
              data-move="down"
              className={iconBtn}
              aria-label={`Move ${label} down`}
              aria-disabled={index === items.length - 1}
              onClick={() => move(index, 1, 'down')}
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <path d="M12 5v14M5 12l7 7 7-7" />
              </svg>
            </button>
          </div>
        );
        return (
          <li key={item.id} data-id={item.id} onKeyDown={(e) => onKeyDown(e, index)}>
            {renderItem(item, index, controls)}
          </li>
        );
      })}
    </ol>
  );
}
