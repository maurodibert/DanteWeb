// =============================================================================
// mail.ts — EL CORREO CON EL LINK DE DESCARGA (vía Resend)
// =============================================================================
// Mientras el dominio danteandreo.com no esté verificado en Resend, Resend sólo
// deja mandar a la casilla de la cuenta. MAIL_PRUEBAS_A redirige todos los
// correos ahí (y el asunto dice a quién iba). Al verificar el dominio se borra
// esa variable y se cambia MAIL_DESDE.
// =============================================================================

import { WORKS } from "./works";
import { eur } from "./pricing";
import { DIAS_DESCARGA } from "./pedido";

type Datos = {
  para: string;
  nombre?: string;
  lang: "es" | "en";
  link: string;
  orderId: string;
  lineas: { slug: string; q: number; unit: number }[];
  total: number;
};

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export async function mandarDescarga(d: Datos) {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error("Falta RESEND_API_KEY");
  const en = d.lang === "en";
  const pruebas = process.env.MAIL_PRUEBAS_A;
  const filas = d.lineas
    .map((l) => {
      const w = WORKS.find((x) => x.slug === l.slug);
      return `<tr><td style="padding:6px 0">${esc(w?.title || l.slug)}${w?.voicing ? ` <span style="color:#777">· ${esc(w.voicing)}</span>` : ""}</td><td style="padding:6px 0;text-align:right;white-space:nowrap">${l.q} × ${eur(l.unit)}</td></tr>`;
    })
    .join("");
  const hola = d.nombre ? `${en ? "Hi" : "Hola"} ${esc(d.nombre)},` : en ? "Hello," : "Hola,";
  const html = `<div style="font-family:Helvetica,Arial,sans-serif;max-width:560px;margin:auto;color:#2a1a33;line-height:1.5">
<h1 style="font-family:Georgia,serif;font-weight:400;font-size:26px;margin:0 0 16px">${en ? "Your scores are ready" : "Tus partituras están listas"}</h1>
<p>${hola}</p>
<p>${en ? "Thank you for your purchase. Download the PDFs from this link:" : "Gracias por tu compra. Descarga los PDF desde este enlace:"}</p>
<p style="margin:24px 0"><a href="${d.link}" style="background:#4a2358;color:#fff;padding:14px 26px;border-radius:30px;text-decoration:none;font-weight:bold">${en ? "Download scores" : "Descargar partituras"}</a></p>
<p style="font-size:13px;color:#666">${en ? `The link works for ${DIAS_DESCARGA} days. Download the files and keep them.` : `El enlace funciona durante ${DIAS_DESCARGA} días. Descarga los archivos y guárdalos.`}</p>
<table style="width:100%;border-collapse:collapse;border-top:1px solid #ddd;margin-top:20px;font-size:14px">${filas}
<tr><td style="padding:10px 0;border-top:1px solid #ddd"><b>Total</b></td><td style="padding:10px 0;border-top:1px solid #ddd;text-align:right"><b>${eur(d.total)}</b></td></tr></table>
<p style="font-size:13px;color:#666;margin-top:20px">${en ? "Each copy you bought authorises one singer: you may print that many copies of each work." : "Cada copia que compraste autoriza a un cantor: puedes imprimir esa cantidad de copias de cada obra."}</p>
<p style="font-size:13px;color:#666">${en ? "PayPal order number" : "Número de pedido de PayPal"}: ${esc(d.orderId)}<br>${en ? "Any problem? Reply to contacto@danteandreo.com." : "¿Algún problema? Escribe a contacto@danteandreo.com."}</p>
<p>Dante Andreo</p></div>`;

  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": `descarga-${d.orderId}` },
    body: JSON.stringify({
      from: process.env.MAIL_DESDE || "Dante Andreo <onboarding@resend.dev>",
      to: [pruebas || d.para],
      reply_to: "contacto@danteandreo.com",
      subject: (pruebas ? `[prueba → ${d.para}] ` : "") + (en ? "Your scores by Dante Andreo" : "Tus partituras de Dante Andreo"),
      html,
    }),
  });
  if (!r.ok) throw new Error(`Resend ${r.status}: ${(await r.text()).slice(0, 300)}`);
}
