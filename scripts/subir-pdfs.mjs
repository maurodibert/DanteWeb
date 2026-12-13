// Sube al Blob privado los PDFs de cada obra a la venta y escribe
// src/data/pdfs.json (slug → archivos que recibe quien la compra).
//
// Fuente: ../../Contenido/pdfs-por-obra.json (rutas relativas a Contenido/).
// Se puede correr de nuevo: lo que ya está subido con el mismo tamaño se saltea.
//
//   node --env-file=.env.local scripts/subir-pdfs.mjs
import { list, put } from "@vercel/blob";
import { readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const CONTENIDO = path.resolve("../../Contenido");
const mapa = JSON.parse(await readFile(path.join(CONTENIDO, "pdfs-por-obra.json"), "utf8"));

const subidos = new Map();
let cursor;
do {
  const r = await list({ prefix: "obras/", cursor });
  for (const b of r.blobs) subidos.set(b.pathname, b.size);
  cursor = r.hasMore ? r.cursor : undefined;
} while (cursor);

const salida = {};
let nuevos = 0;
for (const [slug, rutas] of Object.entries(mapa)) {
  salida[slug] = [];
  for (const ruta of rutas) {
    const local = path.join(CONTENIDO, ruta);
    const nombre = path.basename(ruta);
    const pathname = `obras/${slug}/${nombre}`;
    const { size } = await stat(local);
    if (subidos.get(pathname) !== size) {
      await put(pathname, await readFile(local), {
        access: "private",
        contentType: "application/pdf",
        addRandomSuffix: false,
        allowOverwrite: true,
      });
      nuevos++;
    }
    salida[slug].push({ nombre, pathname });
  }
}

await writeFile("src/data/pdfs.json", JSON.stringify(salida, null, 1) + "\n");
const total = Object.values(salida).flat().length;
console.log(`${Object.keys(salida).length} obras, ${total} PDFs, ${nuevos} subidos ahora`);
