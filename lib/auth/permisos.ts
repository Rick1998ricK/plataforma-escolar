// Catalogo de acciones que existen en la plataforma.
// Cada colegio decide que roles reciben cada una.
export const PERMISOS = {
  "usuarios.gestionar": "Crear usuarios y asignar roles",
  "estructura.configurar": "Configurar periodos, etapas, grados y secciones",
  "matriculas.ver": "Ver matrículas y fichas de alumnos",
  "matriculas.gestionar": "Registrar, aprobar y retirar matrículas",
  "pagos.ver": "Ver estados de cuenta y morosidad",
  "pagos.configurar": "Configurar conceptos de pago y generar cuotas",
  "pagos.registrar": "Registrar cobros",
  "pagos.anular": "Anular pagos con motivo",
  "notas.registrar": "Registrar notas de sus cursos asignados",
  "notas.gestionar": "Registrar y corregir notas en todas las secciones",
  "notas.reabrir_periodo": "Reabrir un periodo de evaluación cerrado",
  "reportes.ver": "Ver reportes gerenciales",
  "asistencia.registrar": "Registrar asistencia",
} as const;

export type Permiso = keyof typeof PERMISOS;