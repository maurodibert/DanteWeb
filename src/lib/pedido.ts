// =============================================================================
// pedido.ts — EL PEDIDO DEL LADO DEL SERVIDOR
// =============================================================================
// El navegador sólo manda qué obras y cuántas copias. Los precios se calculan
// acá con la misma tabla que muestra la web (pricing.ts): un precio que viene
// del navegador se puede cambiar a mano, uno calculado en el servidor no.
//
// No hay base de datos: la orden de PayPal es el registro del pedido (lleva
// cada obra como un ítem con sku = slug y quantity = copias). El link de
// descarga es el id de esa orden + vencimiento, firmados con DESCARGA_SECRET,
// así nadie puede inventarse uno.
// =============================================================================

import { createHmac, timingSafeEqual } from "node:crypto";
import { WORKS, type Work } from "./works";
import { unitPrice } from "./pricing";
import pdfs from "@/data/pdfs.json";

export type Pdf = { nombre: string; pathname: string };
export const PDFS = pdfs as Record<string, Pdf[]>;

export const MAX_COPIAS = 999;
const MAX_OBRAS = 60;
export const DIAS_DESCARGA = 7;

export type Linea = { work: Work; q: number; unit: number };

/** Valida lo que manda el navegador. Devuelve las líneas o un error legible. */
export function lineasDesde(items: unknown): Linea[] | string {
  if (!Array.isArray(items) || items.length === 0) return "pedido vacío";
  if (items.length > MAX_OBRAS) return "demasiadas obras";
  const vistas = new Set<string>();
  const lineas: Linea[] = [];
  for (const it of items) {
    const slug = typeof it?.slug === "string" ? it.slug : "";
    const q = it?.q;
    if (!Number.isInteger(q) || q < 1 || q > MAX_COPIAS) return `cantidad inválida: ${slug}`;
    const work = WORKS.find((w) => w.slug === slug);
    if (!work || !work.forSale || work.pendiente || !PDFS[slug]?.length) return `obra no disponible: ${slug}`;
    if (vistas.has(slug)) return `obra repetida: ${slug}`;
    vistas.add(slug);
    lineas.push({ work, q, unit: unitPrice(q) });
  }
  return lineas;
}

export const totalDe = (lineas: { q: number; unit: number }[]) => lineas.reduce((s, l) => s + l.unit * l.q, 0);

export const dinero = (n: number) => n.toFixed(2);

// ---- Link de descarga firmado -------------------------------------------------

const secreto = () => {
  const s = process.env.DESCARGA_SECRET;
  if (!s) throw new Error("Falta DESCARGA_SECRET");
  return s;
};
const firma = (datos: string) => createHmac("sha256", secreto()).update(datos).digest("base64url");

export function tokenDescarga(orderId: string, desde = Date.now()) {
  const exp = Math.floor(desde / 1000) + DIAS_DESCARGA * 86400;
  const datos = `${orderId}.${exp}`;
  return `${datos}.${firma(datos)}`;
}

/** Devuelve el id de la orden si el token es auténtico y no venció. */
export function leerToken(token: string): { orderId: string; exp: number } | "invalido" | "vencido" {
  const partes = token.split(".");
  if (partes.length !== 3 || !/^[A-Z0-9]{5,40}$/.test(partes[0]) || !/^\d{9,11}$/.test(partes[1])) return "invalido";
  const esperada = Buffer.from(firma(`${partes[0]}.${partes[1]}`));
  const recibida = Buffer.from(partes[2]);
  if (esperada.length !== recibida.length || !timingSafeEqual(esperada, recibida)) return "invalido";
  const exp = Number(partes[1]);
  if (exp * 1000 < Date.now()) return "vencido";
  return { orderId: partes[0], exp };
}
