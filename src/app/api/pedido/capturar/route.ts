// POST /api/pedido/capturar  { orderId }  →  { url }  (página de descarga)
// Cobra la orden que el comprador aprobó en PayPal, verifica que lo cobrado
// sea lo que corresponde y manda el correo con el link de descarga.
import { capturarOrden, verificarPagada } from "@/lib/paypal";
import { tokenDescarga } from "@/lib/pedido";
import { mandarDescarga } from "@/lib/mail";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const orderId = typeof body?.orderId === "string" ? body.orderId : "";
  if (!/^[A-Z0-9]{5,40}$/.test(orderId)) return Response.json({ error: "orden inválida" }, { status: 400 });

  const r = await capturarOrden(orderId);
  if ("error" in r) {
    console.error("[pedido/capturar]", orderId, r.error);
    // INSTRUMENT_DECLINED: la tarjeta fue rechazada; PayPal deja elegir otro medio.
    return Response.json({ error: r.error }, { status: r.error === "INSTRUMENT_DECLINED" ? 402 : 422 });
  }
  const pago = verificarPagada(r.orden);
  if (!pago) {
    console.error("[pedido/capturar] orden no verificada", orderId, JSON.stringify(r.orden).slice(0, 500));
    return Response.json({ error: "pago no verificado" }, { status: 422 });
  }

  const token = tokenDescarga(orderId);
  const origen = new URL(req.url).origin;
  const link = `${origen}/descarga/${token}`;
  // Sólo la primera captura manda el correo; si es un reintento ya salió.
  if (r.nueva && pago.email) {
    try {
      await mandarDescarga({ para: pago.email, nombre: pago.nombre, lang: pago.lang as "es" | "en", link, orderId, lineas: pago.lineas, total: pago.total });
    } catch (e) {
      // El pago ya está hecho: no lo hacemos fallar, el comprador igual ve la página de descarga.
      console.error("[pedido/capturar] mail", orderId, e);
    }
  }
  return Response.json({ url: `/descarga/${token}` });
}
