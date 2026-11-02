"use client";

import Link from "next/link";
import { useActionState, useRef, useState, startTransition, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { confirmImportAction, previewImportAction } from "./actions";
import type { ImportPreviewRow } from "./service";

const MAX_ROWS_SHOWN = 100;

const STATUS_LABELS: Record<ImportPreviewRow["status"], string> = {
  valid: "Novo",
  existing: "Já cadastrado",
  invalid: "Com erro",
  duplicateInFile: "Repetido",
};

function plural(count: number, singular: string, pluralForm: string) {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

function PreviewRows({ title, rows }: { title: string; rows: ImportPreviewRow[] }) {
  if (rows.length === 0) return null;

  return (
    <section>
      <h3 className="font-semibold">{title}</h3>
      <ul className="mt-2">
        {rows.slice(0, MAX_ROWS_SHOWN).map((row) => (
          <li
            key={row.line}
            className="border-line flex flex-wrap gap-x-4 gap-y-0.5 border-t py-2.5 text-sm"
          >
            <span className="text-muted w-16 shrink-0">Linha {row.line}</span>
            <span className="min-w-0 flex-[1_1_200px] wrap-break-word">
              {row.name || "(sem nome)"} · {row.email || "(sem e-mail)"}
            </span>
            <span className="min-w-0 flex-[1_1_200px]">
              {row.issues.length > 0 ? row.issues.join(" ") : STATUS_LABELS[row.status]}
            </span>
          </li>
        ))}
      </ul>
      {rows.length > MAX_ROWS_SHOWN && (
        <p className="text-muted mt-2 text-sm">
          E mais {rows.length - MAX_ROWS_SHOWN} linhas que não aparecem aqui.
        </p>
      )}
    </section>
  );
}

function ImportFlow({ onReset }: { onReset: () => void }) {
  const fileRef = useRef<File | null>(null);
  const [previewState, preview, isPreviewing] = useActionState(previewImportAction, {
    status: "idle",
  });
  const [importState, confirm, isImporting] = useActionState(confirmImportAction, {
    status: "idle",
  });

  function fileFormData() {
    const formData = new FormData();
    if (fileRef.current) formData.set("file", fileRef.current);
    return formData;
  }

  function handlePreview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Lê do formulário, porque um arquivo escolhido antes de a página ficar interativa não dispara
    // onChange.
    const file = new FormData(event.currentTarget).get("file");
    if (file instanceof File) fileRef.current = file;
    const formData = fileFormData();
    startTransition(() => preview(formData));
  }

  function handleConfirm() {
    const formData = fileFormData();
    startTransition(() => confirm(formData));
  }

  if (importState.status === "done") {
    return (
      <div className="flex flex-col items-start gap-4">
        <Alert variant="success" role="status">
          {plural(importState.created, "professor importado", "professores importados")}.{" "}
          {importState.ignored > 0 &&
            `${plural(importState.ignored, "linha ignorada", "linhas ignoradas")}.`}
        </Alert>
        <Link href="/professores" className={buttonVariants()}>
          Ver professores
        </Link>
      </div>
    );
  }

  if (previewState.status === "ready") {
    const { newCount, existingCount, invalidCount, rows } = previewState.preview;
    const problems = rows.filter(
      (row) => row.status === "invalid" || row.status === "duplicateInFile",
    );

    return (
      <div className="flex flex-col gap-6">
        <h2 className="text-2xl">Prévia da importação</h2>
        <dl className="grid grid-cols-3 gap-3">
          <div className="bg-primary-soft rounded-xl p-3 sm:p-4">
            <dt className="text-sm">Novos</dt>
            <dd className="font-display mt-1 text-3xl font-bold">{newCount}</dd>
          </div>
          <div className="bg-page rounded-xl p-3 sm:p-4">
            <dt className="text-sm">Já cadastrados</dt>
            <dd className="font-display mt-1 text-3xl font-bold">{existingCount}</dd>
          </div>
          <div className="bg-page rounded-xl p-3 sm:p-4">
            <dt className="text-sm">Com erro</dt>
            <dd className="font-display mt-1 text-3xl font-bold">{invalidCount}</dd>
          </div>
        </dl>

        {importState.status === "error" && (
          <Alert variant="danger" role="alert">
            {importState.message}
          </Alert>
        )}

        <p>
          {newCount > 0
            ? "Nada foi gravado ainda. Só os novos serão importados: os demais serão ignorados."
            : "Nenhum professor novo para importar neste arquivo."}
        </p>

        <div className="flex flex-wrap gap-2">
          {newCount > 0 && (
            <Button onClick={handleConfirm} disabled={isImporting}>
              {isImporting
                ? "Importando..."
                : `Importar ${plural(newCount, "professor", "professores")}`}
            </Button>
          )}
          <Button variant="outline" onClick={onReset} disabled={isImporting}>
            Escolher outro arquivo
          </Button>
        </div>

        <PreviewRows title="Linhas com erro" rows={problems} />
        <PreviewRows
          title="Já cadastrados"
          rows={rows.filter((row) => row.status === "existing")}
        />
        <PreviewRows title="Novos" rows={rows.filter((row) => row.status === "valid")} />
      </div>
    );
  }

  return (
    <form onSubmit={handlePreview} className="flex max-w-120 flex-col gap-5">
      {previewState.status === "error" && (
        <Alert variant="danger" role="alert">
          {previewState.message}
        </Alert>
      )}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="file">Arquivo CSV</Label>
        <Input
          id="file"
          name="file"
          type="file"
          accept=".csv,text/csv"
          required
          className="file:text-ink py-2.5 file:mr-3 file:border-0 file:bg-transparent file:font-semibold"
          onChange={(event) => {
            fileRef.current = event.target.files?.[0] ?? null;
          }}
        />
      </div>
      <Button type="submit" disabled={isPreviewing} className="self-start">
        {isPreviewing ? "Lendo o arquivo..." : "Ver prévia"}
      </Button>
    </form>
  );
}

export function ImportWizard() {
  const [attempt, setAttempt] = useState(0);

  // Trocar a chave recomeça o fluxo, limpando o arquivo e os resultados anteriores.
  return <ImportFlow key={attempt} onReset={() => setAttempt((value) => value + 1)} />;
}
