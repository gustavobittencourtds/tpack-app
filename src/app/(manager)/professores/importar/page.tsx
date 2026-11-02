import type { Metadata } from "next";
import Link from "next/link";
import { requireManager } from "@/lib/auth/guards";
import { ImportWizard } from "@/modules/teachers/import-wizard";
import { TEACHER_AREAS, TEACHING_STAGES } from "@/modules/teachers/options";

export const metadata: Metadata = { title: "Importar professores" };

export default async function ImportTeachersPage() {
  await requireManager();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-[44px] leading-[1.05]">Importar professores</h1>
        <p className="text-muted mt-3 max-w-2xl">
          Envie uma planilha salva em CSV com as colunas <strong>nome</strong> e{" "}
          <strong>email</strong>. As colunas <strong>area</strong> e <strong>etapa</strong> são
          opcionais. Antes de gravar, você confere uma prévia.
        </p>
      </div>

      <section className="border-line bg-surface rounded-[18px] border p-4 sm:p-6">
        <ImportWizard />
      </section>

      <section className="border-line bg-surface rounded-[18px] border p-4 sm:p-6">
        <h2 className="text-2xl">Como preparar o arquivo</h2>
        {/* Arquivo estático: o Link do Next tentaria tratá-lo como página. */}
        <a
          href="/modelo-professores.csv"
          download
          className="text-primary mt-3 inline-flex min-h-11 items-center font-semibold underline"
        >
          Baixar modelo em CSV
        </a>
        <div className="mt-3 grid gap-6 sm:grid-cols-2">
          <div>
            <h3 className="font-semibold">Valores aceitos em area</h3>
            <ul className="text-muted mt-2 flex flex-col gap-1">
              {Object.values(TEACHER_AREAS).map((label) => (
                <li key={label}>{label}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="font-semibold">Valores aceitos em etapa</h3>
            <ul className="text-muted mt-2 flex flex-col gap-1">
              {Object.values(TEACHING_STAGES).map((label) => (
                <li key={label}>{label}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <Link href="/professores" className="text-primary self-start font-semibold underline">
        Voltar para professores
      </Link>
    </div>
  );
}
