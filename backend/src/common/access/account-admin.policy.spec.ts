import { checkDelete, checkSuspend, deletionMode, reactivatedStatus, type AccountSnapshot } from './account-admin.policy';

const user = (o: Partial<AccountSnapshot> = {}): AccountSnapshot => ({
  id: 'u1', status: 'ACTIVE', emailVerified: true, roleCount: 1, isAdmin: false, ...o,
});

describe('deletionMode', () => {
  it('borra del todo una cuenta que nunca verificó su correo', () => {
    expect(deletionMode({ status: 'PENDING_VERIFICATION', emailVerified: false })).toBe('HARD');
  });
  it('elimina lógicamente cualquier cuenta usada (conserva historial)', () => {
    expect(deletionMode({ status: 'ACTIVE', emailVerified: true })).toBe('SOFT');
    expect(deletionMode({ status: 'PENDING_APPROVAL', emailVerified: true })).toBe('SOFT');
    expect(deletionMode({ status: 'SUSPENDED', emailVerified: false })).toBe('SOFT');
  });
});

describe('checkDelete / checkSuspend', () => {
  it('nadie puede eliminarse ni suspenderse a sí mismo', () => {
    expect(checkDelete('u1', user(), 3)).toBe('SELF');
    expect(checkSuspend('u1', user(), 3)).toBe('SELF');
  });
  it('protege al último administrador activo', () => {
    expect(checkDelete('admin', user({ isAdmin: true }), 1)).toBe('LAST_ADMIN');
    expect(checkSuspend('admin', user({ isAdmin: true }), 1)).toBe('LAST_ADMIN');
    expect(checkDelete('admin', user({ isAdmin: true }), 2)).toBeNull();
  });
  it('permite suspender cuentas en cualquier estado salvo ya suspendidas', () => {
    for (const status of ['PENDING_VERIFICATION', 'PENDING_APPROVAL', 'ACTIVE', 'REJECTED'] as const) {
      expect(checkSuspend('admin', user({ status }), 2)).toBeNull();
    }
    expect(checkSuspend('admin', user({ status: 'SUSPENDED' }), 2)).toBe('ALREADY_SUSPENDED');
  });
  it('permite eliminar cuentas en cualquier estado', () => {
    for (const status of ['PENDING_VERIFICATION', 'PENDING_APPROVAL', 'ACTIVE', 'SUSPENDED', 'REJECTED'] as const) {
      expect(checkDelete('admin', user({ status }), 2)).toBeNull();
    }
  });
});

describe('reactivatedStatus', () => {
  it('vuelve al estado que corresponde', () => {
    expect(reactivatedStatus({ emailVerified: false, roleCount: 0 })).toBe('PENDING_VERIFICATION');
    expect(reactivatedStatus({ emailVerified: true, roleCount: 0 })).toBe('PENDING_APPROVAL');
    expect(reactivatedStatus({ emailVerified: true, roleCount: 2 })).toBe('ACTIVE');
  });
});
