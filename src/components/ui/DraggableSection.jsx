import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

/**
 * Wraps a single sortable item. Renders the supplied children inside a
 * positioned div and exposes a `<DragHandle>` slot via the render-prop
 * pattern so callers can place the handle where it fits their card chrome.
 *
 * Children may be either a render function `(props) => ReactNode` receiving
 * `{ dragHandleProps, isDragging }`, or a plain ReactNode (in which case
 * the whole card becomes the drag handle — useful for very small items).
 */
export function SortableItem({ id, children, className = '' }) {
  const { t } = useTranslation('common');
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.95 : 1,
    zIndex: isDragging ? 50 : 'auto',
    boxShadow: isDragging ? '0 8px 24px rgba(15, 23, 42, 0.18)' : undefined,
    willChange: 'transform',
  };

  const dragHandleProps = {
    ref: setActivatorNodeRef,
    ...attributes,
    ...listeners,
    'aria-label': t('ui.dragToReorderItem', { id }),
  };

  const renderProps = { dragHandleProps, isDragging };

  return (
    <div ref={setNodeRef} style={style} className={`group/sortable relative ${className}`}>
      {typeof children === 'function' ? children(renderProps) : children}
    </div>
  );
}

/**
 * The grab-cursor drag handle. Hidden by default; visible on hover of the
 * enclosing `.group/sortable` (provided by SortableItem). Pass through any
 * dragHandleProps from the SortableItem render prop.
 */
export function DragHandle({ dragHandleProps, className = '' }) {
  const { t } = useTranslation('common');
  return (
    <button
      type="button"
      {...dragHandleProps}
      className={`
        inline-flex h-6 w-6 items-center justify-center rounded
        text-slate-400 opacity-0 transition-opacity duration-150
        cursor-grab active:cursor-grabbing
        hover:bg-primary-50 hover:text-primary-700
        focus:opacity-100 focus:outline-none focus:ring-1 focus:ring-primary-300
        group-hover/sortable:opacity-100
        ${className}
      `}
      title={t('ui.dragToReorder')}
    >
      <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="currentColor">
        <circle cx="5" cy="3" r="1.4" />
        <circle cx="5" cy="8" r="1.4" />
        <circle cx="5" cy="13" r="1.4" />
        <circle cx="11" cy="3" r="1.4" />
        <circle cx="11" cy="8" r="1.4" />
        <circle cx="11" cy="13" r="1.4" />
      </svg>
    </button>
  );
}

/**
 * The DnD context + sortable container. Controls one column's order.
 * Pass an `order` array of stable ids and a `renderItem(id) => ReactNode`
 * that uses SortableItem to wrap the rendered section.
 */
export function DraggableColumn({ order, onReorder, children, className = '' }) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragEnd = (event) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = order.indexOf(active.id);
    const newIndex = order.indexOf(over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    onReorder(arrayMove(order, oldIndex, newIndex));
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={order} strategy={verticalListSortingStrategy}>
        <div className={`space-y-4 ${className}`}>
          {children}
        </div>
      </SortableContext>
    </DndContext>
  );
}

/**
 * Shared collapsible card section used by the detail pages (Contact, etc.).
 * Persists its open/closed state in localStorage when `storageKey` is given.
 *
 * Props (all additive / backward-compatible):
 *   - title, count, children, className, defaultOpen, storageKey, dragHandle
 *   - action: a node rendered at the far right of the header (e.g. an "+ Add"
 *     link or an "Actions ▾" KebabMenu).
 *   - gear: an optional node (e.g. a gear icon button) rendered just before the
 *     `action` slot. Defaults to nothing, so existing callers are unaffected.
 */
export function CollapsibleSection({
  title,
  count,
  action,
  gear,
  dragHandle,
  defaultOpen = true,
  storageKey,
  children,
  className = '',
}) {
  const [open, setOpen] = useState(() => {
    if (!storageKey) return defaultOpen;
    try {
      const v = localStorage.getItem(`nexcrm_collapse_${storageKey}`);
      return v == null ? defaultOpen : v === '1';
    } catch {
      return defaultOpen;
    }
  });
  const toggle = () => {
    setOpen((o) => {
      const next = !o;
      if (storageKey) {
        try { localStorage.setItem(`nexcrm_collapse_${storageKey}`, next ? '1' : '0'); } catch { /* ignore */ }
      }
      return next;
    });
  };
  return (
    <div className={`bg-white rounded-lg border border-slate-200 ${className}`}>
      <div className="flex items-center justify-between gap-1 px-2 py-3">
        <div className="flex items-center gap-1 flex-1 min-w-0">
          {dragHandle}
          <button onClick={toggle} className="flex flex-1 items-center gap-2 text-start min-w-0">
            <svg className={`h-3.5 w-3.5 text-slate-400 transition-transform shrink-0 ${open ? 'rotate-0' : '-rotate-90'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.25}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
            <span className="text-sm font-semibold text-slate-800 truncate">
              {title}
              {count != null && <span className="ms-1 text-slate-500">({count})</span>}
            </span>
          </button>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {gear}
          {action}
        </div>
      </div>
      {open && <div className="px-4 pb-4 pt-1">{children}</div>}
    </div>
  );
}
