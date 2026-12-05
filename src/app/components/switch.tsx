export default function Switch({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      disabled={disabled}
      className={`custom-switch ${checked ? 'checked' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span />
    </button>
  );
}
