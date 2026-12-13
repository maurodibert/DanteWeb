// GET /revision: la revisión de obras y PDFs, detrás de una contraseña.
// Sin parámetros, la vista simple para Dante; con ?completo, el listado entero.
import { autorizado, leerPagina, SIN_CACHE } from "@/lib/revision";

const html = (cuerpo: string, status = 200) =>
  new Response(cuerpo, { status, headers: { ...SIN_CACHE, "Content-Type": "text/html; charset=utf-8" } });

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  if (!(await autorizado())) return html(login(q.has("error")));
  const pagina = await leerPagina(q.has("completo") ? "completo" : "dante");
  return pagina ? html(pagina) : html("<p>El listado todavía no está cargado.</p>", 503);
}

function login(error: boolean) {
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>Revisión del catálogo</title>
<style>
:root{color-scheme:light dark;--bg:light-dark(#f6f7f8,#12151b);--fg:light-dark(#1c2230,#e6e9ef);--muted:light-dark(#5d6677,#9aa3b2);--line:light-dark(#dde1e7,#2c3240);--surface:light-dark(#fff,#1a1e26);--bad:light-dark(#b42318,#ff8f86)}
*{box-sizing:border-box}body{margin:0;min-height:100dvh;display:grid;place-items:center;background:var(--bg);color:var(--fg);font:17px/1.5 system-ui,sans-serif;padding:16px}
form{width:min(100%,360px);background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:24px;display:grid;gap:12px}
h1{font-size:24px;margin:0}p{margin:0;color:var(--muted)}.err{color:var(--bad)}
input,button{font:inherit;font-size:16px;min-height:44px;border-radius:8px;padding:8px 12px}
input{border:1px solid var(--line);background:var(--bg);color:var(--fg)}
button{border:0;background:var(--fg);color:var(--bg);font-weight:600;cursor:pointer}
input:focus-visible,button:focus-visible{outline:2px solid var(--muted);outline-offset:2px}
</style></head><body>
<form method="post" action="/revision/entrar">
<h1>Catálogo de obras</h1>
<p>Escribí la contraseña para revisar las obras y sus PDFs.</p>
${error ? '<p class="err" role="alert">La contraseña no es correcta.</p>' : ""}
<label for="p" hidden>Contraseña</label>
<input id="p" name="password" type="password" autocomplete="current-password" placeholder="Contraseña" required autofocus>
<button type="submit">Entrar</button>
</form></body></html>`;
}
