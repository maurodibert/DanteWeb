// =============================================================================
// paypal.ts — HABLAR CON PAYPAL (API REST "Orders v2")
// =============================================================================
// Flujo: el servidor crea la orden con los precios calculados acá → el
// comprador la aprueba en la ventanita de PayPal → el servidor la "captura"
// (recién ahí se cobra) y verifica que lo cobrado coincida con lo pedido.
//
// PAYPAL_API_BASE apunta al sandbox (dinero de mentira) o a producción.
// =============================================================================

import { dinero, totalDe, type Linea } from "./pedido";
import { unitPrice } from "./pricing";

const BASE = () => process.env.PAYPAL_API_BASE || "https://api-m.sandbox.paypal.com";

let cache: { token: string; vence: number } | null = null;

async function accessToken() {
  if (cache && cache.vence > Date.now() + 60_000) return cache.token;
  const id = process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID, secret = process.env.PAYPAL_CLIENT_SECRET;
  if (!id || !secret) throw new Error("Faltan las credenciales de PayPal");
  const r = await fetch(`${BASE()}/v1/oauth2/token`, {
    method: "POST",
    headers: { Authorization: "Basic " + Buffer.from(`${id}:${secret}`).toString("base64") },
    body: new URLSearchParams({ grant_type: "client_credentials" }),
    cache: "no-store",
  });
  if (!r.ok) throw new Error(`PayPal OAuth ${r.status}`);
  const j = await r.json();
  cache = { token: j.access_token, vence: Date.now() + j.expires_in * 1000 };
  return cache.token;
}

async function llamar(path: string, init: RequestInit = {}) {
  const r = await fetch(`${BASE()}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json", ...init.headers },
    cache: "no-store",
  });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, j };
}

export type ItemPayPal = { name: string; sku?: string; quantity: string; unit_amount: { currency_code: string; value: string } };
export type OrdenPayPal = {
  id: string;
  status: string;
  payer?: { email_address?: string; name?: { given_name?: string } };
  purchase_units: {
    custom_id?: string;
    amount: { currency_code: string; value: string };
    items?: ItemPayPal[];
    payments?: { captures?: { id: string; status: string; amount: { currency_code: string; value: string } }[] };
  }[];
};

export async function crearOrden(lineas: Linea[], lang: string) {
  const total = dinero(totalDe(lineas));
  const { ok, status, j } = await llamar("/v2/checkout/orders", {
    method: "POST",
    body: JSON.stringify({
      intent: "CAPTURE",
      purchase_units: [
        {
          description: "Partituras de Dante Andreo",
          custom_id: lang,
          amount: { currency_code: "EUR", value: total, breakdown: { item_total: { currency_code: "EUR", value: total } } },
          items: lineas.map((l) => ({
            name: `${l.work.title}${l.work.voicing ? ` (${l.work.voicing})` : ""}`.slice(0, 127),
            sku: l.work.slug,
            quantity: String(l.q),
            unit_amount: { currency_code: "EUR", value: dinero(l.unit) },
            category: "DIGITAL_GOODS",
          })),
        },
      ],
      payment_source: {
        paypal: {
          experience_context: {
            brand_name: "Dante Andreo",
            shipping_preference: "NO_SHIPPING",
            user_action: "PAY_NOW",
            locale: lang === "en" ? "en-GB" : "es-ES",
          },
        },
      },
    }),
  });
  if (!ok) throw new Error(`PayPal crear ${status}: ${JSON.stringify(j).slice(0, 300)}`);
  return j.id as string;
}

export async function verOrden(id: string): Promise<OrdenPayPal | null> {
  const { ok, j } = await llamar(`/v2/checkout/orders/${encodeURIComponent(id)}`);
  return ok ? j : null;
}

/** Captura la orden. Si ya estaba capturada (doble click, reintento), devuelve la orden igual. */
export async function capturarOrden(id: string): Promise<{ orden: OrdenPayPal; nueva: boolean } | { error: string }> {
  const { ok, j } = await llamar(`/v2/checkout/orders/${encodeURIComponent(id)}/capture`, { method: "POST", body: "{}" });
  // La respuesta de la captura no trae los ítems: releemos la orden completa.
  if (ok) return { orden: (await verOrden(id)) ?? j, nueva: true };
  const issue = j?.details?.[0]?.issue as string | undefined;
  if (issue === "ORDER_ALREADY_CAPTURED") {
    const orden = await verOrden(id);
    if (orden) return { orden, nueva: false };
  }
  return { error: issue || j?.name || "CAPTURE_FAILED" };
}

/**
 * La orden está pagada y lo cobrado coincide con los precios de la web.
 * Devuelve las líneas (slug + copias) o null.
 */
/** El cobro quedó en revisión (p. ej. la cuenta del vendedor tiene que aceptar la moneda a mano). */
export const pagoPendiente = (o: OrdenPayPal) => o.purchase_units?.[0]?.payments?.captures?.[0]?.status === "PENDING";

export function verificarPagada(o: OrdenPayPal) {
  if (o.status !== "COMPLETED") return null;
  const pu = o.purchase_units?.[0];
  const cap = pu?.payments?.captures?.[0];
  if (!pu?.items?.length || !cap || cap.status !== "COMPLETED") return null;
  if (cap.amount.currency_code !== "EUR") return null;
  const lineas = pu.items.map((it) => ({ slug: it.sku || "", q: Number(it.quantity), unit: Number(it.unit_amount.value) }));
  // El total que se cobró tiene que ser la suma de los ítems (comparado en céntimos).
  const cent = (n: number) => Math.round(n * 100);
  if (lineas.some((l) => !l.slug || !(l.q >= 1) || cent(l.unit) !== cent(unitPrice(l.q)))) return null;
  if (cent(Number(cap.amount.value)) !== cent(totalDe(lineas))) return null;
  return { lineas, total: Number(cap.amount.value), email: o.payer?.email_address, nombre: o.payer?.name?.given_name, lang: pu.custom_id === "en" ? "en" : "es" };
}
