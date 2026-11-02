import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireManager } from "@/lib/auth/guards";
import { getTeacher } from "@/modules/teachers/service";
import { TeacherForm } from "@/modules/teachers/teacher-form";

export const metadata: Metadata = { title: "Editar professor" };

interface EditTeacherPageProps {
  params: Promise<{ id: string }>;
}

export default async function EditTeacherPage({ params }: EditTeacherPageProps) {
  const manager = await requireManager();
  const { id } = await params;

  const teacher = await getTeacher(manager.schoolId, id);
  if (!teacher) notFound();

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-[44px] leading-[1.05]">Editar professor</h1>
      <section className="border-line bg-surface rounded-[18px] border p-4 sm:p-6">
        <TeacherForm teacher={teacher} />
      </section>
    </div>
  );
}
