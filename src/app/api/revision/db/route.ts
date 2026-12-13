// Lo que se marca en /revision. GET: todo. POST {coll, id, data}: guarda un documento (data null lo borra).
import { autorizado, COLECCIONES, escribir, leerColeccion, noAutorizado, SIN_CACHE, type Coleccion } from "@/lib/revision";

export async function GET() {
  if (!(await autorizado())) return noAutorizado();
  const todo = Object.fromEntries(await Promise.all(COLECCIONES.map(async (c) => [c, await leerColeccion(c)])));
  return Response.json(todo, { headers: SIN_CACHE });
}

export async function POST(req: Request) {
  if (!(await autorizado())) return noAutorizado();
  const { coll, id, data } = await req.json();
  if (!COLECCIONES.includes(coll) || typeof id !== "string" || !/^[\w.~:@+-]{1,200}$/.test(id))
    return Response.json({ error: "pedido inválido" }, { status: 400 });
  if (data !== null && (typeof data !== "object" || JSON.stringify(data).length > 20000))
    return Response.json({ error: "datos inválidos" }, { status: 400 });
  await escribir(coll as Coleccion, id, data);
  return Response.json({ ok: true }, { headers: SIN_CACHE });
}
