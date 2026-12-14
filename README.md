# RDO APAIKA — Reportes Diarios de Obra

Aplicación web (PWA) para registrar y consultar los Reportes Diarios de Obra de la
**OS 153667 — Fase III Ampliación de Facilidades Civiles y Electromecánicas, plataforma
Apaika A, Bloque 31 (EP PETROECUADOR)**.

Disciplinas: **Civil, Mecánica, Eléctrica, I&C y Logística**. Los rubros de cada
disciplina salen del Formulario N° 2 (cotización GDP-OS-B31-2026-021); el personal y
los equipos, del alcance de la OS (sección 10.1 y personal mínimo de campo).

## Arquitectura

```
GitHub (main) ──push──▶ Vercel (build estático) ──SDK web──▶ Cloud Firestore (control-rdo-apka31)
        └── PR ──▶ Preview Deployment                         └── reglas: firestore.rules
```

- Sitio estático (HTML + JS módulos, sin framework). El build de Vercel solo copia el
  sitio a `dist/` y genera `js/firebase-config.js` a partir de variables de entorno.
- Firestore con **Autenticación Anónima**: las reglas exigen `request.auth != null`
  y validan la forma de cada RDO. Todo lo demás queda denegado.

| Archivo | Qué contiene |
|---|---|
| `js/rubros.js` | Rubros por disciplina de la OS 153667 (código, descripción, unidad, cantidad del F2) |
| `js/catalogos.js` | Personal, equipos, ubicación (Bloque 31 → OS 153667 → APAIKA A), clave de consulta, horas de jornada |
| `js/app.js` | Lógica: formulario, acumulados por rubro, consulta, edición, PDF y WhatsApp |
| `js/firebase.js` | Inicialización de Firebase + sesión anónima |
| `scripts/generar-config.mjs` | Build: genera la config de Firebase desde variables de entorno |
| `firestore.rules` | Reglas de seguridad de Firestore |

## Puesta en marcha (una sola vez)

### 1. Firebase (consola, proyecto `control-rdo-apka31`)
1. **Firestore Database** → crear en modo **producción** (no "modo de prueba").
2. **Authentication** → Sign-in method → habilitar **Anónimo**.
3. Publicar las reglas: copiar `firestore.rules` en Firestore → Reglas → Publicar,
   o con la CLI: `npx firebase-tools deploy --only firestore:rules`.
4. Authentication → Settings → **Dominios autorizados**: añadir el dominio de Vercel
   (por ejemplo `rdo-apaika.vercel.app`).

### 2. Vercel
1. *Add New → Project* → importar este repositorio de GitHub.
2. Framework preset: **Other** (el `vercel.json` ya define build y salida `dist`).
3. *Settings → Environment Variables* (Production, Preview y Development):

   | Variable | Valor |
   |---|---|
   | `NEXT_PUBLIC_FIREBASE_API_KEY` | apiKey de la app web |
   | `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | `control-rdo-apka31.firebaseapp.com` |
   | `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | `control-rdo-apka31` |
   | `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | `control-rdo-apka31.firebasestorage.app` |
   | `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | messagingSenderId |
   | `NEXT_PUBLIC_FIREBASE_APP_ID` | appId |

4. Redesplegar después de crear o cambiar variables.

### 3. Claves de la app
- PIN de ingreso: `PIN_ACCESO` en `js/app.js` (por defecto `153667`).
- Contraseña de consulta: `PROYECTOS.APAIKA.clave` en `js/catalogos.js` (por defecto `667031`).

Cámbialas antes de compartir el enlace. Son un filtro de uso en la app, no una
barrera de seguridad: la protección real de los datos son las reglas de Firestore.

## Desarrollo local

```bash
cp .env.example .env.local     # y completa los valores
npm run dev                    # genera dist/ y lo sirve en http://localhost:3000
```

Probar reglas con emuladores: `npx firebase-tools emulators:start --only firestore,auth`.

## Flujo de trabajo
- Rama de producción: `main`. Cada cambio va en una rama y entra por Pull Request;
  Vercel publica una *Preview Deployment* en el PR.
- Si un despliegue falla en producción: Vercel → Deployments → *Instant Rollback*.

## Actualizar rubros
Si cambia el Formulario N° 2, regenera `js/rubros.js` manteniendo la estructura
`RUBROS_POR_OS["153667"][disciplina] = [{ codigo, nombre, descripcion, unidad, cantidadContrato, grupo }]`.
