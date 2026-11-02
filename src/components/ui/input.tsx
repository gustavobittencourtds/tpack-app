import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "border-line-strong bg-surface placeholder:text-muted aria-invalid:border-danger min-h-12 w-full rounded-xl border px-3.5 text-base",
        className,
      )}
      {...props}
    />
  );
}
