// Página privada de revisión del catálogo (/revision), para que Dante elija
// los PDFs de cada obra sin cuenta en ningún lado: entra con una contraseña.
//
// La página (HTML con los datos de las obras) y lo que se marca en ella viven
// en el Blob privado, no en el repo, porque el repo es público:
//   revision/dante.html            la vista simple para Dante (/revision)
//   revision/listado.html          el listado completo (/revision?completo)
//   revision/db/<colección>.json   lo marcado: { [id]: datos }
//   revision/subidos/<id>.pdf      PDFs que se suben desde la página
import { createHash, timingSafeEqual } from "node:crypto";
import { BlobPreconditionFailedError, get, put } from "@vercel/blob";
import { cookies } from "next/headers";

export const COOKIE = "revision";
export const COLECCIONES = ["decisiones", "sueltos", "nuevas"] as const;
export type Coleccion = (typeof COLECCIONES)[number];

const huella = (s: string) => createHash("sha256").update(`dante-revision:${s}`).digest();

/** Valor de la cookie de sesión: depende de la contraseña, así que cambiarla cierra todas las sesiones. */
export function tokenDeSesion() {
  const pass = process.env.REVISION_PASSWORD;
  if (!pass) throw new Error("Falta REVISION_PASSWORD");
  return huella(pass).toString("hex");
}

export function passwordCorrecta(intento: string) {
  const pass = process.env.REVISION_PASSWORD;
  return !!pass && timingSafeEqual(huella(intento), huella(pass));
}

export async function autorizado() {
  const c = (await cookies()).get(COOKIE)?.value;
  if (!c || !process.env.REVISION_PASSWORD) return false;
  const a = Buffer.from(c), b = Buffer.from(tokenDeSesion());
  return a.length === b.length && timingSafeEqual(a, b);
}

export const noAutorizado = () => Response.json({ error: "no autorizado" }, { status: 401 });

export const SIN_CACHE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" };

async function leer(pathname: string) {
  const r = await get(pathname, { access: "private", useCache: false });
  if (!r || r.statusCode !== 200) return null;
  // Si la respuesta vino comprimida el ETag llega débil (W/"…"); ifMatch necesita el fuerte.
  return { texto: await new Response(r.stream).text(), etag: r.blob.etag.replace(/^W\//, "") };
}

/** "dante": la vista simple, una obra por pantalla. "completo": el listado entero con filtros. */
export async function leerPagina(cual: "dante" | "completo") {
  return (await leer(cual === "dante" ? "revision/dante.html" : "revision/listado.html"))?.texto ?? null;
}

const rutaColeccion = (c: Coleccion) => `revision/db/${c}.json`;

export async function leerColeccion(c: Coleccion): Promise<Record<string, unknown>> {
  const r = await leer(rutaColeccion(c));
  return r ? JSON.parse(r.texto) : {};
}

/** Guarda (o borra, con datos null) un documento. Si otro escribió a la vez, reintenta sobre lo nuevo. */
export async function escribir(c: Coleccion, id: string, datos: unknown) {
  for (let intento = 0; intento < 5; intento++) {
    const r = await leer(rutaColeccion(c));
    const col: Record<string, unknown> = r ? JSON.parse(r.texto) : {};
    if (datos === null) delete col[id];
    else col[id] = datos;
    try {
      await put(rutaColeccion(c), JSON.stringify(col), {
        access: "private",
        contentType: "application/json",
        addRandomSuffix: false,
        allowOverwrite: true,
        ...(r ? { ifMatch: r.etag } : {}),
      });
      return;
    } catch (e) {
      if (!(e instanceof BlobPreconditionFailedError)) throw e;
    }
  }
  throw new Error("No se pudo guardar: demasiadas escrituras a la vez");
}
