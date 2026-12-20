import c from "./Connectors.module.css";

/** The on/off switch in a card's corner. */
export function Switch({ on, label, disabled, onChange, testId }: { on: boolean; label: string; disabled?: boolean; onChange: (next: boolean) => void; testId: string }) {
  return (
    <label className={c.switch}>
      <input type="checkbox" role="switch" checked={on} disabled={disabled} aria-label={label} onChange={(e) => onChange(e.target.checked)} data-testid={testId} />
    </label>
  );
}
