// GET /api/descarga/<token>?obra=<slug>&n=<índice>  →  el PDF, como descarga
// Sirve sólo PDFs de obras que están en esa orden pagada, desde el Blob privado.
import { get } from "@vercel/blob";
import { leerToken, PDFS } from "@/lib/pedido";
import { verOrden, verificarPagada } from "@/lib/paypal";

export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const t = leerToken((await params).token);
  if (typeof t === "string") return new Response(t === "vencido" ? "Enlace vencido" : "Enlace inválido", { status: 403 });

  const q = new URL(req.url).searchParams;
  const slug = q.get("obra") || "";
  const pdf = PDFS[slug]?.[Number(q.get("n"))];
  if (!pdf) return new Response("No encontrado", { status: 404 });

  const orden = await verOrden(t.orderId);
  const pago = orden && verificarPagada(orden);
  if (!pago || !pago.lineas.some((l) => l.slug === slug)) return new Response("No incluido en el pedido", { status: 403 });

  const r = await get(pdf.pathname, { access: "private" });
  if (!r || r.statusCode !== 200) return new Response("Archivo no disponible", { status: 404 });
  return new Response(r.stream, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${pdf.nombre.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "")}"; filename*=UTF-8''${encodeURIComponent(pdf.nombre)}`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
