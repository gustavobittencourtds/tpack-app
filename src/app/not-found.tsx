import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main
      id="conteudo"
      className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-4"
    >
      <h1 className="text-3xl">Página não encontrada</h1>
      <p className="text-muted">O endereço pode ter sido digitado errado ou não existir mais.</p>
      <Link href="/" className={buttonVariants({ className: "self-start" })}>
        Voltar ao início
      </Link>
    </main>
  );
}
