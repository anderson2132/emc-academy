/**
 * Reglas para que un administrador suspenda, reactive o elimine cuentas.
 * Funciones puras (sin BD) para poder probarlas.
 */
export type AccountStatus = 'PENDING_VERIFICATION' | 'PENDING_APPROVAL' | 'ACTIVE' | 'SUSPENDED' | 'REJECTED';

export interface AccountSnapshot {
  id: string;
  status: AccountStatus;
  emailVerified: boolean;
  roleCount: number;
  isAdmin: boolean;
}

export type DeletionMode = 'HARD' | 'SOFT';

/**
 * HARD: la cuenta nunca verificó su correo → no pudo generar datos; se borra del todo.
 * SOFT: la cuenta se usó → se anonimiza y se marca eliminada para conservar el historial
 *       (matrículas, pagos, asistencia, auditoría).
 */
export function deletionMode(u: Pick<AccountSnapshot, 'status' | 'emailVerified'>): DeletionMode {
  return !u.emailVerified && u.status === 'PENDING_VERIFICATION' ? 'HARD' : 'SOFT';
}

export type AdminActionError = 'SELF' | 'LAST_ADMIN' | 'ALREADY_SUSPENDED' | 'NOT_SUSPENDED';

export function checkDelete(actorId: string, u: AccountSnapshot, activeAdmins: number): AdminActionError | null {
  if (u.id === actorId) return 'SELF';
  if (u.isAdmin && u.status === 'ACTIVE' && activeAdmins <= 1) return 'LAST_ADMIN';
  return null;
}

export function checkSuspend(actorId: string, u: AccountSnapshot, activeAdmins: number): AdminActionError | null {
  if (u.id === actorId) return 'SELF';
  if (u.status === 'SUSPENDED') return 'ALREADY_SUSPENDED';
  if (u.isAdmin && u.status === 'ACTIVE' && activeAdmins <= 1) return 'LAST_ADMIN';
  return null;
}

/** Estado al reactivar: el que corresponde a lo que la cuenta ya completó. */
export function reactivatedStatus(u: Pick<AccountSnapshot, 'emailVerified' | 'roleCount'>): AccountStatus {
  if (!u.emailVerified) return 'PENDING_VERIFICATION';
  return u.roleCount > 0 ? 'ACTIVE' : 'PENDING_APPROVAL';
}

export const ADMIN_ACTION_MESSAGES: Record<AdminActionError, string> = {
  SELF: 'No puedes hacer esto con tu propia cuenta.',
  LAST_ADMIN: 'Es el único administrador activo: primero da el rol de Administrador a otra cuenta.',
  ALREADY_SUSPENDED: 'La cuenta ya está suspendida.',
  NOT_SUSPENDED: 'La cuenta no está suspendida.',
};
