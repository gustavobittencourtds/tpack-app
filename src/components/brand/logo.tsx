import Link from "next/link";
import { cn } from "@/lib/utils";

export function Logo({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      className={cn(
        "font-display inline-flex min-h-11 items-center gap-2.5 text-2xl font-bold",
        className,
      )}
    >
      <svg aria-hidden="true" viewBox="0 0 30 30" className="size-7.5 fill-current">
        <rect x="2" y="15" width="6" height="13" rx="2" />
        <rect x="12" y="9" width="6" height="19" rx="2" />
        <rect x="22" y="13" width="6" height="15" rx="2" />
        <circle cx="5" cy="7" r="4" className="fill-signal" />
      </svg>
      TPACK
    </Link>
  );
}
