import { toNextJsHandler } from "better-auth/next-js";
import { isAllowedAuthPath } from "@/lib/auth/allowed-paths";
import { auth } from "@/lib/auth/auth";

const handler = toNextJsHandler(auth);

function guard(forward: (request: Request) => Promise<Response>) {
  return (request: Request) =>
    isAllowedAuthPath(new URL(request.url).pathname)
      ? forward(request)
      : Promise.resolve(new Response("Não encontrado", { status: 404 }));
}

export const GET = guard(handler.GET);
export const POST = guard(handler.POST);
