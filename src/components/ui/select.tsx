import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Select({ className, ...props }: ComponentProps<"select">) {
  return (
    <select
      className={cn(
        "border-line-strong bg-surface aria-invalid:border-danger min-h-12 w-full rounded-xl border px-3 text-base",
        className,
      )}
      {...props}
    />
  );
}
