import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-primary text-on-primary hover:bg-primary-hover",
        outline: "border-line-strong bg-surface text-ink hover:bg-primary-soft border",
        onBrand: "text-brand hover:bg-brand-muted bg-white",
        onBrandOutline: "border-brand-accent border text-white hover:bg-white/10",
        destructive: "bg-danger text-white hover:bg-[#8f1216]",
        ghost: "hover:bg-primary-soft",
      },
      size: {
        default: "min-h-11 px-5 text-sm",
        lg: "min-h-13 px-7 text-base",
      },
    },
    defaultVariants: { variant: "primary", size: "default" },
  },
);

export function Button({
  className,
  variant,
  size,
  type = "button",
  ...props
}: ComponentProps<"button"> & VariantProps<typeof buttonVariants>) {
  return (
    <button type={type} className={cn(buttonVariants({ variant, size, className }))} {...props} />
  );
}
