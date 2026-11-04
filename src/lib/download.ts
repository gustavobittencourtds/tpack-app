/** Resposta de arquivo para baixar. Os arquivos têm dados pessoais, então nada de cache. */
export function fileResponse(body: string | ArrayBuffer, filename: string, contentType: string) {
  return new Response(body, {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

export function notFoundResponse() {
  return new Response("Não encontrado", { status: 404 });
}
