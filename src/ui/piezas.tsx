import type { ReactNode } from 'react';

export function Cab({ children }: { children: ReactNode }) {
  return (
    <h2 className="cab">
      <i aria-hidden="true" />
      {children}
    </h2>
  );
}

export function Regla({ label, value, min, max, step, onChange, format }: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  format: (v: number) => string;
}) {
  return (
    <label className="regla">
      <span>{label}</span>
      <output>{format(value)}</output>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ ['--p' as string]: `${((value - min) / (max - min)) * 100}%` }}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </label>
  );
}

export function Opciones<T extends string>({ label, value, options, onChange, n = options.length }: {
  label: string;
  value: T;
  options: { value: T; label: string; icon?: ReactNode }[];
  onChange: (v: T) => void;
  n?: number;
}) {
  return (
    <div className="pareja" role="group" aria-label={label} style={{ ['--n' as string]: n }}>
      {options.map((o) => (
        <button key={o.value} type="button" className="cut op" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Interruptor({ label, note, checked, onChange }: { label: string; note?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div>
      <div className="cut fx solo" data-on={checked ? 1 : 0}>
        <span className="n">
          <b>{label}</b>
        </span>
        <button type="button" className="sw" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} />
      </div>
      {note && <p className="nota">{note}</p>}
    </div>
  );
}
