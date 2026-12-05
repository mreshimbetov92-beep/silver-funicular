import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

type Option = { value: string; label: string };
export default function Select({
  value,
  onChange,
  options,
  label,
  disabled = false,
}: {
  value: string;
  onChange: (value: string) => void;
  options: Option[];
  label: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [position, setPosition] = useState({ top: 0, left: 0, width: 0 });
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const id = useId();
  function close() {
    setOpen(false);
    trigger.current?.focus();
  }
  useEffect(() => {
    if (!open) {
      return;
    }
    function place() {
      const rect = trigger.current!.getBoundingClientRect();
      const height = Math.min(248, options.length * 42 + 12);
      setPosition({
        top:
          rect.bottom + height > window.innerHeight - 12
            ? Math.max(8, rect.top - height - 6)
            : rect.bottom + 6,
        left: Math.max(8, Math.min(rect.left, window.innerWidth - rect.width - 8)),
        width: rect.width,
      });
    }
    function outside(event: MouseEvent) {
      if (
        !trigger.current?.contains(event.target as Node) &&
        !list.current?.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }
    place();
    list.current?.focus();
    document.addEventListener('mousedown', outside);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      document.removeEventListener('mousedown', outside);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, options.length]);
  function key(event: React.KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === 'Tab') {
      close();
    } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setActive(
          Math.max(
            0,
            options.findIndex((option) => option.value === value),
          ),
        );
      } else {
        setActive(
          event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? options.length - 1
              : (active + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length,
        );
      }
    } else if ((event.key === 'Enter' || event.key === ' ') && open) {
      event.preventDefault();
      if (options[active]) {
        onChange(options[active].value);
      }
      close();
    }
  }
  return (
    <>
      <button
        ref={trigger}
        type="button"
        role="combobox"
        aria-label={label}
        aria-controls={id}
        aria-expanded={open}
        aria-haspopup="listbox"
        className={`custom-select ${open ? 'is-open' : ''}`}
        disabled={disabled || !options.length}
        onKeyDown={key}
        onClick={() => {
          setActive(
            Math.max(
              0,
              options.findIndex((option) => option.value === value),
            ),
          );
          setOpen(!open);
        }}
      >
        <span>{options.find((option) => option.value === value)?.label || 'Tanlang'}</span>
        <ChevronDown size={16} />
      </button>
      {open &&
        createPortal(
          <div
            id={id}
            ref={list}
            tabIndex={-1}
            role="listbox"
            aria-label={label}
            aria-activedescendant={`${id}-${active}`}
            className="select-popover"
            style={position}
            onKeyDown={key}
          >
            {options.map((option, index) => (
              <button
                key={option.value}
                id={`${id}-${index}`}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={value === option.value}
                className={index === active ? 'highlighted' : ''}
                onMouseEnter={() => setActive(index)}
                onClick={() => {
                  onChange(option.value);
                  close();
                }}
              >
                <span>{option.label}</span>
                {value === option.value && <Check size={15} />}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
