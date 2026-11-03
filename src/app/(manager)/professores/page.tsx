import type { Metadata, Route } from "next";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requireManager } from "@/lib/auth/guards";
import { cn } from "@/lib/utils";
import { TEACHER_AREAS, TEACHING_STAGES } from "@/modules/teachers/options";
import { listTeachers } from "@/modules/teachers/service";
import { TeacherRowActions } from "@/modules/teachers/teacher-row-actions";

export const metadata: Metadata = { title: "Professores" };

const NOTICES: Record<string, string> = {
  criado: "Professor adicionado.",
  alterado: "Alterações salvas.",
};

interface TeachersPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function single(value: string | string[] | undefined) {
  return typeof value === "string" ? value : "";
}

export default async function TeachersPage({ searchParams }: TeachersPageProps) {
  const manager = await requireManager();

  const params = await searchParams;
  const search = single(params.q).slice(0, 120);
  const archived = single(params.situacao) === "arquivados";
  const page = Math.max(1, Number.parseInt(single(params.pagina), 10) || 1);
  const notice = NOTICES[single(params.aviso)];

  const { teachers, total, pageCount } = await listTeachers(manager.schoolId, {
    archived,
    search,
    page,
  });

  const pageHref = (target: number) => {
    const query = new URLSearchParams({
      ...(search && { q: search }),
      ...(archived && { situacao: "arquivados" }),
      pagina: String(target),
    });
    return { pathname: "/professores", search: query.toString() };
  };

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[44px] leading-[1.05]">Professores</h1>
        <div className="flex flex-wrap gap-2">
          <Link href="/professores/importar" className={buttonVariants({ variant: "outline" })}>
            Importar CSV
          </Link>
          <Link href="/professores/novo" className={buttonVariants()}>
            Adicionar professor
          </Link>
        </div>
      </header>

      {notice && (
        <Alert variant="success" role="status">
          {notice}
        </Alert>
      )}

      <section className="border-line bg-surface rounded-[18px] border p-4 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <nav aria-label="Situação" className="flex gap-1">
            <Link
              href="/professores"
              aria-current={archived ? undefined : "page"}
              className={cn(
                "flex min-h-11 items-center rounded-full px-4 font-medium",
                !archived && "bg-primary-soft text-primary font-semibold",
              )}
            >
              Ativos
            </Link>
            <Link
              href="/professores?situacao=arquivados"
              aria-current={archived ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center rounded-full px-4 font-medium",
                archived && "bg-primary-soft text-primary font-semibold",
              )}
            >
              Arquivados
            </Link>
          </nav>
          <form action="/professores" role="search" className="flex min-w-0 flex-[0_1_380px] gap-2">
            {archived && <input type="hidden" name="situacao" value="arquivados" />}
            <div className="min-w-0 flex-1">
              <Label htmlFor="q" className="sr-only">
                Buscar por nome ou e-mail
              </Label>
              <Input
                id="q"
                name="q"
                type="search"
                placeholder="Nome ou e-mail"
                defaultValue={search}
              />
            </div>
            <button
              type="submit"
              className={buttonVariants({ variant: "outline", className: "min-h-12" })}
            >
              Buscar
            </button>
          </form>
        </div>

        {teachers.length === 0 ? (
          <p className="text-muted mt-6">
            {search
              ? "Nenhum professor encontrado nessa busca."
              : archived
                ? "Nenhum professor arquivado."
                : "Nenhum professor cadastrado ainda."}
          </p>
        ) : (
          <>
            <p className="text-muted mt-4 text-sm">
              {total === 1 ? "1 professor" : `${total} professores`}
            </p>
            <ul className="mt-2">
              {teachers.map((teacher) => (
                <li
                  key={teacher.id}
                  className="border-line flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t py-4"
                >
                  <div className="min-w-0 flex-[1_1_280px]">
                    <Link
                      href={`/professores/${teacher.id}` as Route}
                      className="font-semibold wrap-break-word underline-offset-2 hover:underline"
                    >
                      {teacher.name}
                    </Link>
                    <p className="text-muted mt-0.5 wrap-break-word">{teacher.email}</p>
                    {(teacher.area || teacher.stage) && (
                      <p className="text-muted mt-0.5 text-sm">
                        {[
                          teacher.area && TEACHER_AREAS[teacher.area],
                          teacher.stage && TEACHING_STAGES[teacher.stage],
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    )}
                  </div>
                  <TeacherRowActions
                    teacherId={teacher.id}
                    teacherName={teacher.name}
                    isArchived={archived}
                  />
                </li>
              ))}
            </ul>
            {pageCount > 1 && (
              <nav
                aria-label="Páginas"
                className="border-line flex flex-wrap items-center justify-between gap-3 border-t pt-4"
              >
                {page > 1 ? (
                  <Link
                    href={pageHref(page - 1)}
                    className={buttonVariants({ variant: "outline" })}
                  >
                    Anterior
                  </Link>
                ) : (
                  <span />
                )}
                <span className="text-muted text-sm">
                  Página {page} de {pageCount}
                </span>
                {page < pageCount ? (
                  <Link
                    href={pageHref(page + 1)}
                    className={buttonVariants({ variant: "outline" })}
                  >
                    Próxima
                  </Link>
                ) : (
                  <span />
                )}
              </nav>
            )}
          </>
        )}
      </section>
    </div>
  );
}
