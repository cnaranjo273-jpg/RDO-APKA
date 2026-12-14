// scripts/generar-config.mjs
// Build de Vercel (y local): copia el sitio estático a dist/ y genera
// dist/js/firebase-config.js con las variables de entorno NEXT_PUBLIC_FIREBASE_*.
// Uso local:  node scripts/generar-config.mjs   (lee .env.local si existe)
import { readFileSync, writeFileSync, existsSync, rmSync, mkdirSync, cpSync } from "node:fs";

// Carga simple de .env.local (solo para desarrollo local; Vercel inyecta process.env).
if (existsSync(".env.local")) {
  for (const linea of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = linea.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"]*)"?\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

const VARS = {
  apiKey: "NEXT_PUBLIC_FIREBASE_API_KEY",
  authDomain: "NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN",
  projectId: "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
  storageBucket: "NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET",
  messagingSenderId: "NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID",
  appId: "NEXT_PUBLIC_FIREBASE_APP_ID"
};
const OBLIGATORIAS = ["apiKey", "authDomain", "projectId", "appId"];

const config = {};
for (const [clave, env] of Object.entries(VARS)) {
  if (process.env[env]) config[clave] = process.env[env].trim();
}
const faltan = OBLIGATORIAS.filter((k) => !config[k]).map((k) => VARS[k]);
if (faltan.length) {
  console.error("✖ Faltan variables de entorno de Firebase: " + faltan.join(", "));
  console.error("  Configúralas en Vercel → Settings → Environment Variables (o en .env.local) y vuelve a desplegar.");
  process.exit(1);
}

const OUT = "dist";
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT);
for (const item of ["index.html", "manifest.json", "sw.js", "css", "js", "assets"]) {
  cpSync(item, `${OUT}/${item}`, { recursive: true });
}
const contenido = `// Generado automáticamente por scripts/generar-config.mjs. No editar ni versionar.\nexport const firebaseConfig = ${JSON.stringify(config, null, 2)};\n`;
writeFileSync(`${OUT}/js/firebase-config.js`, contenido);
writeFileSync("js/firebase-config.js", contenido); // para servir localmente sin dist/
console.log(`✔ Sitio generado en ${OUT}/ para el proyecto Firebase "${config.projectId}".`);
