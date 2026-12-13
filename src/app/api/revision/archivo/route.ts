// GET /api/revision/archivo?id=…: abre un PDF subido desde /revision.
import { get } from "@vercel/blob";
import { autorizado, noAutorizado, SIN_CACHE } from "@/lib/revision";

export async function GET(req: Request) {
  if (!(await autorizado())) return noAutorizado();
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!/^[0-9a-f]{32}$/.test(id)) return new Response("No encontrado", { status: 404 });
  const r = await get(`revision/subidos/${id}.pdf`, { access: "private" });
  if (!r || r.statusCode !== 200) return new Response("No encontrado", { status: 404 });
  return new Response(r.stream, { headers: { ...SIN_CACHE, "Content-Type": "application/pdf", "Content-Disposition": "inline" } });
}
