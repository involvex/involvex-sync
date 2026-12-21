type ToggleSwitchProps = {
  checked: boolean;
  disabled?: boolean;
  label: string;
  description?: string;
  onChange: (next: boolean) => void;
};

/** Material 3 pill toggle switch (`role="switch"`). */
export function ToggleSwitch({
  checked,
  disabled,
  label,
  description,
  onChange,
}: ToggleSwitchProps) {
  return (
    <div className="setting-row">
      <div className="setting-copy">
        <span className="setting-label">{label}</span>
        {description ? (
          <span className="setting-desc">{description}</span>
        ) : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        className={`toggle-switch${checked ? " on" : ""}`}
        onClick={() => onChange(!checked)}
      >
        <span className="toggle-knob" />
      </button>
    </div>
  );
}
