// POST /revision/entrar: valida la contraseña y deja la sesión abierta 90 días.
import { cookies } from "next/headers";
import { COOKIE, passwordCorrecta, tokenDeSesion } from "@/lib/revision";

export async function POST(req: Request) {
  const form = await req.formData();
  const intento = String(form.get("password") ?? "");
  const destino = new URL("/revision", req.url);
  if (!passwordCorrecta(intento)) {
    destino.searchParams.set("error", "1");
    return Response.redirect(destino, 303);
  }
  (await cookies()).set(COOKIE, tokenDeSesion(), {
    httpOnly: true,
    secure: destino.protocol === "https:",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 90,
  });
  return Response.redirect(destino, 303);
}
