// js/app.js
// Lógica de la aplicación RDO — APAIKA A (OS 153667, Bloque 31).
// Incluye: acceso por PIN, consulta protegida, 5 áreas (con Logística),
// ubicación en cascada (Bloque → OS → Plataforma), actividades por RUBRO
// del F2 con subtareas y unidades, personal/equipos filtrados por área,
// guardado con código diario, consulta por carpetas, editar/eliminar y PDF.

import { db, collection, doc, addDoc, updateDoc, deleteDoc, getDocs, query, where, orderBy, serverTimestamp } from "./firebase.js";
import { CATALOGO_PERSONAL, CATALOGO_EQUIPOS, CONFIG_UBICACION, PROYECTOS, HORAS_JORNADA } from "./catalogos.js";
import { RUBROS_POR_OS, UNIDADES } from "./rubros.js";

/* ==========================================================
   1) CLAVES DE ACCESO
   ========================================================== */
// PIN de ingreso al formulario. Cámbialo antes de publicar (ver README).
const PIN_ACCESO = "153667";
// Las contraseñas de consulta ahora son por proyecto: ver PROYECTOS en catalogos.js

let rdoEnEdicion = null; // si contiene un RDO, el formulario lo está editando

const pinScreen = document.getElementById("pinScreen");
const pinInput = document.getElementById("pinInput");
const pinError = document.getElementById("pinError");
const appEl = document.getElementById("app");

// Caché en memoria de todos los reportes: alimenta el ACUMULADO por rubro.
let cacheRdos = [];
async function cargarCacheRdos() {
  try {
    const snap = await getDocs(query(collection(db, "rdos")));
    cacheRdos = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (err) {
    console.error("No se pudo cargar el acumulado:", err);
  }
}

// Suma SOLO la cantidad principal del rubro en reportes anteriores de la
// misma área. Las subtareas NO se suman: son información aparte.
function acumuladoRubro(area, rubroCodigo) {
  let total = 0, reportes = 0;
  const osActual = selContrato.value;
  cacheRdos.forEach((r) => {
    if (r.area !== area) return;
    if (r.contrato !== osActual) return; // cada OS lleva su propio acumulado
    if (rdoEnEdicion && r.id === rdoEnEdicion.id) return; // no contar el que se edita
    let aporto = false;
    (r.actividades || []).forEach((a) => {
      if (a.rubroCodigo === rubroCodigo && a.cantidad !== null && a.cantidad !== undefined && a.cantidad !== "") {
        total += Number(a.cantidad) || 0;
        aporto = true;
      }
    });
    if (aporto) reportes++;
  });
  return { total: parseFloat(total.toFixed(2)), reportes };
}

function intentarIngresar() {
  if (pinInput.value.trim() === PIN_ACCESO) {
    pinScreen.style.display = "none";
    appEl.style.display = "block";
    sessionStorage.setItem("rdo_apaika_pin_ok", "1");
    cargarCacheRdos();
  } else {
    pinError.textContent = "PIN incorrecto. Intenta de nuevo.";
    pinInput.value = "";
    pinInput.focus();
  }
}
document.getElementById("pinSubmit").addEventListener("click", intentarIngresar);
pinInput.addEventListener("keydown", (e) => { if (e.key === "Enter") intentarIngresar(); });

if (sessionStorage.getItem("rdo_apaika_pin_ok") === "1") {
  pinScreen.style.display = "none";
  appEl.style.display = "block";
  cargarCacheRdos();
}

/* ==========================================================
   2) NAVEGACIÓN + CONSULTA PROTEGIDA
   ========================================================== */
const navButtons = document.querySelectorAll(".view-switch button");

// Consulta organizada por PROYECTO (definidos en PROYECTOS), cada uno con
// su propia contraseña. Se puede entrar a la pestaña sin clave, pero
// cada proyecto pide la suya antes de mostrar sus reportes.
let proyectoActual = Object.keys(PROYECTOS)[0];
const proyectosDesbloqueados = new Set();
let consultaCargada = false;

// Clasifica cualquier reporte (nuevo o antiguo) en su proyecto.
// Usa la plataforma primero (más confiable en reportes viejos) y luego la OS.
function proyectoDe(rdo) {
  if (rdo.proyecto && PROYECTOS[rdo.proyecto]) return rdo.proyecto;
  const os = (rdo.contrato || "").trim();
  for (const b of CONFIG_UBICACION) {
    const c = b.contratos.find((x) => x.os === os);
    if (c) return c.proyecto;
  }
  return Object.keys(PROYECTOS)[0];
}

function proyectoDeOS(os) {
  return proyectoDe({ contrato: os });
}

navButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    navButtons.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
    document.getElementById(btn.dataset.view).classList.add("active");
    if (btn.dataset.view === "viewConsultar") {
      actualizarVistaProyecto();
      if (proyectosDesbloqueados.has(proyectoActual)) cargarConsulta();
    }
  });
});

const consultaLock = document.getElementById("consultaLock");
const consultaContent = document.getElementById("consultaContent");
const consultaPass = document.getElementById("consultaPass");
const consultaError = document.getElementById("consultaError");
const proyectoTabs = document.querySelectorAll(".proyecto-tab");

// Segundo nivel: PLATAFORMA dentro del proyecto. "__todas__" muestra
// todas las plataformas ordenadas; "__otras__" agrupa reportes antiguos
// cuya plataforma ya no coincide con las actuales (no se pierde nada).
let plataformaActual = "__todas__";
const plataformaTabsEl = document.getElementById("plataformaTabs");

function plataformasDeProyecto(proyecto) {
  const lista = [];
  CONFIG_UBICACION.forEach((b) => b.contratos.forEach((c) => {
    if (c.proyecto === proyecto) c.plataformas.forEach((p) => { if (!lista.includes(p)) lista.push(p); });
  }));
  return lista;
}

function plataformaDe(rdo) {
  const plats = plataformasDeProyecto(proyectoDe(rdo));
  const p = (rdo.plataforma || "").trim().toUpperCase();
  const hit = plats.find((x) => x.toUpperCase() === p);
  return hit || "__otras__";
}

function renderizarPlataformaTabs() {
  const plats = plataformasDeProyecto(proyectoActual);
  const enProyecto = todosLosRdos.filter((r) => proyectoDe(r) === proyectoActual);
  const hayOtras = enProyecto.some((r) => plataformaDe(r) === "__otras__");
  const cuenta = (key) => enProyecto.filter((r) => key === "__todas__" ? true : plataformaDe(r) === key).length;

  const tabs = [{ key: "__todas__", nombre: "Todas" }]
    .concat(plats.map((p) => ({ key: p, nombre: p })))
    .concat(hayOtras ? [{ key: "__otras__", nombre: "Otras / sin plataforma" }] : []);

  plataformaTabsEl.innerHTML = tabs.map((t) => `
    <button type="button" class="plataforma-tab ${t.key === plataformaActual ? "active" : ""}" data-plat="${t.key}">
      ${t.nombre} <span class="plat-count">${cuenta(t.key)}</span>
    </button>`).join("");

  plataformaTabsEl.querySelectorAll(".plataforma-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      plataformaActual = btn.dataset.plat;
      renderizarPlataformaTabs();
      renderResultados(listaDelProyecto());
    });
  });
}

function actualizarVistaProyecto() {
  plataformaActual = "__todas__";
  const p = PROYECTOS[proyectoActual];
  proyectoTabs.forEach((t) => {
    const key = t.dataset.proyecto;
    t.classList.toggle("active", key === proyectoActual);
    t.textContent = (proyectosDesbloqueados.has(key) ? "🔓 " : "🔒 ") + PROYECTOS[key].nombre;
  });
  document.getElementById("consultaProyectoTag").textContent = p.nombre;
  document.getElementById("consultaLockTitulo").textContent = "Proyecto " + p.nombre;
  document.getElementById("consultaLockDetalle").textContent = p.detalle + " — ingresa la contraseña de este proyecto.";
  consultaError.textContent = "";
  consultaPass.value = "";

  const abierto = proyectosDesbloqueados.has(proyectoActual);
  consultaLock.style.display = abierto ? "none" : "block";
  consultaContent.style.display = abierto ? "block" : "none";
  if (abierto && consultaCargada) {
    renderizarPlataformaTabs();
    renderResultados(listaDelProyecto());
  }
}

proyectoTabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    proyectoActual = tab.dataset.proyecto;
    actualizarVistaProyecto();
    if (proyectosDesbloqueados.has(proyectoActual)) cargarConsulta();
  });
});

function desbloquearConsulta() {
  if (consultaPass.value.trim() === PROYECTOS[proyectoActual].clave) {
    proyectosDesbloqueados.add(proyectoActual);
    actualizarVistaProyecto();
    cargarConsulta();
  } else {
    consultaError.textContent = "Contraseña incorrecta para " + PROYECTOS[proyectoActual].nombre + ".";
    consultaPass.value = "";
    consultaPass.focus();
  }
}
document.getElementById("consultaSubmit").addEventListener("click", desbloquearConsulta);
consultaPass.addEventListener("keydown", (e) => { if (e.key === "Enter") desbloquearConsulta(); });

/* ==========================================================
   3) PESTAÑAS DE ÁREA (incluye Logística)
   ========================================================== */
let areaActual = "Civil";
const areaTabs = document.querySelectorAll(".area-tab");
const areaBadge = document.getElementById("areaBadge");

function formularioTieneActividades() {
  return Array.from(activitiesList.querySelectorAll(".activity-item")).some((item) => {
    const sel = item.querySelector(".act-rubro");
    const libre = item.querySelector(".act-desc-libre");
    return (sel && sel.value) || (libre && libre.value.trim());
  });
}

areaTabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    if (tab.dataset.area === areaActual) return;
    if (formularioTieneActividades()) {
      const ok = confirm("Cambiar de área reinicia las actividades (los rubros son distintos por disciplina). ¿Continuar?");
      if (!ok) return;
    }
    areaTabs.forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");
    areaActual = tab.dataset.area;
    areaBadge.textContent = "Área: " + areaActual;
    renderizarPersonalPorArea();
    renderizarEquiposPorArea();
    reiniciarActividades();
    actualizarSeccionesPorArea();
  });
});

// Logística SOLO registra personal y equipos: se ocultan actividades,
// recursos, actividades programadas y clima.
function actualizarSeccionesPorArea() {
  const esLogistica = areaActual === "Logística";
  ["cardActividades", "cardRecursos", "cardProgramadas", "cardClima"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.style.display = esLogistica ? "none" : "block";
  });
}

/* ==========================================================
   4) UBICACIÓN EN CASCADA: Bloque → Contrato/OS → Plataforma
   ========================================================== */
const selBloque = document.getElementById("bloque");
const selContrato = document.getElementById("contrato");
const selPlataforma = document.getElementById("plataforma");

function poblarBloques() {
  selBloque.innerHTML = CONFIG_UBICACION.map((b) => `<option value="${b.bloque}">${b.bloque}</option>`).join("");
  poblarContratos();
}

function poblarContratos() {
  const cfg = CONFIG_UBICACION.find((b) => b.bloque === selBloque.value);
  selContrato.innerHTML = (cfg ? cfg.contratos : []).map((c) => `<option value="${c.os}">${c.etiqueta || c.os}</option>`).join("");
  poblarPlataformas();
}

function poblarPlataformas() {
  const cfg = CONFIG_UBICACION.find((b) => b.bloque === selBloque.value);
  const contrato = cfg ? cfg.contratos.find((c) => c.os === selContrato.value) : null;
  const plats = contrato ? contrato.plataformas : [];
  selPlataforma.innerHTML = plats.map((p) => `<option value="${p}">${p}</option>`).join("");
  // Si solo hay una plataforma, queda seleccionada automáticamente.
}

// Al cambiar de Bloque u OS cambian los F2, así que las actividades
// deben reiniciarse (previa confirmación si ya había algo escrito).
let prevBloque = null;
let prevContrato = null;

function confirmarCambioUbicacion() {
  if (!formularioTieneActividades()) return true;
  return confirm("Cambiar de Bloque u Orden de Servicio reinicia las actividades (cada OS tiene su propio F2 de rubros). ¿Continuar?");
}

selBloque.addEventListener("change", () => {
  if (!confirmarCambioUbicacion()) {
    selBloque.value = prevBloque;
    return;
  }
  poblarContratos();
  reiniciarActividades();
  prevBloque = selBloque.value;
  prevContrato = selContrato.value;
});

selContrato.addEventListener("change", () => {
  if (!confirmarCambioUbicacion()) {
    selContrato.value = prevContrato;
    return;
  }
  poblarPlataformas();
  reiniciarActividades();
  prevContrato = selContrato.value;
});

poblarBloques();
prevBloque = selBloque.value;
prevContrato = selContrato.value;

document.getElementById("fecha").valueAsDate = new Date();

/* ==========================================================
   5) ACTIVIDADES POR RUBRO (F2) CON SUBTAREAS
   ========================================================== */
const activitiesList = document.getElementById("activitiesList");
let activityCount = 0;

// Acepta decimales escritos con coma (0,5) o punto (0.5).
function parseDecimal(str) {
  if (str === null || str === undefined) return NaN;
  const limpio = String(str).trim().replace(",", ".");
  if (limpio === "") return NaN;
  return parseFloat(limpio);
}

function opcionesUnidad(unidadPreferida) {
  const lista = [...UNIDADES];
  if (unidadPreferida && !lista.includes(unidadPreferida)) lista.unshift(unidadPreferida);
  return lista.map((u) => `<option value="${u}">${u}</option>`).join("");
}

// Devuelve los rubros del F2 correspondiente a la OS seleccionada.
function rubrosDeOS(area) {
  const porOS = RUBROS_POR_OS[selContrato.value] || {};
  return porOS[area] || [];
}

function opcionesRubros(area) {
  const rubros = rubrosDeOS(area);
  if (rubros.length === 0) return null; // Logística: sin rubros → texto libre
  // Agrupamos por subsección del F2 para que sea fácil encontrar el rubro.
  const grupos = {};
  rubros.forEach((r) => {
    const g = r.grupo || "OTROS";
    if (!grupos[g]) grupos[g] = [];
    grupos[g].push(r);
  });
  let html = '<option value="">— Selecciona un rubro del F2 —</option>';
  Object.keys(grupos).forEach((g) => {
    html += `<optgroup label="${g}">`;
    grupos[g].forEach((r) => {
      html += `<option value="${r.codigo}">${r.codigo} · ${r.nombre}</option>`;
    });
    html += "</optgroup>";
  });
  html += '<option value="__otro__">OTRO — descripción libre (no está en el F2)</option>';
  return html;
}

function buscarRubro(area, codigo) {
  return rubrosDeOS(area).find((r) => r.codigo === codigo) || null;
}

function agregarActividad() {
  activityCount++;
  const div = document.createElement("div");
  div.className = "activity-item";

  const rubrosHtml = opcionesRubros(areaActual);
  const esLibre = rubrosHtml === null; // Logística

  div.innerHTML = `
    <div class="activity-head">
      <span class="activity-num">ACTIVIDAD ${activityCount}</span>
      <button type="button" class="icon-remove" title="Eliminar actividad">✕</button>
    </div>

    ${esLibre ? `
      <div class="field">
        <label>Descripción de la actividad</label>
        <textarea class="act-desc-libre" placeholder="Ej. Transporte de personal a plataforma APAIKA A, movilización de equipos..." ></textarea>
      </div>
    ` : `
      <div class="field">
        <label>Buscar rubro (Formulario 2)</label>
        <div class="rubro-buscar-wrap">
          <div class="rubro-buscar-fila">
            <input type="text" class="act-rubro-buscar" placeholder="🔍 Escribe para buscar: hormigón, cable, tubería...">
            <button type="button" class="rubro-limpiar" title="Limpiar rubro">🧹</button>
          </div>
          <div class="rubro-sugerencias" style="display:none;"></div>
        </div>
      </div>
      <div class="field">
        <label>O selecciónalo de la lista completa</label>
        <select class="act-rubro">${rubrosHtml}</select>
      </div>
      <div class="rubro-info" style="display:none;">
        <div class="rubro-desc"></div>
        <div class="rubro-meta"></div>
      </div>
      <div class="field campo-libre" style="display:none;">
        <label>Descripción libre</label>
        <textarea class="act-desc-libre" placeholder="Describe la actividad ejecutada..."></textarea>
      </div>
    `}

    <div class="field-grid cantidad-grid">
      <div class="field">
        <label>Cantidad ejecutada hoy</label>
        <input type="text" class="act-cant" inputmode="decimal" placeholder="Ej. 12.5 o 12,5">
      </div>
      <div class="field">
        <label>Unidad</label>
        <select class="act-unidad">${opcionesUnidad(null)}</select>
      </div>
    </div>
    <div class="rubro-alerta" style="display:none;"></div>

    <div class="subtareas-bloque">
      <div class="subtareas-titulo">Especificar a qué área corresponde la actividad ejecutada</div>
      <div class="subtareas-list"></div>
      <button type="button" class="btn-add btn-add-sub">+ Agregar subtarea</button>
    </div>
  `;

  // Eliminar actividad
  div.querySelector(".icon-remove").addEventListener("click", () => {
    div.remove();
    renumerarActividades();
  });

  // Alerta en vivo al escribir la cantidad
  div.querySelector(".act-cant").addEventListener("input", () => evaluarAlertaRubro(div));

  // Selección de rubro → mostrar descripción y fijar unidad
  const sel = div.querySelector(".act-rubro");
  if (sel) {
    const info = div.querySelector(".rubro-info");
    const infoDesc = div.querySelector(".rubro-desc");
    const infoMeta = div.querySelector(".rubro-meta");
    const campoLibre = div.querySelector(".campo-libre");
    const unidadSel = div.querySelector(".act-unidad");

    sel.addEventListener("change", () => {
      const val = sel.value;
      if (val === "__otro__") {
        info.style.display = "none";
        campoLibre.style.display = "block";
        unidadSel.disabled = false; // en OTRO sí pueden elegir la unidad
        unidadSel.classList.remove("bloqueada");
      } else if (val) {
        const rubro = buscarRubro(areaActual, val);
        campoLibre.style.display = "none";
        if (rubro) {
          info.style.display = "block";
          infoDesc.textContent = rubro.descripcion;
          const ac = acumuladoRubro(areaActual, rubro.codigo);
          const maxNum = parseFloat(String(rubro.cantidadContrato).replace(",", "."));
          const restante = (!isNaN(maxNum)) ? parseFloat((maxNum - ac.total).toFixed(2)) : null;
          const lineaAcum = ac.reportes > 0
            ? `📊 Acumulado ya reportado: <b>${ac.total} ${rubro.unidad}</b> (en ${ac.reportes} reporte${ac.reportes > 1 ? "s" : ""})`
            : `📊 Aún sin cantidades reportadas en este rubro`;
          const lineaRest = restante !== null
            ? ` · Restante: <b>${restante >= 0 ? restante : 0} ${rubro.unidad}</b>` : "";
          infoMeta.innerHTML = `Unidad: <b>${rubro.unidad}</b> · <b>Cantidad máxima del F2: ${rubro.cantidadContrato} ${rubro.unidad}</b><br>${lineaAcum}${lineaRest}`;
          unidadSel.innerHTML = opcionesUnidad(rubro.unidad);
          unidadSel.value = rubro.unidad;
          unidadSel.disabled = true; // la unidad del rubro es la del F2: no se cambia
          unidadSel.classList.add("bloqueada");
        }
      } else {
        info.style.display = "none";
        campoLibre.style.display = "none";
        unidadSel.disabled = false;
        unidadSel.classList.remove("bloqueada");
      }
      evaluarAlertaRubro(div);
    });

    // ─── Buscador con coincidencias en vivo ───
    const buscarInput = div.querySelector(".act-rubro-buscar");
    const sugerencias = div.querySelector(".rubro-sugerencias");

    const normalizar = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

    buscarInput.addEventListener("input", () => {
      const q = normalizar(buscarInput.value.trim());
      if (q.length < 2) {
        sugerencias.style.display = "none";
        sugerencias.innerHTML = "";
        return;
      }
      const coincidencias = rubrosDeOS(areaActual).filter((r) =>
        normalizar(r.codigo + " " + r.nombre + " " + r.descripcion).includes(q)
      ).slice(0, 25);

      if (coincidencias.length === 0) {
        sugerencias.innerHTML = `<div class="sug-vacio">Sin coincidencias. Prueba otra palabra o usa la opción OTRO en la lista.</div>`;
        sugerencias.style.display = "block";
        return;
      }

      sugerencias.innerHTML = coincidencias.map((r) => `
        <button type="button" class="sug-item" data-codigo="${r.codigo}">
          <span class="sug-codigo">${r.codigo}</span>
          <span class="sug-nombre">${r.nombre}</span>
        </button>
      `).join("");
      sugerencias.style.display = "block";

      sugerencias.querySelectorAll(".sug-item").forEach((btn) => {
        btn.addEventListener("click", () => {
          sel.value = btn.dataset.codigo;
          sel.dispatchEvent(new Event("change"));
          const rubro = buscarRubro(areaActual, btn.dataset.codigo);
          buscarInput.value = rubro ? `${rubro.codigo} · ${rubro.nombre}` : "";
          sugerencias.style.display = "none";
          sugerencias.innerHTML = "";
        });
      });
    });

    // Botón limpiar: borra búsqueda, selección, info y cantidad del rubro
    div.querySelector(".rubro-limpiar").addEventListener("click", () => {
      buscarInput.value = "";
      sugerencias.style.display = "none";
      sugerencias.innerHTML = "";
      sel.value = "";
      sel.dispatchEvent(new Event("change"));
      div.querySelector(".act-cant").value = "";
      unidadSel.innerHTML = opcionesUnidad(null);
      unidadSel.disabled = false;
      unidadSel.classList.remove("bloqueada");
      evaluarAlertaRubro(div);
      buscarInput.focus();
    });

    // Cerrar las sugerencias al tocar fuera
    document.addEventListener("click", (ev) => {
      if (!div.contains(ev.target)) {
        sugerencias.style.display = "none";
      }
    });

    // Si eligen directo de la lista, reflejarlo en el buscador
    sel.addEventListener("change", () => {
      if (sel.value && sel.value !== "__otro__") {
        const rubro = buscarRubro(areaActual, sel.value);
        if (rubro) buscarInput.value = `${rubro.codigo} · ${rubro.nombre}`;
      } else if (sel.value === "__otro__") {
        buscarInput.value = "";
      }
    });
  }

  // Subtareas
  const subList = div.querySelector(".subtareas-list");
  div.querySelector(".btn-add-sub").addEventListener("click", () => {
    const row = document.createElement("div");
    row.className = "subtarea-row";
    row.innerHTML = `
      <input type="text" class="sub-desc" placeholder="Descripción de la subtarea">
      <input type="text" class="sub-cant" inputmode="decimal" placeholder="Cant.">
      <select class="sub-unidad">${opcionesUnidad(null)}</select>
      <button type="button" class="icon-remove" title="Eliminar">✕</button>
    `;
    row.querySelector(".icon-remove").addEventListener("click", () => row.remove());
    subList.appendChild(row);
  });

  activitiesList.appendChild(div);
  return div;
}

// Estado de un rubro frente a su cantidad máxima del F2.
function estadoRubro(area, rubroCodigo, cantidadHoy) {
  const rubro = buscarRubro(area, rubroCodigo);
  if (!rubro) return null;
  const max = parseFloat(String(rubro.cantidadContrato).replace(",", "."));
  if (!max || isNaN(max)) return null;
  const acum = acumuladoRubro(area, rubroCodigo).total;
  const hoy = (cantidadHoy !== null && cantidadHoy !== undefined && !isNaN(cantidadHoy)) ? cantidadHoy : 0;
  const total = acum + hoy;
  const pct = (total / max) * 100;
  const r2 = (n) => parseFloat(n.toFixed(2));
  let nivel = "ok", texto = "";
  if (total > max) {
    nivel = "excede";
    texto = `⚠️ SUPERA la cantidad del F2: ${r2(total)} de ${r2(max)} ${rubro.unidad} (+${r2(total - max)}). Puedes enviarlo, pero revisa que sea correcto.`;
  } else if (total === max) {
    nivel = "completo";
    texto = `✅ Con esta cantidad se completa el 100% del rubro (${r2(total)} de ${r2(max)} ${rubro.unidad}).`;
  } else if (pct >= 90) {
    nivel = "cerca";
    texto = `⚠️ Se acerca al 100% del rubro: ${r2(total)} de ${r2(max)} ${rubro.unidad} (${r2(pct)}%). Restan ${r2(max - total)}.`;
  }
  return { nivel, texto, acum: r2(acum), hoy: r2(hoy), max: r2(max), pct: r2(pct), unidad: rubro.unidad };
}

function evaluarAlertaRubro(div) {
  const alerta = div.querySelector(".rubro-alerta");
  const sel = div.querySelector(".act-rubro");
  if (!alerta || !sel || !sel.value || sel.value === "__otro__") {
    if (alerta) { alerta.style.display = "none"; alerta.className = "rubro-alerta"; }
    return;
  }
  const cant = parseDecimal(div.querySelector(".act-cant").value);
  const est = estadoRubro(areaActual, sel.value, cant);
  if (!est || est.nivel === "ok") {
    alerta.style.display = "none";
    alerta.className = "rubro-alerta";
    return;
  }
  alerta.textContent = est.texto;
  alerta.className = "rubro-alerta " + est.nivel;
  alerta.style.display = "block";
}

function renumerarActividades() {
  const items = activitiesList.querySelectorAll(".activity-item");
  items.forEach((item, i) => {
    item.querySelector(".activity-num").textContent = "ACTIVIDAD " + (i + 1);
  });
  activityCount = items.length;
}

function reiniciarActividades() {
  activitiesList.innerHTML = "";
  activityCount = 0;
  agregarActividad();
}

document.getElementById("addActivity").addEventListener("click", agregarActividad);

function leerActividades() {
  const items = activitiesList.querySelectorAll(".activity-item");
  const resultado = [];
  items.forEach((item) => {
    const sel = item.querySelector(".act-rubro");
    const libre = item.querySelector(".act-desc-libre");
    const cant = parseDecimal(item.querySelector(".act-cant").value);
    const unidad = item.querySelector(".act-unidad").value;

    const subtareas = [];
    item.querySelectorAll(".subtarea-row").forEach((row) => {
      const d = row.querySelector(".sub-desc").value.trim();
      if (!d) return;
      const c = parseDecimal(row.querySelector(".sub-cant").value);
      subtareas.push({
        descripcion: d,
        cantidad: isNaN(c) ? null : c,
        unidad: row.querySelector(".sub-unidad").value
      });
    });

    let act = null;
    if (sel && sel.value && sel.value !== "__otro__") {
      const rubro = buscarRubro(areaActual, sel.value);
      if (rubro) {
        act = {
          tipo: "rubro",
          rubroCodigo: rubro.codigo,
          rubroNombre: rubro.nombre,
          rubroUnidadContrato: rubro.unidad,
          descripcion: "",
          cantidad: isNaN(cant) ? null : cant,
          unidad: unidad,
          subtareas: subtareas
        };
      }
    } else if ((sel && sel.value === "__otro__") || (!sel && libre)) {
      const texto = libre ? libre.value.trim() : "";
      if (texto) {
        act = {
          tipo: "libre",
          rubroCodigo: "",
          rubroNombre: "OTRO",
          rubroUnidadContrato: "",
          descripcion: texto,
          cantidad: isNaN(cant) ? null : cant,
          unidad: unidad,
          subtareas: subtareas
        };
      }
    }
    if (act) resultado.push(act);
  });
  return resultado;
}

/* ==========================================================
   6) PERSONAL Y EQUIPOS (catálogos filtrados por área)
   ========================================================== */
function renderizarCatalogo(catalogo, containerId, resumenId, unidad) {
  const container = document.getElementById(containerId);
  const resumen = document.getElementById(resumenId);
  container.innerHTML = "";

  catalogo.forEach((grupo) => {
    // Filtramos los cargos visibles en el área actual: si el cargo tiene
    // su propia lista "areas" se respeta; si no, hereda las del grupo.
    const visibles = grupo.items.filter((item) =>
      item.areas ? item.areas.includes(areaActual) : true
    );
    if (visibles.length === 0) return; // grupo sin cargos para esta área

    const groupEl = document.createElement("div");
    groupEl.className = "cat-group";
    groupEl.innerHTML = `
      <button type="button" class="cat-group-header">
        <span>${grupo.grupo}</span>
        <span class="group-count"></span>
        <span class="chev">▸</span>
      </button>
      <div class="cat-group-body">
        ${visibles.map((item) => `
          <div class="cat-row">
            <span class="cat-name">${item.nombre}</span>
            <input type="number" class="cat-qty" min="0" inputmode="numeric" placeholder="0" data-nombre="${item.nombre}">
          </div>
        `).join("")}
      </div>
    `;
    groupEl.querySelector(".cat-group-header").addEventListener("click", () => {
      groupEl.classList.toggle("open");
    });
    groupEl.querySelectorAll(".cat-qty").forEach((input) => {
      input.addEventListener("input", () => {
        const fila = input.closest(".cat-row");
        const val = parseInt(input.value, 10) || 0;
        fila.classList.toggle("has-qty", val > 0);
        actualizarContadores(container, resumen, unidad);
      });
    });
    container.appendChild(groupEl);
  });
  actualizarContadores(container, resumen, unidad);
}

function renderizarPersonalPorArea() {
  const filtrado = CATALOGO_PERSONAL.filter((g) => g.areas.includes(areaActual));
  renderizarCatalogo(filtrado, "personalCatalogo", "personalResumen", "personas");
}

function renderizarEquiposPorArea() {
  const filtrado = CATALOGO_EQUIPOS.filter((g) => g.areas.includes(areaActual));
  renderizarCatalogo(filtrado, "equiposCatalogo", "equiposResumen", "equipos");
}

function actualizarContadores(container, resumen, unidad) {
  let total = 0;
  container.querySelectorAll(".cat-group").forEach((groupEl) => {
    let subtotal = 0;
    groupEl.querySelectorAll(".cat-qty").forEach((input) => {
      subtotal += parseInt(input.value, 10) || 0;
    });
    const badge = groupEl.querySelector(".group-count");
    badge.textContent = subtotal;
    badge.classList.toggle("visible", subtotal > 0);
    total += subtotal;
  });
  resumen.textContent = `${total} ${unidad}`;
}

function leerCatalogo(containerId) {
  const inputs = document.querySelectorAll(`#${containerId} .cat-qty`);
  return Array.from(inputs)
    .map((i) => ({ nombre: i.dataset.nombre, cantidad: parseInt(i.value, 10) || 0 }))
    .filter((x) => x.cantidad > 0);
}

renderizarPersonalPorArea();
renderizarEquiposPorArea();

/* ==========================================================
   7) LISTAS SIMPLES: RECURSOS / ESTRATEGIA / PROGRAMADAS
   ========================================================== */
function crearListaSimple(containerId, placeholder) {
  const container = document.getElementById(containerId);
  return function agregarItem() {
    const row = document.createElement("div");
    row.className = "list-item-row";
    row.innerHTML = `
      <input type="text" class="list-item-input" placeholder="${placeholder}">
      <button type="button" class="icon-remove" title="Eliminar">✕</button>
    `;
    row.querySelector(".icon-remove").addEventListener("click", () => row.remove());
    container.appendChild(row);
  };
}

const agregarRecurso = crearListaSimple("recursosList", "Ej. Herramienta menor, andamios...");
const agregarProgramada = crearListaSimple("programadasList", "Ej. Hormigonado de losa de variadores...");

document.getElementById("addRecurso").addEventListener("click", agregarRecurso);
document.getElementById("addProgramada").addEventListener("click", agregarProgramada);

function leerListaSimple(containerId) {
  const inputs = document.querySelectorAll(`#${containerId} .list-item-input`);
  return Array.from(inputs).map((i) => i.value.trim()).filter((v) => v.length > 0);
}

function rellenarListaSimple(containerId, valores, agregarFn) {
  const container = document.getElementById(containerId);
  container.innerHTML = "";
  if (!valores || valores.length === 0) { agregarFn(); return; }
  valores.forEach((val) => {
    agregarFn();
    const inputs = container.querySelectorAll(".list-item-input");
    inputs[inputs.length - 1].value = val;
  });
}

reiniciarActividades();
agregarRecurso();
agregarProgramada();
actualizarSeccionesPorArea();

// ─── Clima: contador de horas en vivo ───
const climaInputs = ["climaSoleado", "climaNublado", "climaLluvioso"].map((id) => document.getElementById(id));
function actualizarClimaResumen() {
  const total = climaInputs.reduce((s, i) => s + (parseInt(i.value, 10) || 0), 0);
  document.getElementById("climaResumen").textContent = total + " h";
}
climaInputs.forEach((i) => i.addEventListener("input", actualizarClimaResumen));

function leerClima() {
  return {
    soleado: parseInt(document.getElementById("climaSoleado").value, 10) || 0,
    nublado: parseInt(document.getElementById("climaNublado").value, 10) || 0,
    lluvioso: parseInt(document.getElementById("climaLluvioso").value, 10) || 0
  };
}

function rellenarClima(clima) {
  document.getElementById("climaSoleado").value = clima && clima.soleado ? clima.soleado : "";
  document.getElementById("climaNublado").value = clima && clima.nublado ? clima.nublado : "";
  document.getElementById("climaLluvioso").value = clima && clima.lluvioso ? clima.lluvioso : "";
  actualizarClimaResumen();
}

/* ==========================================================
   8) GUARDAR (crear o actualizar)
   ========================================================== */
const rdoForm = document.getElementById("rdoForm");
const saveStatus = document.getElementById("saveStatus");
const saveBtn = document.getElementById("saveBtn");

function codigoDia(fechaISO) {
  const [y, m, d] = fechaISO.split("-");
  return y.slice(2) + m + d;
}

// El envío ahora tiene dos pasos: primero se valida y se muestra una
// previsualización completa; solo al confirmar se guarda en Firestore.
let datosPendientes = null;

function construirYValidar() {
  const esLogistica = areaActual === "Logística";
  const actividades = esLogistica ? [] : leerActividades();
  if (!esLogistica && actividades.length === 0) {
    mostrarEstado("Agrega al menos una actividad (rubro o descripción).", "err");
    return null;
  }

  // Ninguna actividad puede ir con monto 0: o tiene cantidad mayor a 0,
  // o tiene subtareas todas con cantidad mayor a 0.
  for (let i = 0; i < actividades.length; i++) {
    const a = actividades[i];
    const tieneCant = a.cantidad !== null && a.cantidad !== undefined;
    if (tieneCant && a.cantidad <= 0) {
      mostrarEstado(`La actividad ${i + 1} no puede tener cantidad 0. Coloca la cantidad ejecutada.`, "err");
      return null;
    }
    if (!tieneCant) {
      if ((a.subtareas || []).length === 0) {
        mostrarEstado(`Coloca la cantidad ejecutada en la actividad ${i + 1} (o desglósala en subtareas con cantidades).`, "err");
        return null;
      }
      const subMal = a.subtareas.some((s) => s.cantidad === null || s.cantidad === undefined || s.cantidad <= 0);
      if (subMal) {
        mostrarEstado(`Las subtareas de la actividad ${i + 1} deben tener cantidad mayor a 0.`, "err");
        return null;
      }
    }
  }
  if (esLogistica) {
    const hayDatos = leerCatalogo("personalCatalogo").length > 0 || leerCatalogo("equiposCatalogo").length > 0;
    if (!hayDatos) {
      mostrarEstado("Registra al menos personal o equipos.", "err");
      return null;
    }
  }

  // El clima es OBLIGATORIO (excepto Logística): al menos una condición con horas.
  const clima = esLogistica ? null : leerClima();
  if (!esLogistica) {
    const totalClima = clima.soleado + clima.nublado + clima.lluvioso;
    if (totalClima !== HORAS_JORNADA) {
      mostrarEstado(`El clima debe sumar exactamente ${HORAS_JORNADA} horas de jornada (ahora suma ${totalClima} h).`, "err");
      document.getElementById("cardClima").scrollIntoView({ behavior: "smooth", block: "center" });
      return null;
    }
  }

  const fecha = document.getElementById("fecha").value;
  return {
    area: areaActual,
    fecha: fecha,
    dia: codigoDia(fecha),
    proyecto: proyectoDeOS(selContrato.value),
    bloque: selBloque.value,
    contrato: selContrato.value,
    plataforma: selPlataforma.value,
    actividades: actividades,
    personal: leerCatalogo("personalCatalogo"),
    equipos: leerCatalogo("equiposCatalogo"),
    recursos: esLogistica ? [] : leerListaSimple("recursosList"),
    programadas: esLogistica ? [] : leerListaSimple("programadasList"),
    clima: clima
  };
}

const previewOverlay = document.getElementById("previewOverlay");
const previewContent = document.getElementById("previewContent");

function listaPreview(titulo, arr, fmt) {
  if (!arr || arr.length === 0) return "";
  return `<h3>${titulo}</h3><ul>${arr.map(fmt).join("")}</ul>`;
}

function alertaPreviewHtml(a) {
  if (a.tipo !== "rubro") return "";
  const est = estadoRubro(areaActual, a.rubroCodigo, a.cantidad);
  if (!est || est.nivel === "ok") return "";
  return `<div class="rubro-alerta ${est.nivel}" style="display:block;margin-top:6px;">${est.texto}</div>`;
}

function mostrarPrevisualizacion(datos) {
  const actividadesHtml = (datos.actividades || []).map((a, i) => actividadHtml(a, i) + alertaPreviewHtml(a)).join("");
  const hayExceso = (datos.actividades || []).some((a) => {
    if (a.tipo !== "rubro") return false;
    const est = estadoRubro(areaActual, a.rubroCodigo, a.cantidad);
    return est && est.nivel === "excede";
  });

  previewContent.innerHTML = `
    ${hayExceso ? `<div class="rubro-alerta excede" style="display:block;margin-bottom:12px;">⚠️ Una o más actividades SUPERAN la cantidad máxima del F2. Puedes enviar el reporte, pero confirma que las cantidades sean correctas.</div>` : ""}
    <span class="ticket-area">${datos.area}</span>
    <div class="ticket-meta" style="margin-top:6px;">
      <b>OS ${escapeHtml(datos.contrato)}</b> · Bloque ${escapeHtml(datos.bloque)}<br>
      Plataforma ${escapeHtml(datos.plataforma)} · ${datos.fecha}
      ${rdoEnEdicion ? `<br><b>✏️ Editando el reporte ${rdoEnEdicion.codigo || ""}</b>` : ""}
    </div>
    ${actividadesHtml ? `<h3>Actividades</h3>${actividadesHtml}` : ""}
    ${listaPreview("Personal", datos.personal, (p) => `<li>${escapeHtml(p.nombre)} — <b>${p.cantidad}</b></li>`)}
    ${listaPreview("Equipos", datos.equipos, (e) => `<li>${escapeHtml(e.nombre)} — <b>${e.cantidad}</b></li>`)}
    ${listaPreview("Recursos adicionales", datos.recursos, (r) => `<li>${escapeHtml(r)}</li>`)}
    ${listaPreview("Actividades programadas — siguiente día", datos.programadas, (r) => `<li>${escapeHtml(r)}</li>`)}
    ${datos.clima ? `<h3>Clima</h3>
    <p>☀️ Soleado: <b>${datos.clima.soleado} h</b> · ☁️ Nublado: <b>${datos.clima.nublado} h</b> · 🌧️ Lluvioso: <b>${datos.clima.lluvioso} h</b></p>` : ""}
  `;
  previewOverlay.classList.add("active");
}

rdoForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const datos = construirYValidar();
  if (!datos) return;
  datosPendientes = datos;
  mostrarPrevisualizacion(datos);
});

document.getElementById("previewCancelar").addEventListener("click", () => {
  previewOverlay.classList.remove("active");
  datosPendientes = null;
});
previewOverlay.addEventListener("click", (e) => {
  if (e.target === previewOverlay) {
    previewOverlay.classList.remove("active");
    datosPendientes = null;
  }
});

document.getElementById("previewConfirmar").addEventListener("click", async () => {
  if (!datosPendientes) return;
  const datos = datosPendientes;
  datosPendientes = null;
  previewOverlay.classList.remove("active");

  saveBtn.disabled = true;
  saveBtn.textContent = rdoEnEdicion ? "Guardando cambios..." : "Guardando...";

  try {
    if (rdoEnEdicion) {
      const idEdit = rdoEnEdicion.id;
      const codigoEdit = rdoEnEdicion.codigo || "";
      await updateDoc(doc(db, "rdos", idEdit), datos);
      // Sincronizar caché del acumulado
      const idx = cacheRdos.findIndex((r) => r.id === idEdit);
      if (idx !== -1) cacheRdos[idx] = { id: idEdit, codigo: codigoEdit, ...datos };
      const textoWsp = formatoWhatsApp({ ...datos, codigo: codigoEdit });
      rdoEnEdicion = null;
      saveBtn.textContent = "Guardar RDO";
      mostrarEstado(`Cambios guardados en ${codigoEdit} ✓`, "ok");
      resetearFormulario();
      abrirModalWhatsApp(textoWsp, true);
      if (proyectosDesbloqueados.has(proyectoActual)) cargarConsulta();
    } else {
      const existentes = await getDocs(query(collection(db, "rdos"), where("fecha", "==", datos.fecha)));
      const consecutivo = existentes.size;
      const codigo = `${datos.dia}-${consecutivo}`;
      datos.codigo = codigo;
      datos.creadoEn = serverTimestamp();
      const ref = await addDoc(collection(db, "rdos"), datos);
      // Sincronizar caché del acumulado
      cacheRdos.push({ id: ref.id, ...datos });
      const textoWsp = formatoWhatsApp(datos);
      mostrarEstado(`RDO ${codigo} guardado correctamente ✓`, "ok");
      resetearFormulario();
      abrirModalWhatsApp(textoWsp, true);
    }
  } catch (err) {
    console.error(err);
    mostrarEstado("No se pudo guardar. Revisa tu conexión e intenta de nuevo.", "err");
  } finally {
    saveBtn.disabled = false;
    if (!rdoEnEdicion) saveBtn.textContent = "Guardar RDO";
  }
});

function mostrarEstado(msg, tipo) {
  saveStatus.textContent = msg;
  saveStatus.className = "save-status " + tipo;
  setTimeout(() => { saveStatus.textContent = ""; saveStatus.className = "save-status"; }, 6000);
}

function resetearFormulario() {
  document.getElementById("fecha").valueAsDate = new Date();
  poblarBloques();
  prevBloque = selBloque.value;
  prevContrato = selContrato.value;
  reiniciarActividades();
  rellenarListaSimple("recursosList", [], agregarRecurso);
  rellenarListaSimple("programadasList", [], agregarProgramada);
  rellenarClima(null);
  renderizarPersonalPorArea();
  renderizarEquiposPorArea();
  actualizarSeccionesPorArea();
}

/* ==========================================================
   9) CONSULTA (carpetas por día, filtros fecha/código)
   ========================================================== */
const rdoResults = document.getElementById("rdoResults");
let todosLosRdos = [];

async function cargarConsulta() {
  rdoResults.innerHTML = `<div class="empty-state">Cargando reportes...</div>`;
  try {
    const q = query(collection(db, "rdos"), orderBy("creadoEn", "desc"));
    const snap = await getDocs(q);
    todosLosRdos = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    consultaCargada = true;
    renderizarPlataformaTabs();
    renderResultados(listaDelProyecto());
  } catch (err) {
    console.error(err);
    rdoResults.innerHTML = `<div class="empty-state">No se pudieron cargar los reportes. Revisa tu conexión.</div>`;
  }
}

function listaDelProyecto() {
  return todosLosRdos.filter((r) => {
    if (proyectoDe(r) !== proyectoActual) return false;
    if (plataformaActual === "__todas__") return true;
    return plataformaDe(r) === plataformaActual;
  });
}

function renderResultados(lista) {
  if (lista.length === 0) {
    rdoResults.innerHTML = `
      <div class="empty-state">
        <div class="icon">📋</div>
        No hay reportes que coincidan con la búsqueda.
      </div>`;
    return;
  }

  if (plataformaActual === "__todas__") {
    // Ordenado por plataforma: una sección por cada plataforma del proyecto
    const plats = plataformasDeProyecto(proyectoActual).concat(["__otras__"]);
    rdoResults.innerHTML = plats.map((p) => {
      const sub = lista.filter((r) => plataformaDe(r) === p);
      if (sub.length === 0) return "";
      const titulo = p === "__otras__" ? "Otras / sin plataforma" : p;
      return `
        <div class="plat-seccion">
          <div class="plat-seccion-header">📍 ${escapeHtml(titulo)} <span class="plat-count">${sub.length}</span></div>
          ${carpetasPorDiaHtml(sub)}
        </div>`;
    }).join("");
  } else {
    rdoResults.innerHTML = carpetasPorDiaHtml(lista);
  }

  rdoResults.querySelectorAll(".rdo-ticket").forEach((el) => {
    el.addEventListener("click", () => mostrarDetalle(el.dataset.id));
  });
}

function carpetasPorDiaHtml(lista) {
  const porDia = {};
  lista.forEach((rdo) => {
    const dia = rdo.dia || (rdo.fecha ? codigoDia(rdo.fecha) : "sin-fecha");
    if (!porDia[dia]) porDia[dia] = [];
    porDia[dia].push(rdo);
  });

  const dias = Object.keys(porDia).sort((a, b) => b.localeCompare(a));

  return dias.map((dia) => `
    <div class="day-folder">
      <div class="day-folder-header">
        <span class="day-folder-icon">📁</span>
        <span class="day-folder-code">${dia}</span>
        <span class="day-folder-date">${porDia[dia][0].fecha || ""}</span>
        <span class="day-folder-count">${porDia[dia].length} reporte(s)</span>
      </div>
      ${porDia[dia].map((rdo) => `
        <div class="rdo-ticket" data-id="${rdo.id}">
          <div class="ticket-strip" data-area="${rdo.area}"></div>
          <div class="ticket-body">
            <div class="ticket-top">
              <span class="ticket-area">${rdo.area || "—"}</span>
              <span class="ticket-date">${rdo.codigo || ""}</span>
            </div>
            <div class="ticket-meta">
              <b>OS ${rdo.contrato || "—"}</b> · Bloque ${rdo.bloque || "—"}<br>
              Plataforma ${rdo.plataforma || "—"}
            </div>
            <span class="ticket-count">${(rdo.actividades || []).length} actividad(es)</span>
          </div>
        </div>
      `).join("")}
    </div>
  `).join("");
}

document.getElementById("btnBuscar").addEventListener("click", () => {
  const fFecha = document.getElementById("filterFecha").value;
  const fCodigo = document.getElementById("filterCodigo").value.trim().toLowerCase();

  const filtrados = listaDelProyecto().filter((rdo) => {
    if (fFecha && rdo.fecha !== fFecha) return false;
    if (fCodigo) {
      const cod = (rdo.codigo || "").toLowerCase();
      const dia = (rdo.dia || "").toLowerCase();
      if (!cod.includes(fCodigo) && !dia.includes(fCodigo)) return false;
    }
    return true;
  });

  renderResultados(filtrados);
});

/* ==========================================================
   10) DETALLE + EDITAR + ELIMINAR
   ========================================================== */
const detailOverlay = document.getElementById("detailOverlay");
const detailContent = document.getElementById("detailContent");
document.getElementById("detailClose").addEventListener("click", () => detailOverlay.classList.remove("active"));
detailOverlay.addEventListener("click", (e) => {
  if (e.target === detailOverlay) detailOverlay.classList.remove("active");
});

function actividadHtml(a, i) {
  const titulo = a.tipo === "rubro"
    ? `<b>${escapeHtml(a.rubroCodigo)}</b> · ${escapeHtml(a.rubroNombre)}`
    : `<b>OTRO</b> · ${escapeHtml(a.descripcion)}`;
  const cant = (a.cantidad !== null && a.cantidad !== undefined && a.cantidad !== "")
    ? `Cantidad: <b>${a.cantidad} ${escapeHtml(a.unidad || "")}</b> · ` : "";
  const subs = (a.subtareas || []).length
    ? `<ul class="det-subs">${a.subtareas.map((s) =>
        `<li>${escapeHtml(s.descripcion)}${s.cantidad !== null && s.cantidad !== undefined ? ` — <b>${s.cantidad} ${escapeHtml(s.unidad || "")}</b>` : ""}</li>`
      ).join("")}</ul>` : "";
  return `
    <div class="detail-activity">
      <div>Actividad ${i + 1}: ${titulo}</div>
      <div class="det-line">${cant}${(a.avance !== undefined && a.avance !== null) ? `Avance: <b>${a.avance}%</b>` : ""}</div>
      ${subs}
    </div>`;
}

function mostrarDetalle(id) {
  const rdo = todosLosRdos.find((r) => r.id === id);
  if (!rdo) return;

  const actividadesHtml = (rdo.actividades || []).map(actividadHtml).join("") || "<p>Sin actividades registradas.</p>";

  const listaSimpleHtml = (arr, vacio) => (arr || []).length
    ? `<ul>${arr.map((r) => `<li>${escapeHtml(typeof r === "string" ? r : (r.nombre + " — " + r.cantidad))}</li>`).join("")}</ul>`
    : `<p>${vacio}</p>`;

  const personalHtml = (rdo.personal || []).length
    ? `<ul>${rdo.personal.map((p) => `<li>${escapeHtml(p.nombre)} — <b>${p.cantidad}</b></li>`).join("")}</ul>`
    : "<p>No se registró personal.</p>";

  const equiposHtml = (rdo.equipos || []).length
    ? `<ul>${rdo.equipos.map((e) => `<li>${escapeHtml(e.nombre)} — <b>${e.cantidad}</b></li>`).join("")}</ul>`
    : "<p>No se registraron equipos.</p>";

  detailContent.innerHTML = `
    <div class="detail-actions">
      <button class="btn btn-primary" id="btnExportPdf">Exportar PDF</button>
      <button class="btn btn-ghost" id="btnCopiarWsp">📲 WhatsApp</button>
      <button class="btn btn-ghost" id="btnEditar">Editar</button>
      <button class="btn btn-danger-outline" id="btnEliminar">Eliminar</button>
    </div>
    <div style="height:14px"></div>
    <span class="ticket-area">${rdo.area}</span>
    <span class="ticket-date" style="margin-left:8px;">${rdo.codigo || ""}</span>
    <div class="ticket-meta" style="margin-top:6px;">
      <b>OS ${escapeHtml(rdo.contrato || "")}</b> · Bloque ${escapeHtml(rdo.bloque || "")}<br>
      Plataforma ${escapeHtml(rdo.plataforma || "")} · ${rdo.fecha || ""}
    </div>
    <h3>Actividades</h3>
    ${actividadesHtml}
    <h3>Personal</h3>
    ${personalHtml}
    <h3>Equipos</h3>
    ${equiposHtml}
    <h3>Recursos adicionales</h3>
    ${listaSimpleHtml(rdo.recursos, "No se registraron recursos.")}
    ${(rdo.estrategia || []).length ? `<h3>Estrategia</h3>${listaSimpleHtml(rdo.estrategia, "")}` : ""}
    <h3>Actividades programadas — siguiente día</h3>
    ${listaSimpleHtml(rdo.programadas, "No se registraron actividades programadas.")}
    ${rdo.clima ? `<h3>Clima</h3>
    <p>☀️ Soleado: <b>${rdo.clima.soleado || 0} h</b> · ☁️ Nublado: <b>${rdo.clima.nublado || 0} h</b> · 🌧️ Lluvioso: <b>${rdo.clima.lluvioso || 0} h</b></p>` : ""}
    ${rdo.observaciones ? `<h3>Observaciones</h3><p>${escapeHtml(rdo.observaciones)}</p>` : ""}
  `;
  document.getElementById("btnExportPdf").addEventListener("click", () => exportarPdf(rdo));
  document.getElementById("btnCopiarWsp").addEventListener("click", () => {
    abrirModalWhatsApp(formatoWhatsApp(rdo), false);
  });
  document.getElementById("btnEditar").addEventListener("click", () => editarRdo(rdo));
  document.getElementById("btnEliminar").addEventListener("click", () => eliminarRdo(rdo));
  detailOverlay.classList.add("active");
}

async function eliminarRdo(rdo) {
  const ok = confirm(`¿Eliminar el reporte ${rdo.codigo || ""} (${rdo.area})?\n\nEsta acción no se puede deshacer.`);
  if (!ok) return;
  try {
    await deleteDoc(doc(db, "rdos", rdo.id));
    detailOverlay.classList.remove("active");
    todosLosRdos = todosLosRdos.filter((r) => r.id !== rdo.id);
    cacheRdos = cacheRdos.filter((r) => r.id !== rdo.id);
    renderizarPlataformaTabs();
    renderResultados(listaDelProyecto());
  } catch (err) {
    console.error(err);
    alert("No se pudo eliminar. Revisa tu conexión e intenta de nuevo.");
  }
}

function editarRdo(rdo) {
  rdoEnEdicion = rdo;
  detailOverlay.classList.remove("active");

  navButtons.forEach((b) => b.classList.remove("active"));
  document.getElementById("navNuevo").classList.add("active");
  document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
  document.getElementById("viewNuevo").classList.add("active");

  // Área
  areaActual = rdo.area;
  areaTabs.forEach((t) => t.classList.toggle("active", t.dataset.area === rdo.area));
  areaBadge.textContent = "Área: " + rdo.area;
  renderizarPersonalPorArea();
  renderizarEquiposPorArea();

  // Fecha + ubicación en cascada
  document.getElementById("fecha").value = rdo.fecha || "";
  poblarBloques();
  if (rdo.bloque) { selBloque.value = rdo.bloque; poblarContratos(); }
  if (rdo.contrato) { selContrato.value = rdo.contrato; poblarPlataformas(); }
  if (rdo.plataforma) selPlataforma.value = rdo.plataforma;
  prevBloque = selBloque.value;
  prevContrato = selContrato.value;

  rellenarClima(rdo.clima);
  actualizarSeccionesPorArea();

  // Actividades
  activitiesList.innerHTML = "";
  activityCount = 0;
  const acts = rdo.actividades || [];
  if (acts.length === 0) { agregarActividad(); }
  acts.forEach((a) => {
    const div = agregarActividad();
    const sel = div.querySelector(".act-rubro");
    const libre = div.querySelector(".act-desc-libre");
    if (a.tipo === "rubro" && sel) {
      sel.value = a.rubroCodigo;
      sel.dispatchEvent(new Event("change"));
    } else {
      if (sel) { sel.value = "__otro__"; sel.dispatchEvent(new Event("change")); }
      const libreCampo = div.querySelector(".act-desc-libre");
      if (libreCampo) libreCampo.value = a.descripcion || "";
    }
    if (a.cantidad !== null && a.cantidad !== undefined) div.querySelector(".act-cant").value = a.cantidad;
    evaluarAlertaRubro(div);
    const uniSel = div.querySelector(".act-unidad");
    if (a.unidad) {
      if (![...uniSel.options].some((o) => o.value === a.unidad)) {
        uniSel.insertAdjacentHTML("afterbegin", `<option value="${a.unidad}">${a.unidad}</option>`);
      }
      uniSel.value = a.unidad;
    }
    // Subtareas
    (a.subtareas || []).forEach((s) => {
      div.querySelector(".btn-add-sub").click();
      const rows = div.querySelectorAll(".subtarea-row");
      const row = rows[rows.length - 1];
      row.querySelector(".sub-desc").value = s.descripcion || "";
      if (s.cantidad !== null && s.cantidad !== undefined) row.querySelector(".sub-cant").value = s.cantidad;
      const su = row.querySelector(".sub-unidad");
      if (s.unidad) {
        if (![...su.options].some((o) => o.value === s.unidad)) {
          su.insertAdjacentHTML("afterbegin", `<option value="${s.unidad}">${s.unidad}</option>`);
        }
        su.value = s.unidad;
      }
    });
  });

  // Personal / equipos
  rellenarCatalogo("personalCatalogo", "personalResumen", "personas", rdo.personal || []);
  rellenarCatalogo("equiposCatalogo", "equiposResumen", "equipos", rdo.equipos || []);

  // Listas simples
  rellenarListaSimple("recursosList", rdo.recursos || [], agregarRecurso);
  rellenarListaSimple("programadasList", rdo.programadas || [], agregarProgramada);

  saveBtn.textContent = "Guardar cambios";
  window.scrollTo(0, 0);
  mostrarEstado(`Editando reporte ${rdo.codigo || ""}. Al guardar se actualizará.`, "ok");
}

function rellenarCatalogo(containerId, resumenId, unidad, datos) {
  const container = document.getElementById(containerId);
  datos.forEach((d) => {
    const input = container.querySelector(`.cat-qty[data-nombre="${CSS.escape(d.nombre)}"]`);
    if (input) {
      input.value = d.cantidad;
      input.closest(".cat-row").classList.add("has-qty");
      input.closest(".cat-group").classList.add("open");
    }
  });
  actualizarContadores(container, document.getElementById(resumenId), unidad);
}

/* ==========================================================
   11) EXPORTAR PDF
   ========================================================== */
function exportarPdf(rdo) {
  const filas = (arr, fmt) => (arr || []).map(fmt).join("");

  const filasActividades = (rdo.actividades || []).map((a, i) => {
    const nombre = a.tipo === "rubro"
      ? `${escapeHtml(a.rubroCodigo)} — ${escapeHtml(a.rubroNombre)}`
      : `OTRO — ${escapeHtml(a.descripcion)}`;
    const cant = (a.cantidad !== null && a.cantidad !== undefined && a.cantidad !== "")
      ? `${a.cantidad} ${escapeHtml(a.unidad || "")}` : "—";
    const subFilas = (a.subtareas || []).map((s) => `
      <tr class="sub">
        <td></td>
        <td>↳ ${escapeHtml(s.descripcion)}</td>
        <td class="num">${s.cantidad !== null && s.cantidad !== undefined ? s.cantidad + " " + escapeHtml(s.unidad || "") : "—"}</td>
        <td class="num"></td>
      </tr>`).join("");
    return `
      <tr>
        <td class="num">${i + 1}</td>
        <td>${nombre}</td>
        <td class="num">${cant}</td>
        <td class="num">${(a.avance !== undefined && a.avance !== null) ? a.avance + "%" : "—"}</td>
      </tr>${subFilas}`;
  }).join("");

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<title>RDO ${rdo.codigo || ""} — ${rdo.area}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #1B2027; margin: 32px; font-size: 12px; }
  .head { border-bottom: 4px solid #F2A900; padding-bottom: 12px; margin-bottom: 18px;
          display: flex; justify-content: space-between; align-items: flex-end; }
  .head h1 { margin: 0; font-size: 19px; letter-spacing: 1px; }
  .head .code { font-family: 'Courier New', monospace; font-size: 15px; font-weight: bold; }
  .meta { width: 100%; border-collapse: collapse; margin-bottom: 18px; }
  .meta td { border: 1px solid #C9CDD2; padding: 6px 10px; }
  .meta td.label { background: #F4F5F2; font-weight: bold; width: 22%; text-transform: uppercase; font-size: 10px; }
  h2 { font-size: 12.5px; text-transform: uppercase; letter-spacing: 0.5px;
       border-left: 5px solid #F2A900; padding-left: 8px; margin: 18px 0 8px; }
  table.data { width: 100%; border-collapse: collapse; }
  table.data th, table.data td { border: 1px solid #C9CDD2; padding: 5px 8px; text-align: left; vertical-align: top; }
  table.data th { background: #1B2027; color: #fff; font-size: 10px; text-transform: uppercase; }
  td.num { text-align: center; white-space: nowrap; }
  tr.sub td { border-top: none; color: #444; font-size: 11px; background: #FAFAF8; }
  ul { margin: 4px 0; padding-left: 20px; }
  li { margin-bottom: 3px; }
  .obs { border: 1px solid #C9CDD2; padding: 10px; min-height: 40px; background: #FAFAF8; }
  .foot { margin-top: 28px; font-size: 10px; color: #6B7280; border-top: 1px solid #C9CDD2; padding-top: 8px; }
  @media print { body { margin: 10mm; } }
</style>
</head>
<body>
  <div class="head">
    <h1>REPORTE DIARIO DE OBRA</h1>
    <span class="code">RDO ${escapeHtml(rdo.codigo || "")}</span>
  </div>

  <table class="meta">
    <tr><td class="label">Fecha</td><td>${rdo.fecha || ""}</td>
        <td class="label">Área</td><td>${escapeHtml(rdo.area || "")}</td></tr>
    <tr><td class="label">Orden de Servicio</td><td>${escapeHtml(rdo.contrato || "")}</td>
        <td class="label">Bloque</td><td>${escapeHtml(rdo.bloque || "")}</td></tr>
    <tr><td class="label">Plataforma</td><td colspan="3">${escapeHtml(rdo.plataforma || "")}</td></tr>
  </table>

  <h2>Actividades ejecutadas</h2>
  <table class="data">
    <tr><th>#</th><th>Rubro / Actividad</th><th>Cantidad</th><th>Avance</th></tr>
    ${filasActividades || '<tr><td colspan="4">Sin actividades.</td></tr>'}
  </table>

  <h2>Personal</h2>
  ${(rdo.personal || []).length ? `<table class="data">
    <tr><th>Cargo</th><th>Cantidad</th></tr>
    ${filas(rdo.personal, (p) => `<tr><td>${escapeHtml(p.nombre)}</td><td class="num">${p.cantidad}</td></tr>`)}
  </table>` : "<p>No se registró personal.</p>"}

  <h2>Equipos</h2>
  ${(rdo.equipos || []).length ? `<table class="data">
    <tr><th>Equipo</th><th>Cantidad</th></tr>
    ${filas(rdo.equipos, (e) => `<tr><td>${escapeHtml(e.nombre)}</td><td class="num">${e.cantidad}</td></tr>`)}
  </table>` : "<p>No se registraron equipos.</p>"}

  ${(rdo.recursos || []).length ? `<h2>Recursos adicionales</h2><ul>${filas(rdo.recursos, (r) => `<li>${escapeHtml(r)}</li>`)}</ul>` : ""}

  ${(rdo.estrategia || []).length ? `<h2>Estrategia</h2><ul>${filas(rdo.estrategia, (r) => `<li>${escapeHtml(r)}</li>`)}</ul>` : ""}

  ${(rdo.programadas || []).length ? `<h2>Actividades programadas — siguiente día</h2><ul>${filas(rdo.programadas, (r) => `<li>${escapeHtml(r)}</li>`)}</ul>` : ""}

  ${rdo.clima ? `<h2>Clima</h2>
  <table class="data">
    <tr><th>Soleado</th><th>Nublado</th><th>Lluvioso</th></tr>
    <tr><td class="num">${rdo.clima.soleado || 0} h</td><td class="num">${rdo.clima.nublado || 0} h</td><td class="num">${rdo.clima.lluvioso || 0} h</td></tr>
  </table>` : ""}

  ${rdo.observaciones ? `<h2>Observaciones</h2><div class="obs">${escapeHtml(rdo.observaciones)}</div>` : ""}

  <div class="foot">Generado desde la plataforma RDO APAIKA · ${new Date().toLocaleString("es-EC")}</div>

  <script>window.onload = () => { window.print(); };<\/script>
</body>
</html>`;

  const win = window.open("", "_blank");
  if (!win) {
    alert("El navegador bloqueó la ventana del PDF. Permite ventanas emergentes para este sitio e intenta de nuevo.");
    return;
  }
  win.document.write(html);
  win.document.close();
}

function escapeHtml(str) {
  if (!str) return "";
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

/* ==========================================================
   12) FORMATO WHATSAPP Y COPIA AL PORTAPAPELES
   ========================================================== */
function fechaBonita(fechaISO) {
  if (!fechaISO) return "";
  const [y, m, d] = fechaISO.split("-");
  return `${d}/${m}/${y}`;
}

function formatoWhatsApp(rdo) {
  const L = [];
  L.push(`*RDO ${rdo.codigo || ""} · ÁREA ${(rdo.area || "").toUpperCase()}*`);
  L.push(`📅 ${fechaBonita(rdo.fecha)}`);
  L.push(`📄 OS ${rdo.contrato || ""} · Bloque ${rdo.bloque || ""}`);
  L.push(`📍 Plataforma ${rdo.plataforma || ""}`);

  if ((rdo.actividades || []).length) {
    L.push("");
    L.push("*ACTIVIDADES EJECUTADAS*");
    rdo.actividades.forEach((a) => {
      const cant = (a.cantidad !== null && a.cantidad !== undefined && a.cantidad !== "")
        ? ` — ${a.cantidad} ${a.unidad || ""}` : "";
      if (a.tipo === "rubro") {
        L.push(`▪️ ${a.rubroCodigo} · ${a.rubroNombre}${cant}`);
      } else {
        L.push(`▪️ ${a.descripcion}${cant}`);
      }
      if (a.avance !== undefined && a.avance !== null) L.push(`   Avance: ${a.avance}%`);
      (a.subtareas || []).forEach((s) => {
        const sc = (s.cantidad !== null && s.cantidad !== undefined) ? ` — ${s.cantidad} ${s.unidad || ""}` : "";
        L.push(`   ↳ ${s.descripcion}${sc}`);
      });
    });
  }

  if ((rdo.personal || []).length) {
    const totalP = rdo.personal.reduce((s, p) => s + (p.cantidad || 0), 0);
    L.push("");
    L.push(`*PERSONAL* (${totalP})`);
    rdo.personal.forEach((p) => L.push(`▪️ ${p.nombre} — ${p.cantidad}`));
  }

  if ((rdo.equipos || []).length) {
    const totalE = rdo.equipos.reduce((s, e) => s + (e.cantidad || 0), 0);
    L.push("");
    L.push(`*EQUIPOS* (${totalE})`);
    rdo.equipos.forEach((e) => L.push(`▪️ ${e.nombre} — ${e.cantidad}`));
  }

  if ((rdo.recursos || []).length) {
    L.push("");
    L.push("*RECURSOS ADICIONALES*");
    rdo.recursos.forEach((r) => L.push(`▪️ ${r}`));
  }

  if ((rdo.estrategia || []).length) {
    L.push("");
    L.push("*ESTRATEGIA*");
    rdo.estrategia.forEach((r) => L.push(`▪️ ${r}`));
  }

  if ((rdo.programadas || []).length) {
    L.push("");
    L.push("*ACTIVIDADES PROGRAMADAS — SIGUIENTE DÍA*");
    rdo.programadas.forEach((r) => L.push(`▪️ ${r}`));
  }

  if (rdo.clima) {
    L.push("");
    L.push("*CLIMA*");
    L.push(`☀️ Soleado: ${rdo.clima.soleado || 0} h · ☁️ Nublado: ${rdo.clima.nublado || 0} h · 🌧️ Lluvioso: ${rdo.clima.lluvioso || 0} h`);
  }

  if (rdo.observaciones) {
    L.push("");
    L.push("*OBSERVACIONES*");
    L.push(rdo.observaciones);
  }

  return L.join("\n");
}

/* Modal para enviar por WhatsApp. Funciona aunque el portapapeles falle:
   - "Abrir en WhatsApp" usa el enlace oficial wa.me con el texto ya escrito.
   - "Compartir" usa el menú nativo del celular (si existe).
   - "Copiar" intenta el portapapeles; si falla, el texto queda seleccionado
     para copiarlo a mano. */
const wspOverlay = document.getElementById("wspOverlay");
const wspTexto = document.getElementById("wspTexto");
const wspEstado = document.getElementById("wspEstado");
const wspCompartirBtn = document.getElementById("wspCompartir");
let textoWspActual = "";

async function abrirModalWhatsApp(texto, intentarCopiar) {
  textoWspActual = texto;
  wspTexto.value = texto;
  wspCompartirBtn.style.display = navigator.share ? "inline-flex" : "none";
  wspEstado.innerHTML = "Toca <b>Abrir en WhatsApp</b> y el reporte aparecerá listo para enviar. También puedes copiarlo o compartirlo.";
  wspOverlay.classList.add("active");
  if (intentarCopiar) {
    const ok = await copiarTexto(texto);
    if (ok) wspEstado.innerHTML = "✅ Ya está copiado en tu portapapeles. Si al pegar no aparece, toca <b>Abrir en WhatsApp</b>.";
  }
}

document.getElementById("wspAbrir").addEventListener("click", () => {
  const url = "https://wa.me/?text=" + encodeURIComponent(textoWspActual);
  window.open(url, "_blank");
});

document.getElementById("wspCopiar").addEventListener("click", async (ev) => {
  const btn = ev.currentTarget;
  const ok = await copiarTexto(textoWspActual);
  if (ok) {
    btn.textContent = "✅ Copiado";
  } else {
    btn.textContent = "Selecciona y copia el texto";
    wspTexto.focus();
    wspTexto.select();
  }
  setTimeout(() => { btn.textContent = "📋 Copiar"; }, 2500);
});

wspCompartirBtn.addEventListener("click", async () => {
  try {
    await navigator.share({ text: textoWspActual });
  } catch (e) { /* el usuario canceló */ }
});

document.getElementById("wspCerrar").addEventListener("click", () => wspOverlay.classList.remove("active"));
wspOverlay.addEventListener("click", (e) => { if (e.target === wspOverlay) wspOverlay.classList.remove("active"); });

async function copiarTexto(texto) {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch (err) {
    // Respaldo para navegadores que bloquean el portapapeles
    try {
      const ta = document.createElement("textarea");
      ta.value = texto;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch (e2) {
      return false;
    }
  }
}
