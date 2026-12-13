"use client";
// =============================================================================
// CartPanel.tsx — PANEL LATERAL "TU PEDIDO"
// =============================================================================
// El pago: los botones de PayPal (su SDK de JavaScript) se dibujan en
// <PayPalButtons>. Crear la orden y cobrarla lo hace nuestro servidor
// (/api/pedido/crear y /api/pedido/capturar); al terminar, el navegador va a la
// página de descarga y el pedido se vacía.
// =============================================================================

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useCart, useLang } from "./Providers";
import { workBySlug } from "@/lib/works";
import { eur, unitPrice } from "@/lib/pricing";

export function CartPanel() {
  const { t } = useLang();
  const { bag, remove, panelOpen, setPanelOpen } = useCart();

  useEffect(() => {
    if (!panelOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setPanelOpen(false);
    document.body.style.overflow = "hidden";
    addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      removeEventListener("keydown", onKey);
    };
  }, [panelOpen, setPanelOpen]);

  const items = bag.flatMap((b) => {
    const w = workBySlug(b.slug);
    return w ? [{ ...b, w }] : [];
  });
  const copies = items.reduce((s, c) => s + c.q, 0);
  const total = items.reduce((s, c) => s + unitPrice(c.q) * c.q, 0);

  return (
    <>
      <div className={`scrim${panelOpen ? " on" : ""}`} onClick={() => setPanelOpen(false)} />
      <aside className={`pan${panelOpen ? " on" : ""}`} aria-hidden={!panelOpen}>
        <div className="panH">
          <div>
            <p className="kicker" style={{ color: "var(--plum-3)" }}>{t("yourOrder")}</p>
            <h2>{items.length ? `${items.length} ${t("items")} · ${copies} ${t("cps")}` : "—"}</h2>
          </div>
          <button className="xx" style={{ position: "static", marginLeft: "auto" }} onClick={() => setPanelOpen(false)} aria-label="Cerrar">
            ×
          </button>
        </div>
        <div className="panB">
          {items.length === 0 ? (
            <p style={{ color: "var(--plum-3)", padding: "16px 0" }}>{t("empty")}</p>
          ) : (
            <>
              {items.map(({ slug, q, w }) => (
                <div className="it" key={slug}>
                  <div className="t">
                    <b>{w.title}</b>
                    <span>
                      {w.voicing} · {q} {t("cps")} × {eur(unitPrice(q))}
                    </span>
                    <br />
                    <button onClick={() => remove(slug)}>{t("rm")}</button>
                  </div>
                  <div className="p">{eur(unitPrice(q) * q)}</div>
                </div>
              ))}
              <div className="tot">
                <span className="kicker" style={{ color: "var(--plum-3)" }}>{t("total")}</span>
                <b>{eur(total)}</b>
              </div>
              <PayPalButtons />
              <p style={{ fontSize: 12, color: "var(--plum-3)", marginTop: 12 }}>{t("mailn")}</p>
            </>
          )}
        </div>
      </aside>
    </>
  );
}

// ---- Botones de PayPal ---------------------------------------------------------

type PayPalSDK = {
  Buttons: (o: Record<string, unknown>) => { render: (el: HTMLElement) => Promise<void>; close: () => Promise<void>; isEligible: () => boolean };
};
declare global {
  interface Window {
    paypal?: PayPalSDK;
  }
}

let sdk: Promise<PayPalSDK> | null = null;
function cargarSDK() {
  sdk ??= new Promise((ok, mal) => {
    const s = document.createElement("script");
    s.src = `https://www.paypal.com/sdk/js?client-id=${process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID}&currency=EUR&intent=capture&components=buttons`;
    s.onload = () => (window.paypal ? ok(window.paypal) : mal(new Error("sin paypal")));
    s.onerror = () => {
      sdk = null;
      mal(new Error("no cargó el SDK de PayPal"));
    };
    document.head.appendChild(s);
  });
  return sdk;
}

function PayPalButtons() {
  const { t } = useLang();
  const { bag, clear, setPanelOpen } = useCart();
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  // Todo lo que usan los callbacks de PayPal va por refs: los botones se dibujan
  // una sola vez y tienen que ver siempre el pedido y el idioma actuales.
  const bagRef = useRef(bag);
  const ctx = useRef({ t, clear, setPanelOpen, router });
  const [msg, setMsg] = useState<{ k: "info" | "err"; txt: string } | null>(null);

  useEffect(() => {
    bagRef.current = bag;
    ctx.current = { t, clear, setPanelOpen, router };
  });

  useEffect(() => {
    let vivo = true;
    let botones: ReturnType<PayPalSDK["Buttons"]> | null = null;
    cargarSDK()
      .then((pp) => {
        if (!vivo || !box.current) return;
        botones = pp.Buttons({
          style: { layout: "vertical", color: "gold", shape: "pill", label: "paypal", height: 48 },
          createOrder: async () => {
            setMsg(null);
            const r = await fetch("/api/pedido/crear", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ items: bagRef.current }),
            });
            const j = await r.json();
            if (!r.ok || !j.id) throw new Error(j.error || "crear");
            return j.id;
          },
          onApprove: async (data: { orderID: string }, actions: { restart: () => void }) => {
            setMsg({ k: "info", txt: ctx.current.t("paying") });
            const r = await fetch("/api/pedido/capturar", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ orderId: data.orderID }),
            });
            const j = await r.json().catch(() => ({}));
            if (r.status === 402) {
              setMsg({ k: "err", txt: ctx.current.t("payDeclined") });
              return actions.restart();
            }
            if (r.status === 409) {
              ctx.current.clear();
              setMsg({ k: "info", txt: ctx.current.t("payPending") });
              return;
            }
            if (!r.ok || !j.url) {
              setMsg({ k: "err", txt: ctx.current.t("payErr") });
              return;
            }
            ctx.current.clear();
            ctx.current.setPanelOpen(false);
            ctx.current.router.push(j.url);
          },
          onCancel: () => setMsg({ k: "info", txt: ctx.current.t("payCancel") }),
          onError: (e: unknown) => {
            console.error("[paypal]", e);
            setMsg({ k: "err", txt: ctx.current.t("payErr") });
          },
        });
        return botones.render(box.current);
      })
      .catch((e) => {
        console.error("[paypal]", e);
        if (vivo) setMsg({ k: "err", txt: ctx.current.t("payErr") });
      });
    return () => {
      vivo = false;
      botones?.close().catch(() => {});
    };
  }, []);

  return (
    <>
      <div className="ppBox" ref={box} />
      {msg && <p className={`payMsg${msg.k === "err" ? " err" : ""}`} role="status">{msg.txt}</p>}
    </>
  );
}
