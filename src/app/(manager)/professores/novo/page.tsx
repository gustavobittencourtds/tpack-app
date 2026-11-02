import type { Metadata } from "next";
import { requireManager } from "@/lib/auth/guards";
import { TeacherForm } from "@/modules/teachers/teacher-form";

export const metadata: Metadata = { title: "Adicionar professor" };

export default async function NewTeacherPage() {
  await requireManager();

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-[44px] leading-[1.05]">Adicionar professor</h1>
      <section className="border-line bg-surface rounded-[18px] border p-4 sm:p-6">
        <TeacherForm />
      </section>
    </div>
  );
}
