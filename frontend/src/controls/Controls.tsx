import { Check, X } from "lucide-react";
import { useId, type ComponentProps } from "react";
import "./controls.css";

export function Button({
  variant = "primary",
  className = "",
  ...rest
}: { variant?: "primary" | "tonal" } & ComponentProps<"button">) {
  return <button type="button" className={`btn btn-${variant} label-lg ${className}`} {...rest} />;
}

export function CloseButton({
  label,
  className = "",
  ...rest
}: { label: string } & ComponentProps<"button">) {
  return (
    <button
      type="button"
      className={`hover-tint grid size-tap-target flex-none cursor-pointer place-items-center rounded-full border-0 bg-transparent text-on-surface ${className}`}
      aria-label={label}
      {...rest}
    >
      <X aria-hidden="true" />
    </button>
  );
}

// Single choice from a list. Native radios give grouping and arrow keys; the checked option shows a check mark and a 2px border, not colour alone.
export function Choice({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <fieldset className="@container m-0 min-w-0 border-0 p-0">
      <legend className="sr-only">{label}</legend>
      <div className="flex flex-wrap items-center gap-2">
        <span
          aria-hidden="true"
          className="label-md text-on-surface-variant uppercase @max-[360px]:basis-full"
        >
          {label}
        </span>
        {options.map((o) => (
          <label key={o.value} className="choice label-lg">
            <input
              className="absolute inset-0 m-0 cursor-[inherit] opacity-0"
              type="radio"
              name={id}
              value={o.value}
              checked={o.value === value}
              onChange={() => onChange(o.value)}
            />
            <Check aria-hidden size={16} strokeWidth={2.5} />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
