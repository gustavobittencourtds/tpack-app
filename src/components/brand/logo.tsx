import Link from "next/link";
import { cn } from "@/lib/utils";

export function Logo({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      className={cn("inline-flex items-center gap-2 font-serif text-xl font-semibold", className)}
    >
      <svg aria-hidden="true" viewBox="0 0 32 32" className="size-7">
        <rect width="32" height="32" rx="7" className="fill-primary" />
        <rect x="7" y="16" width="4" height="9" rx="1" fill="#fff" />
        <rect x="14" y="7" width="4" height="18" rx="1" fill="#fff" />
        <rect x="21" y="12" width="4" height="13" rx="1" fill="#fff" />
      </svg>
      TPACK
    </Link>
  );
}
