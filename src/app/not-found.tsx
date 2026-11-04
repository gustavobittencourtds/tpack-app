import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { getSignedInHomePath } from "@/lib/auth/guards";

export default async function NotFound() {
  // Dentro da área logada, voltar ao site público tiraria a pessoa do que ela estava fazendo.
  const homePath = await getSignedInHomePath();

  return (
    <main
      id="conteudo"
      className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-4"
    >
      <h1 className="text-3xl">Página não encontrada</h1>
      <p className="text-muted">O endereço pode ter sido digitado errado ou não existir mais.</p>
      <Link href={homePath ?? "/"} className={buttonVariants({ className: "self-start" })}>
        {homePath ? "Voltar à minha área" : "Voltar ao início"}
      </Link>
    </main>
  );
}
