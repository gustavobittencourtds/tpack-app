import type { ComponentProps } from "react";
import { Input } from "./input";
import { Label } from "./label";

interface FormFieldProps extends ComponentProps<typeof Input> {
  label: string;
  name: string;
  error?: string;
  hint?: string;
}

export function FormField({ label, name, error, hint, ...inputProps }: FormFieldProps) {
  const descriptionId = error || hint ? `${name}-descricao` : undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Input
        id={name}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={descriptionId}
        {...inputProps}
      />
      {descriptionId && (
        <p id={descriptionId} className={error ? "text-danger text-sm" : "text-muted text-sm"}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}
