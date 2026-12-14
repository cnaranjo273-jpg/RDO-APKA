// js/catalogos.js
// Catálogos del sistema RDO para la OS 153667 — APAIKA A, Bloque 31.
// Fuente: Alcance de la OS 153667 (sección 10.1 Equipos / Personal y
// personal mínimo de campo) y Formulario N° 2.
//
// PERSONAL: cada grupo tiene "areas" (dónde aparece el grupo) y cada
// cargo puede tener su propia lista "areas" para afinar por disciplina.
// Si un cargo no tiene "areas", hereda las del grupo.
//
// Reglas:
//  - Logística SOLO registra personal, equipos y actividades libres (sin rubros).
//  - Cada disciplina ve solo sus supervisores / QA-QC correspondientes.

export const AREAS = ["Civil", "Mecánica", "Eléctrica", "I&C", "Logística"];
const TECNICAS = ["Civil", "Mecánica", "Eléctrica", "I&C"];

export const CATALOGO_PERSONAL = [
  {
    grupo: "Personal Indirecto — Obra",
    areas: AREAS,
    items: [
      { nombre: "Superintendente de Construcciones", areas: ["Logística"] },
      { nombre: "Supervisor Civil", areas: ["Civil"] },
      { nombre: "Supervisor Control Calidad Civil", areas: ["Civil"] },
      { nombre: "Supervisor Mecánico y Tuberías", areas: ["Mecánica"] },
      { nombre: "Supervisor Control Calidad Mecánico", areas: ["Mecánica"] },
      { nombre: "Supervisor Eléctrico", areas: ["Eléctrica"] },
      { nombre: "Supervisor Control Calidad Eléctrico / I&C", areas: ["Eléctrica", "I&C"] },
      { nombre: "Supervisor de Instrumentación y Control", areas: ["I&C"] },
      { nombre: "Supervisor de Control de Proyectos", areas: ["Logística"] },
      { nombre: "Supervisor en Seguridad e Higiene del Trabajo", areas: ["Logística"] },
      { nombre: "Médico / Paramédico", areas: ["Logística"] },
      { nombre: "Dibujante", areas: ["Logística"] },
      { nombre: "Relacionador Comunitario", areas: ["Logística"] }
    ]
  },
  {
    grupo: "Personal Directo — Civil",
    areas: ["Civil"],
    items: [
      { nombre: "Capataz" }, { nombre: "Albañil" }, { nombre: "Topógrafo" },
      { nombre: "Cadenero" }, { nombre: "Fierrero" }, { nombre: "Carpintero" },
      { nombre: "Operador de equipo pesado" }, { nombre: "Obrero" }
    ]
  },
  {
    grupo: "Personal Directo — Mecánico",
    areas: ["Mecánica"],
    items: [
      { nombre: "Soldador GTAW" }, { nombre: "Soldador Estructural" }, { nombre: "Tubero" },
      { nombre: "Esmerilador" }, { nombre: "Montador de Estructuras" }, { nombre: "Pintor / Sandblastero" },
      { nombre: "Electromecánico" }, { nombre: "Inspector de recubrimientos (NACE)" }, { nombre: "Ayudante mecánico" }
    ]
  },
  {
    grupo: "Personal Directo — Eléctrico",
    areas: ["Eléctrica"],
    items: [
      { nombre: "Eléctrico A" }, { nombre: "Eléctrico B" }, { nombre: "Ayudante eléctrico" }
    ]
  },
  {
    grupo: "Personal Directo — Instrumentación y Control",
    areas: ["I&C"],
    items: [
      { nombre: "Instrumentista A" }, { nombre: "Ayudante de instrumentación" },
      { nombre: "Eléctrico A" }, { nombre: "Ayudante eléctrico" }
    ]
  },
  {
    grupo: "Servicio Bajo Llamado",
    areas: ["Eléctrica", "I&C"],
    items: [
      { nombre: "Eléctrico A (bajo llamado)", areas: ["Eléctrica"] },
      { nombre: "Eléctrico B (bajo llamado)", areas: ["Eléctrica"] },
      { nombre: "Ayudante eléctrico (bajo llamado)", areas: ["Eléctrica"] },
      { nombre: "Programador de relés de protección", areas: ["Eléctrica"] },
      { nombre: "Técnico de pruebas (Hipot / Meghómetro / Maleta de inyección)", areas: ["Eléctrica"] },
      { nombre: "Instrumentista A (bajo llamado)", areas: ["I&C"] },
      { nombre: "Ayudante de instrumentación (bajo llamado)", areas: ["I&C"] },
      { nombre: "Programador de PLC y HMI", areas: ["I&C"] }
    ]
  },
  {
    grupo: "Mano de Obra Local (Comunidad)",
    areas: TECNICAS,
    items: [
      { nombre: "Capataz (comunidad)", areas: ["Civil"] },
      { nombre: "Albañil (comunidad)", areas: ["Civil"] },
      { nombre: "Ayudante civil / obrero (comunidad)", areas: ["Civil"] },
      { nombre: "Cadenero (comunidad)", areas: ["Civil"] },
      { nombre: "Ayudante mecánico (comunidad)", areas: ["Mecánica"] },
      { nombre: "Ayudante de alineador (comunidad)", areas: ["Mecánica"] },
      { nombre: "Ayudante eléctrico (comunidad)", areas: ["Eléctrica", "I&C"] }
    ]
  }
];

export const CATALOGO_EQUIPOS = [
  {
    grupo: "Equipo de Logística y Transporte",
    areas: ["Logística"],
    items: [
      { nombre: "Buseta / transporte de personal" },
      { nombre: "Camioneta doble cabina 4x4 (contratista)" },
      { nombre: "Camioneta doble cabina 4x4 (fiscalización EP)" },
      { nombre: "Ambulancia terrestre" },
      { nombre: "Ambulancia fluvial / bote" },
      { nombre: "Gabarra" },
      { nombre: "Camioneta (comunidad)" }
    ]
  },
  {
    grupo: "Equipo Pesado",
    areas: TECNICAS,
    items: [
      { nombre: "Excavadora de orugas Cat 320 o similar" },
      { nombre: "Grúa telescópica de 60 Ton" },
      { nombre: "Camión grúa (brazo articulado) 15 Ton" },
      { nombre: "Retroexcavadora" },
      { nombre: "Volqueta" },
      { nombre: "Equipo de hincado de pilotes" }
    ]
  },
  {
    grupo: "Equipo Civil Menor",
    areas: ["Civil"],
    items: [
      { nombre: "Moto-mezcladora de hormigón 2.5 m3" },
      { nombre: "Vibro compactador manual" },
      { nombre: "Vibrador de hormigón eléctrico / gasolina" },
      { nombre: "Equipo de topografía" }
    ]
  },
  {
    grupo: "Equipo de Soporte — Trabajos Mecánicos",
    areas: ["Civil", "Mecánica"],
    items: [
      { nombre: "Motosoldadora diésel SAE 400 Amp" },
      { nombre: "Equipo de corte oxi-acetileno" },
      { nombre: "Equipo de soldadura GTAW (argón, regulador, flujómetro)" },
      { nombre: "Equipo para prueba hidrostática" },
      { nombre: "Compresor de aire 180 CFM o mayor" },
      { nombre: "Equipo de sandblasting y pintura (incluye kit de inspección)" },
      { nombre: "Detector de holiday" }
    ]
  },
  {
    grupo: "Equipo de Soporte — Trabajos Eléctricos",
    areas: ["Eléctrica"],
    items: [
      { nombre: "Equipo de pruebas VLF/TD" },
      { nombre: "Medidor de resistencia de aislamiento 10 kV" },
      { nombre: "Meghómetro MG-251 hasta 5000 V" },
      { nombre: "Hipot 120 kV" },
      { nombre: "Maleta de inyección secundaria (Omicron CMC356 o eq.)" },
      { nombre: "Multímetro" },
      { nombre: "Telurómetro" }
    ]
  },
  {
    grupo: "Equipo de Soporte — Instrumentación",
    areas: ["I&C"],
    items: [
      { nombre: "Calibrador de procesos (Fluke 744 o superior)" },
      { nombre: "Bomba de calibración de PI & PIT" },
      { nombre: "Tanque de nitrógeno" },
      { nombre: "Marquilladora Brady" },
      { nombre: "Multímetro" }
    ]
  }
];

// Ubicación en cascada: Bloque → Orden de Servicio → Plataforma.
// Proyecto único: APAIKA A (Bloque 31).
export const CONFIG_UBICACION = [
  {
    bloque: "31",
    contratos: [
      { os: "153667", etiqueta: "153667 — APAIKA", proyecto: "APAIKA", plataformas: ["APAIKA A"] }
    ]
  }
];

// Proyectos para la CONSULTA, cada uno con su contraseña.
// Cambia "clave" antes de publicar (ver README).
export const PROYECTOS = {
  APAIKA: { nombre: "APAIKA", detalle: "OS 153667 · Bloque 31 · Plataforma APAIKA A", clave: "667031" }
};

// Horas de jornada que deben sumar las tres condiciones de clima.
export const HORAS_JORNADA = 11;
