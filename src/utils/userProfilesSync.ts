import { IrbanCode, MasterPegawai, UserProfile, UserRole } from '../types';

export function normalizeNip(nip?: string): string {
  if (!nip) return '';
  const digits = nip.replace(/\D+/g, '');
  if (digits.length > 0) return digits;
  return nip.trim().toLowerCase().replace(/\s+/g, '');
}

export function buildRoleLabel(role: UserRole, irban?: IrbanCode): string {
  if (role === 'Admin') return 'Administrator Sistem';
  if (role === 'Inspektur') return 'Inspektur Daerah';
  if (role === 'Pengendali Teknis') return 'Pengendali Teknis (Supervisor)';
  if (role === 'Irban') return irban ? `Irban • ${irban}` : 'Irban';
  if (role === 'Ketua Tim') return irban ? `Ketua Tim • ${irban}` : 'Ketua Tim';
  return irban ? `Anggota Tim • ${irban}` : 'Anggota';
}

export function makeInitials(name: string): string {
  const parts = name
    .replace(/,.*$/, '')
    .trim()
    .split(/\s+/)
    .filter((p) => !/^(drs|dr|ir|h|hj|prof)\.?$/i.test(p));
  if (parts.length === 0) return 'PG';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export const ROLE_AVATAR_COLOR: Record<UserRole, string> = {
  Admin: 'bg-danger text-on-danger',
  Inspektur: 'bg-primary text-on-primary',
  Irban: 'bg-accent-cyan text-on-accent-cyan',
  'Pengendali Teknis': 'bg-accent-purple text-on-accent-purple',
  'Ketua Tim': 'bg-success text-on-success',
  Anggota: 'bg-warning text-on-warning',
};

export function inferRoleFromJabatan(jabatan?: string): UserRole {
  const j = (jabatan || '').trim().toLowerCase();
  if (!j) return 'Anggota';
  if (/\binspektur\s+pembantu\b|\birban\b/.test(j)) return 'Irban';
  if (/\binspektur\b/.test(j)) return 'Inspektur';
  if (/pengendali\s+teknis|supervisor|ahli\s+madya|ahli\s+utama|koordinator/.test(j)) {
    return 'Pengendali Teknis';
  }
  if (/ahli\s+muda|ketua\s+tim/.test(j)) return 'Ketua Tim';
  return 'Anggota';
}

export function findPegawaiForUser(
  user: Pick<UserProfile, 'nip' | 'name'>,
  pegawaiList: MasterPegawai[]
): MasterPegawai | undefined {
  const userNip = normalizeNip(user.nip);
  if (userNip) {
    const byNip = pegawaiList.find((p) => normalizeNip(p.nip) === userNip);
    if (byNip) return byNip;
  }
  const userName = user.name.trim().toLowerCase();
  if (userName) {
    return pegawaiList.find((p) => p.nama.trim().toLowerCase() === userName);
  }
  return undefined;
}

export interface SyncUsersResult {
  next: UserProfile[];
  added: number;
  updated: number;
  removed: number;
}

export function syncUserProfilesFromPegawai(
  existingProfiles: UserProfile[],
  masterPegawai: MasterPegawai[],
  options?: {
    activeUserId?: string;
    fallbackAdmin?: UserProfile;
  }
): SyncUsersResult {
  const activeUserId = options?.activeUserId;
  const fallbackAdmin = options?.fallbackAdmin;

  const pegawaiByNip = new Map<string, MasterPegawai>();
  const pegawaiByName = new Map<string, MasterPegawai>();
  masterPegawai.forEach((p) => {
    const nNip = normalizeNip(p.nip);
    if (nNip && !pegawaiByNip.has(nNip)) {
      pegawaiByNip.set(nNip, p);
    }
    const nName = p.nama.trim().toLowerCase();
    if (nName && !pegawaiByName.has(nName)) {
      pegawaiByName.set(nName, p);
    }
  });

  const matchedPegawaiIds = new Set<string>();
  const usedProfileIds = new Set<string>();
  const standaloneAdmins: UserProfile[] = [];
  const linkedByPegawaiId = new Map<string, UserProfile>();
  const preservedExtras: UserProfile[] = [];

  let added = 0;
  let updated = 0;
  let removed = 0;

  for (const u of existingProfiles) {
    const nNip = normalizeNip(u.nip);
    const nName = u.name.trim().toLowerCase();
    const matched =
      (nNip && pegawaiByNip.get(nNip)) || (nName && pegawaiByName.get(nName)) || undefined;

    if (matched) {
      if (matchedPegawaiIds.has(matched.id)) {
        // Duplicate profile referencing the same pegawai
        removed += 1;
        continue;
      }
      matchedPegawaiIds.add(matched.id);
      usedProfileIds.add(u.id);

      const irbanless = u.role === 'Admin' || u.role === 'Inspektur';
      const nextName = matched.nama.trim();
      const nextNip = matched.nip.trim();
      const nextIrban = irbanless ? undefined : matched.irban;
      const nextInitials = makeInitials(nextName);
      const nextRoleLabel = buildRoleLabel(u.role, nextIrban);
      const nextAvatarColor = ROLE_AVATAR_COLOR[u.role];

      if (
        u.name !== nextName ||
        u.nip !== nextNip ||
        u.irban !== nextIrban ||
        u.initials !== nextInitials ||
        u.roleLabel !== nextRoleLabel ||
        u.avatarColor !== nextAvatarColor
      ) {
        updated += 1;
      }

      linkedByPegawaiId.set(matched.id, {
        ...u,
        name: nextName,
        nip: nextNip,
        irban: nextIrban,
        initials: nextInitials,
        roleLabel: nextRoleLabel,
        avatarColor: nextAvatarColor,
      });
    } else if (u.role === 'Admin') {
      usedProfileIds.add(u.id);
      standaloneAdmins.push({
        ...u,
        irban: undefined,
        initials: makeInitials(u.name),
        roleLabel: buildRoleLabel('Admin'),
        avatarColor: ROLE_AVATAR_COLOR.Admin,
      });
    } else if (activeUserId && u.id === activeUserId) {
      usedProfileIds.add(u.id);
      preservedExtras.push({
        ...u,
        initials: makeInitials(u.name),
        roleLabel: buildRoleLabel(u.role, u.irban),
        avatarColor: ROLE_AVATAR_COLOR[u.role],
      });
    } else {
      removed += 1;
    }
  }

  const orderedPegawaiProfiles: UserProfile[] = [];
  for (const peg of masterPegawai) {
    const existing = linkedByPegawaiId.get(peg.id);
    if (existing) {
      orderedPegawaiProfiles.push(existing);
      continue;
    }
    if (!peg.aktif) {
      continue;
    }
    let nextId = `usr-peg-${peg.id}`;
    if (usedProfileIds.has(nextId)) {
      nextId = `usr-peg-${peg.id}-${added + 1}`;
    }
    usedProfileIds.add(nextId);

    const role = inferRoleFromJabatan(peg.jabatan);
    const irbanless = role === 'Admin' || role === 'Inspektur';
    const nextIrban = irbanless ? undefined : peg.irban;
    const nextName = peg.nama.trim();

    orderedPegawaiProfiles.push({
      id: nextId,
      name: nextName,
      initials: makeInitials(nextName),
      role,
      roleLabel: buildRoleLabel(role, nextIrban),
      nip: peg.nip.trim(),
      irban: nextIrban,
      avatarColor: ROLE_AVATAR_COLOR[role],
    });
    added += 1;
  }

  const next: UserProfile[] = [
    ...standaloneAdmins,
    ...orderedPegawaiProfiles,
    ...preservedExtras,
  ];

  const hasAdmin = next.some((u) => u.role === 'Admin');
  if (!hasAdmin && fallbackAdmin) {
    next.unshift(fallbackAdmin);
  }

  return { next, added, updated, removed };
}
