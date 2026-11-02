import type { ReactNode } from "react";

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <div className="flex-1">{children}</div>
      <footer className="border-line text-muted border-t text-sm">
        <p className="mx-auto max-w-310 p-6">
          Desenvolvido a partir de um trabalho de conclusão de curso do IFRS, Campus Porto Alegre.
        </p>
      </footer>
    </div>
  );
}
