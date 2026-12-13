// POST /api/pedido/crear  { items: [{ slug, q }] }  →  { id }  (id de la orden de PayPal)
// Los precios se calculan acá; el navegador sólo dice qué obras y cuántas copias.
import { lineasDesde } from "@/lib/pedido";
import { crearOrden } from "@/lib/paypal";
import { getLang } from "@/lib/lang";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const lineas = lineasDesde(body?.items);
  if (typeof lineas === "string") return Response.json({ error: lineas }, { status: 400 });
  try {
    return Response.json({ id: await crearOrden(lineas, await getLang()) });
  } catch (e) {
    console.error("[pedido/crear]", e);
    return Response.json({ error: "paypal" }, { status: 502 });
  }
}
