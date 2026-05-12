import { describe, it, expect, vi, beforeEach } from 'vitest';
import { RoleName } from '@prisma/client';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '../../../shared/errors/app-error.js';
 
// ── Mocks must be declared BEFORE the service import ────────────────
vi.mock('../repository.js', () => ({
  usersRepository: {
    list: vi.fn(),
    findById: vi.fn(),
    findByEmail: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    softDelete: vi.fn(),
    addRole: vi.fn(),
    removeRole: vi.fn(),
    createStudentProfile: vi.fn(),
    createTeacherProfile: vi.fn(),
    findStudentProfileByUserId: vi.fn(),
    findTeacherProfileByUserId: vi.fn(),
  },
}));
 
vi.mock('../../auth/repository.js', () => ({
  authRepository: {
    revokeAllUserRefreshTokens: vi.fn(),
  },
}));
 
vi.mock('../../../shared/utils/password.js', () => ({
  hashPassword: vi.fn(async (s: string) => `hashed_${s}`),
  verifyPassword: vi.fn(async (plain: string, hash: string) => hash === `hashed_${plain}`),
}));
 
import { usersService } from '../service.js';
import { usersRepository } from '../repository.js';
import { authRepository } from '../../auth/repository.js';
import type { UserWithRoles } from '../types/index.js';
 
const makeUser = (
  id: string,
  roles: RoleName[] = [RoleName.STUDENT],
  passwordHash = 'hashed_oldpw',
): UserWithRoles => ({
  id,
  email: `${id}@school.local`,
  passwordHash,
  firstName: 'F',
  lastName: 'L',
  phone: null,
  isActive: true,
  emailVerifiedAt: null,
  lastLoginAt: null,
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-01-01'),
  deletedAt: null,
  userRoles: roles.map((name) => ({
    userId: id,
    roleId: `${name}-id`,
    assignedAt: new Date(),
    role: { id: `${name}-id`, name, description: null, createdAt: new Date(), updatedAt: new Date(), deletedAt: null },
  })),
});
 
const adminCtx = { id: 'admin-1', roles: [RoleName.ADMIN] };
const studentCtx = { id: 'stu-1', roles: [RoleName.STUDENT] };
 
beforeEach(() => {
  vi.clearAllMocks();
});
 
describe('usersService.list', () => {
  it('rejects non-admin', async () => {
    await expect(
      usersService.list(
        { page: 1, pageSize: 10, sortBy: 'createdAt', sortOrder: 'desc' },
        studentCtx,
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
 
  it('returns paginated public users for admin', async () => {
    vi.mocked(usersRepository.list).mockResolvedValueOnce({
      items: [makeUser('u1'), makeUser('u2')],
      totalCount: 2,
    });
    const res = await usersService.list(
      { page: 1, pageSize: 10, sortBy: 'createdAt', sortOrder: 'desc' },
      adminCtx,
    );
    expect(res.items).toHaveLength(2);
    expect(res.totalCount).toBe(2);
    expect(res.totalPages).toBe(1);
    expect(res.items[0]).not.toHaveProperty('passwordHash');
  });
});
 
describe('usersService.get', () => {
  it('admin can fetch any user', async () => {
    vi.mocked(usersRepository.findById).mockResolvedValueOnce(makeUser('other'));
    const u = await usersService.get('other', adminCtx);
    expect(u.id).toBe('other');
  });
 
  it('non-admin cannot fetch other user', async () => {
    await expect(usersService.get('other', studentCtx)).rejects.toBeInstanceOf(ForbiddenError);
  });
 
  it('non-admin can fetch self', async () => {
    vi.mocked(usersRepository.findById).mockResolvedValueOnce(makeUser('stu-1'));
    const u = await usersService.get('stu-1', studentCtx);
    expect(u.id).toBe('stu-1');
  });
 
  it('throws NotFound when missing', async () => {
    vi.mocked(usersRepository.findById).mockResolvedValueOnce(null);
    await expect(usersService.get('admin-1', adminCtx)).rejects.toBeInstanceOf(NotFoundError);
  });
});
 
describe('usersService.create', () => {
  it('rejects non-admin', async () => {
    await expect(
      usersService.create(
        { email: 'a@b.c', password: 'long-enough', firstName: 'A', lastName: 'B', roles: [RoleName.STUDENT] },
        studentCtx,
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
 
  it('rejects when email already taken', async () => {
    vi.mocked(usersRepository.findByEmail).mockResolvedValueOnce(makeUser('existing'));
    await expect(
      usersService.create(
        { email: 'a@b.c', password: 'long-enough', firstName: 'A', lastName: 'B', roles: [RoleName.STUDENT] },
        adminCtx,
      ),
    ).rejects.toBeInstanceOf(ConflictError);
  });
 
  it('hashes password and persists with roles', async () => {
    vi.mocked(usersRepository.findByEmail).mockResolvedValueOnce(null);
    vi.mocked(usersRepository.create).mockResolvedValueOnce(makeUser('new', [RoleName.TEACHER]));
    const u = await usersService.create(
      { email: 'a@b.c', password: 'plaintext', firstName: 'A', lastName: 'B', roles: [RoleName.TEACHER] },
      adminCtx,
    );
    expect(u.id).toBe('new');
    const callArg = vi.mocked(usersRepository.create).mock.calls[0]?.[0];
    expect(callArg?.passwordHash).toBe('hashed_plaintext');
  });
});
 
describe('usersService.update', () => {
  it('non-admin cannot change email', async () => {
    await expect(
      usersService.update('stu-1', { email: 'new@x.y' }, studentCtx),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
 
  it('non-admin cannot change isActive', async () => {
    await expect(
      usersService.update('stu-1', { isActive: false }, studentCtx),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
 
  it('non-admin can change own firstName', async () => {
    vi.mocked(usersRepository.update).mockResolvedValueOnce(makeUser('stu-1'));
    const u = await usersService.update('stu-1', { firstName: 'New' }, studentCtx);
    expect(u.id).toBe('stu-1');
  });
 
  it('admin email change blocked by another user owning that email', async () => {
    vi.mocked(usersRepository.findByEmail).mockResolvedValueOnce(makeUser('other'));
    await expect(
      usersService.update('admin-1', { email: 'taken@x.y' }, adminCtx),
    ).rejects.toBeInstanceOf(ConflictError);
  });
});
 
describe('usersService.delete', () => {
  it('admin cannot delete self', async () => {
    await expect(usersService.delete('admin-1', adminCtx)).rejects.toBeInstanceOf(ConflictError);
  });
 
  it('non-admin rejected', async () => {
    await expect(usersService.delete('other', studentCtx)).rejects.toBeInstanceOf(ForbiddenError);
  });
 
  it('admin deleting other user revokes refresh tokens', async () => {
    vi.mocked(usersRepository.softDelete).mockResolvedValueOnce(true);
    await usersService.delete('victim', adminCtx);
    expect(authRepository.revokeAllUserRefreshTokens).toHaveBeenCalledWith('victim');
  });
 
  it('NotFound when soft-delete reports zero rows', async () => {
    vi.mocked(usersRepository.softDelete).mockResolvedValueOnce(false);
    await expect(usersService.delete('ghost', adminCtx)).rejects.toBeInstanceOf(NotFoundError);
  });
});
 
describe('usersService.changePassword', () => {
  it('self requires currentPassword', async () => {
    vi.mocked(usersRepository.findById).mockResolvedValueOnce(makeUser('stu-1'));
    await expect(
      usersService.changePassword('stu-1', { newPassword: 'longenough123' }, studentCtx),
    ).rejects.toBeInstanceOf(ValidationError);
  });
 
  it('self with wrong currentPassword rejected', async () => {
    vi.mocked(usersRepository.findById).mockResolvedValueOnce(makeUser('stu-1'));
    await expect(
      usersService.changePassword(
        'stu-1',
        { currentPassword: 'wrong', newPassword: 'longenough123' },
        studentCtx,
      ),
    ).rejects.toBeInstanceOf(UnauthorizedError);
  });
 
  it('admin can reset without currentPassword', async () => {
    vi.mocked(usersRepository.findById).mockResolvedValueOnce(makeUser('victim'));
    vi.mocked(usersRepository.update).mockResolvedValueOnce(makeUser('victim'));
    await usersService.changePassword('victim', { newPassword: 'longenough123' }, adminCtx);
    expect(authRepository.revokeAllUserRefreshTokens).toHaveBeenCalledWith('victim');
  });
});
 
describe('usersService.removeRole', () => {
  it('cannot remove own ADMIN role', async () => {
    await expect(
      usersService.removeRole('admin-1', RoleName.ADMIN, adminCtx),
    ).rejects.toBeInstanceOf(ConflictError);
  });
 
  it('admin can remove ADMIN from someone else', async () => {
    vi.mocked(usersRepository.findById)
      .mockResolvedValueOnce(makeUser('other-admin', [RoleName.ADMIN]))
      .mockResolvedValueOnce(makeUser('other-admin', [RoleName.STUDENT]));
    const u = await usersService.removeRole('other-admin', RoleName.ADMIN, adminCtx);
    expect(u.id).toBe('other-admin');
  });
});
 
describe('usersService.createStudentProfile', () => {
  it('rejects when User missing', async () => {
    vi.mocked(usersRepository.findById).mockResolvedValueOnce(null);
    await expect(
      usersService.createStudentProfile(
        'ghost',
        { studentNumber: 'S001' },
        adminCtx,
      ),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
 
  it('rejects when profile already exists', async () => {
    vi.mocked(usersRepository.findById).mockResolvedValueOnce(makeUser('u1'));
    vi.mocked(usersRepository.findStudentProfileByUserId).mockResolvedValueOnce({
      id: 'p1',
    } as never);
    await expect(
      usersService.createStudentProfile('u1', { studentNumber: 'S001' }, adminCtx),
    ).rejects.toBeInstanceOf(ConflictError);
  });
});