// Ruta "/descarga/<token>" — la página con los PDFs comprados.
// El token es el link firmado que llega por correo (ver lib/pedido.ts). La
// lista de obras sale de la orden de PayPal, no del navegador.
import type { Metadata } from "next";
import { getLang } from "@/lib/lang";
import { T } from "@/lib/texts";
import { leerToken, PDFS } from "@/lib/pedido";
import { verOrden, verificarPagada } from "@/lib/paypal";
import { WORKS } from "@/lib/works";

export const metadata: Metadata = { title: "Descarga", robots: { index: false, follow: false } };

export default async function DescargaPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const lang = await getLang();
  const t = T[lang];
  const tk = leerToken(token);
  const orden = typeof tk === "string" ? null : await verOrden(tk.orderId);
  const pago = orden && verificarPagada(orden);

  if (typeof tk === "string" || !pago) {
    const vencido = tk === "vencido";
    return (
      <main className="inner">
        <section className="dl">
          <div className="wrap">
            <h1>{vencido ? t.dlOldT : t.dlBadT}</h1>
            <p className="lead">{vencido ? t.dlOld : t.dlBad}</p>
            <p className="small">
              <a className="mailto" href="mailto:contacto@danteandreo.com">{t.dlWrite}</a>
            </p>
          </div>
        </section>
      </main>
    );
  }

  const hasta = new Date(tk.exp * 1000).toLocaleDateString(lang === "en" ? "en-GB" : "es-ES", { day: "numeric", month: "long", year: "numeric" });
  return (
    <main className="inner">
      <section className="dl">
        <div className="wrap">
          <p className="kicker">{t.dlTag}</p>
          <h1>{t.dlTitle}</h1>
          <p className="lead">
            {t.dlLead} {hasta}.
          </p>
          <div className="dlList">
            {pago.lineas.map((l) => {
              const w = WORKS.find((x) => x.slug === l.slug);
              return (
                <div className="dlItem" key={l.slug}>
                  <h2>{w?.title || l.slug}</h2>
                  <p className="meta">
                    {w?.voicing ? `${w.voicing} · ` : ""}
                    {l.q} {t.dlCopies}
                  </p>
                  <div className="dlFiles">
                    {(PDFS[l.slug] || []).map((p, n) => (
                      <a key={p.pathname} href={`/api/descarga/${token}?obra=${encodeURIComponent(l.slug)}&n=${n}`} download>
                        <span>{p.nombre}</span>
                        <b>{t.dlFile} ↓</b>
                      </a>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="small">{t.dlLic}</p>
          <p className="small">
            {t.dlOrder}: {orden.id}
          </p>
        </div>
      </section>
    </main>
  );
}
