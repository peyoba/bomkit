import type { ReactNode } from "react";

/** 独立工具共用的输入字段；样式沿用 BOMKit 现有的 e-field-label / e-input / e-input-unit。 */
export function NumberField({id, label, unit, value, onChange, placeholder}: {
  id: string;
  label: string;
  unit?: ReactNode;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  const input = <input className="e-input" id={id} type="text" inputMode="decimal" autoComplete="off" spellCheck={false}
    placeholder={placeholder} value={value} onChange={event => onChange(event.target.value)} />;
  return <div>
    <label className="e-field-label" htmlFor={id}>{label}</label>
    {unit === undefined ? input : <div className="e-input-unit">{input}<span aria-hidden="true">{unit}</span></div>}
  </div>;
}

export function SelectField({id, label, value, onChange, options}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly {value: string; label: string}[];
}) {
  return <div>
    <label className="e-field-label" htmlFor={id}>{label}</label>
    <select className="e-input" id={id} value={value} onChange={event => onChange(event.target.value)}>
      {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  </div>;
}
