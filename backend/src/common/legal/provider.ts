/**
 * Datos del proveedor que exige el Libro de Reclamaciones (se muestran en la hoja y en los correos).
 * POR CONFIRMAR: razón social, RUC y domicilio. Mientras sean null, la página lo indica.
 */
export const PROVIDER = {
  tradeName: 'EMC Academy',
  businessName: null as string | null,
  ruc: null as string | null,
  address: null as string | null,
  email: 'contacto@emcinnovate.com',
  website: 'https://www.emcacademy.pe',
} as const;

/** Plazo legal de respuesta (días hábiles). */
export const COMPLAINT_RESPONSE_DAYS = 15;
