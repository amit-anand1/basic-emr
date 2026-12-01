import { useId, useRef, useState } from 'react';
import { SPECIALTIES, SPECIALTY_INFO } from '../entities.js';

// Radio-group of specialty cards plus "Other…" with a free-text input.
// Value is a plain string (stored as organization.specialty).
export default function SpecialtyPicker({ value, onChange, label = 'Specialty' }) {
  const id = useId();
  const otherRef = useRef(null);
  const [otherMode, setOtherMode] = useState(!!value && !SPECIALTIES.includes(value));
  const otherActive = otherMode;
  const options = [
    ...SPECIALTIES.map((s) => ({ key: s, title: s, desc: SPECIALTY_INFO[s], checked: !otherMode && value === s, pick: () => { setOtherMode(false); onChange(s); } })),
    { key: '__other', title: 'Other…', desc: 'Enter a custom specialty', checked: otherActive, pick: () => { if (!otherMode) { setOtherMode(true); onChange(''); } setTimeout(() => otherRef.current?.focus(), 0); } },
  ];
  const checkedIdx = options.findIndex((o) => o.checked);

  function onKeyDown(e) {
    const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    if (!(e.key in keys)) return;
    e.preventDefault();
    const next = (Math.max(checkedIdx, 0) + keys[e.key] + options.length) % options.length;
    options[next].pick();
    e.currentTarget.querySelectorAll('[role=radio]')[next]?.focus();
  }

  return (
    <div className="field span-2">
      <label id={`${id}-l`}>{label}</label>
      <div className="specialty-grid" role="radiogroup" aria-labelledby={`${id}-l`} onKeyDown={onKeyDown}>
        {options.map((o, i) => (
          <button
            type="button" role="radio" key={o.key} aria-checked={o.checked}
            tabIndex={o.checked || (checkedIdx < 0 && i === 0) ? 0 : -1}
            className={`specialty-card${o.checked ? ' selected' : ''}`} onClick={o.pick}
          >
            <span className="sc-title">{o.title}</span>
            <span className="sc-desc">{o.desc}</span>
          </button>
        ))}
      </div>
      {otherActive && (
        <input
          ref={otherRef} className="specialty-other" aria-label="Custom specialty" placeholder="e.g. Dermatology"
          value={value} onChange={(e) => onChange(e.target.value)}
        />
      )}
    </div>
  );
}
