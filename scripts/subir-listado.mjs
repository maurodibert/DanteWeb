// Sube las páginas de /revision al Blob privado: revision/listado.html (listado
// completo, generado con ../../Contenido/listado-web.py) y revision/dante.html
// (vista simple, con ../../Contenido/revision-dante.py). No van en el repo porque
// el repo es público y las páginas tienen los links a todos los PDFs.
//
//   node --env-file=.env.local scripts/subir-listado.mjs            sube la página
//   node --env-file=.env.local scripts/subir-listado.mjs --sembrar  además carga lo
//     marcado en Contenido/decisiones-obras.json, sólo en colecciones todavía vacías,
//     y los PDFs subidos a mano que ya estaban en Contenido/
import { head, put } from "@vercel/blob";
import { readFile } from "node:fs/promises";
import path from "node:path";

const C = path.resolve("../../Contenido");
const opts = { access: "private", addRandomSuffix: false, allowOverwrite: true };

await put("revision/listado.html", await readFile(path.join(C, "listado-web.html")), { ...opts, contentType: "text/html; charset=utf-8" });
await put("revision/dante.html", await readFile(path.join(C, "dante.html")), { ...opts, contentType: "text/html; charset=utf-8" });
console.log("páginas subidas");

if (process.argv.includes("--sembrar")) {
  const db = JSON.parse(await readFile(path.join(C, "decisiones-obras.json"), "utf8"));
  for (const coll of ["decisiones", "sueltos", "nuevas"]) {
    const ruta = `revision/db/${coll}.json`;
    const existe = await head(ruta).then(() => true, () => false);
    if (existe) { console.log(coll, "ya tiene datos: no se toca"); continue; }
    await put(ruta, JSON.stringify(db[coll] ?? {}), { ...opts, allowOverwrite: false, contentType: "application/json" });
    console.log(coll, Object.keys(db[coll] ?? {}).length, "documentos");
  }
  // PDFs que se habían subido a mano en el listado de Claude: mismo id, copia local idéntica
  const SUBIDOS = {
    "43255a5423b20790dfa10408c0129da5": "previews/suenan-las-campanas-sa-con-piano.pdf",
    "fa510745872cf3b7d74bb345934bb990": "previews/una-pandereta-suena-sma-piano.pdf",
    "3dcc9d06f820a17309c5fafc3c57bec7": "Obras PDF/Suenan las campanas (S A T con piano) - 2.pdf",
    "e2b311d24d0c21adde9298a6f6f76453": "Obras PDF/Una pandereta suena (con guitarras).pdf",
    "471f48823e2163573b8cc28ba9a8a303": "Obras PDF/Una pandereta suena.pdf",
    "7d544cd0ed1ecaad10f8e13e11e8049b": "Obras PDF/Suenan las campanas (A Capella).pdf",
  };
  for (const [id, ruta] of Object.entries(SUBIDOS))
    await put(`revision/subidos/${id}.pdf`, await readFile(path.join(C, ruta)), { ...opts, contentType: "application/pdf" });
  console.log(Object.keys(SUBIDOS).length, "PDFs subidos a mano copiados");
}
