// POST /api/revision/subir: un PDF arrastrado a una obra en /revision. Devuelve el id para guardarlo en la obra.
import { randomBytes } from "node:crypto";
import { put } from "@vercel/blob";
import { autorizado, noAutorizado } from "@/lib/revision";

const MAX = 4 * 1024 * 1024; // las funciones de Vercel aceptan hasta ~4,5 MB por pedido

export async function POST(req: Request) {
  if (!(await autorizado())) return noAutorizado();
  const cuerpo = await req.arrayBuffer();
  if (!cuerpo.byteLength) return Response.json({ error: "archivo vacío" }, { status: 400 });
  if (cuerpo.byteLength > MAX) return Response.json({ error: "El PDF pesa más de 4 MB." }, { status: 413 });
  if (new TextDecoder().decode(cuerpo.slice(0, 5)) !== "%PDF-")
    return Response.json({ error: "No es un PDF." }, { status: 415 });
  const id = randomBytes(16).toString("hex");
  await put(`revision/subidos/${id}.pdf`, cuerpo, { access: "private", contentType: "application/pdf", addRandomSuffix: false });
  return Response.json({ id });
}
