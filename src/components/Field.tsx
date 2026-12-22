export function Field({
  label,
  name,
  type = "text",
  error,
  defaultValue,
  autoComplete,
  placeholder,
  help,
  required = true,
}: {
  label: string;
  name: string;
  type?: string;
  error?: string;
  defaultValue?: string;
  autoComplete?: string;
  placeholder?: string;
  help?: string;
  required?: boolean;
}) {
  const id = `f-${name}`;
  return (
    <label className="st-field" htmlFor={id}>
      {label}
      <input
        id={id}
        name={name}
        type={type}
        className="st-input"
        defaultValue={defaultValue}
        autoComplete={autoComplete}
        placeholder={placeholder}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-err` : help ? `${id}-help` : undefined}
      />
      {help && !error ? <span id={`${id}-help`} className="st-help">{help}</span> : null}
      {error ? <span id={`${id}-err`} className="st-err" role="alert">{error}</span> : null}
    </label>
  );
}
