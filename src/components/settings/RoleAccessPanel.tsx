import React, { useMemo, useState } from 'react';
import {
  Check,
  Pencil,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useApipStore } from '../../store/useApipStore';
import {
  IRBAN_OPTIONS,
  IrbanCode,
  MasterPegawai,
  PERMISSION_DEFINITIONS,
  PermissionKey,
  USER_ROLE_OPTIONS,
  UserProfile,
  UserRole,
} from '../../types';
import {
  findPegawaiForUser,
  inferRoleFromJabatan,
} from '../../utils/userProfilesSync';

export const RoleAccessPanel: React.FC = () => {
  const {
    activeUser,
    userProfiles,
    masterPegawai,
    rolePermissions,
    hasPermission,
    switchUser,
    updateRolePermissions,
    resetRolePermissions,
    addUserProfile,
    updateUserProfile,
    deleteUserProfile,
    syncUsersWithPegawai,
    setActiveRoute,
  } = useApipStore();

  const isAdmin = activeUser.role === 'Admin';
  const canManage = isAdmin || hasPermission('manage_settings');
  const adminAccount = useMemo(
    () => userProfiles.find((u) => u.role === 'Admin'),
    [userProfiles]
  );
  const adminCount = useMemo(
    () => userProfiles.filter((u) => u.role === 'Admin').length,
    [userProfiles]
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<UserRole | 'ALL'>('ALL');
  const [irbanFilter, setIrbanFilter] = useState<IrbanCode | 'ALL'>('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [selectedPegawaiId, setSelectedPegawaiId] = useState<string>('');
  const [name, setName] = useState('');
  const [nip, setNip] = useState('');
  const [role, setRole] = useState<UserRole>('Ketua Tim');
  const [irban, setIrban] = useState<IrbanCode>('Irban II');
  const [formError, setFormError] = useState<string | null>(null);

  const userRows = useMemo(() => {
    return userProfiles.map((user) => ({
      user,
      pegawai: findPegawaiForUser(user, masterPegawai),
    }));
  }, [masterPegawai, userProfiles]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return userRows.filter(({ user, pegawai }) => {
      if (roleFilter !== 'ALL' && user.role !== roleFilter) return false;
      if (irbanFilter !== 'ALL' && user.irban !== irbanFilter) return false;
      if (!q) return true;
      return (
        user.name.toLowerCase().includes(q) ||
        user.nip.toLowerCase().includes(q) ||
        user.roleLabel.toLowerCase().includes(q) ||
        (pegawai?.jabatan || '').toLowerCase().includes(q) ||
        (user.irban || '').toLowerCase().includes(q)
      );
    });
  }, [irbanFilter, roleFilter, searchQuery, userRows]);

  const editingLinkedPegawai: MasterPegawai | undefined = useMemo(
    () => (editingUser ? findPegawaiForUser(editingUser, masterPegawai) : undefined),
    [editingUser, masterPegawai]
  );

  const selectablePegawai = useMemo(() => {
    const sorted = [...masterPegawai].sort((a, b) => {
      if (a.aktif !== b.aktif) return a.aktif ? -1 : 1;
      return a.nama.localeCompare(b.nama, 'id', { sensitivity: 'base' });
    });
    return sorted;
  }, [masterPegawai]);

  const permissionGroups = useMemo(() => {
    const groups: ('Penugasan' | 'Persetujuan' | 'Dokumen & Monitoring' | 'Administrasi')[] = [
      'Penugasan',
      'Persetujuan',
      'Dokumen & Monitoring',
      'Administrasi',
    ];
    return groups.map((group) => ({
      group,
      items: PERMISSION_DEFINITIONS.filter((p) => p.group === group),
    }));
  }, []);

  const handlePickPegawai = (pegawaiId: string) => {
    setSelectedPegawaiId(pegawaiId);
    const peg = masterPegawai.find((p) => p.id === pegawaiId);
    if (!peg) {
      setName('');
      setNip('');
      return;
    }
    setName(peg.nama);
    setNip(peg.nip);
    setIrban(peg.irban);
    setRole(inferRoleFromJabatan(peg.jabatan));
    setFormError(null);
  };

  const openAddModal = () => {
    setEditingUser(null);
    const firstUnlinked = selectablePegawai.find(
      (p) => p.aktif && !userProfiles.some((u) => findPegawaiForUser(u, [p]))
    );
    const initialPeg = firstUnlinked || selectablePegawai[0];
    setSelectedPegawaiId(initialPeg?.id || '');
    setName(initialPeg?.nama || '');
    setNip(initialPeg?.nip || '');
    setRole(initialPeg ? inferRoleFromJabatan(initialPeg.jabatan) : 'Ketua Tim');
    setIrban(initialPeg?.irban || 'Irban II');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (u: UserProfile) => {
    setEditingUser(u);
    const linked = findPegawaiForUser(u, masterPegawai);
    setSelectedPegawaiId(linked?.id || '');
    setName(linked ? linked.nama : u.name);
    setNip(linked ? linked.nip : u.nip);
    setRole(u.role);
    setIrban(linked ? linked.irban : u.irban || 'Irban II');
    setFormError(null);
    setModalOpen(true);
  };

  const handleSaveUser = (e: React.FormEvent) => {
    e.preventDefault();
    const chosenPegawai = selectedPegawaiId
      ? masterPegawai.find((p) => p.id === selectedPegawaiId)
      : undefined;
    const finalName = chosenPegawai ? chosenPegawai.nama.trim() : name.trim();
    const finalNip = chosenPegawai ? chosenPegawai.nip.trim() : nip.trim();

    if (!editingUser && !chosenPegawai && masterPegawai.length > 0) {
      setFormError('Pilih salah satu pegawai dari Data Pegawai APIP terlebih dahulu.');
      return;
    }
    if (!finalName) {
      setFormError('Nama lengkap pengguna wajib diisi.');
      return;
    }
    if (!finalNip) {
      setFormError('NIP pengguna wajib diisi.');
      return;
    }
    const irbanless = role === 'Admin' || role === 'Inspektur';
    if (editingUser) {
      updateUserProfile(editingUser.id, {
        name: finalName,
        nip: finalNip,
        role,
        irban: irbanless ? undefined : irban,
      });
    } else {
      const existingForPegawai = chosenPegawai
        ? userProfiles.find((u) => findPegawaiForUser(u, [chosenPegawai]))
        : undefined;
      if (existingForPegawai) {
        updateUserProfile(existingForPegawai.id, {
          name: finalName,
          nip: finalNip,
          role,
          irban: irbanless ? undefined : irban,
        });
      } else {
        addUserProfile({
          name: finalName,
          nip: finalNip,
          role,
          irban: irbanless ? undefined : irban,
        });
      }
    }
    setModalOpen(false);
  };

  const handleTogglePermission = (targetRole: UserRole, perm: PermissionKey) => {
    if (!canManage) return;
    // Cegah lockout akun Admin dari pengaturan hak akses
    if (targetRole === 'Admin' && perm === 'manage_settings') return;
    const current = rolePermissions[targetRole] || [];
    const next = current.includes(perm)
      ? current.filter((p) => p !== perm)
      : [...current, perm];
    updateRolePermissions(targetRole, next);
  };

  return (
    <div className="flex flex-col gap-section">
      {/* Ringkasan 5 Role Terstruktur */}
      <section className="bg-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
        <header className="pb-gutter-md border-b border-outline flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-md bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" aria-hidden={true} />
            </div>
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">
                MANAJEMEN ROLE &amp; HAK AKSES PENGGUNA
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                Atur pembagian tugas verifikasi, supervisi, dan persetujuan untuk 6 peran APIP secara terstruktur.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-background border border-outline font-label text-label-sm text-on-surface">
              <UserCheck className="w-3.5 h-3.5 text-primary" />
              Aktif: {activeUser.roleLabel}
            </span>
          </div>
        </header>

        {!canManage && (
          <div className="rounded-md border border-warning bg-warning-container/60 text-on-warning-container px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 font-body text-body-sm">
            <span>
              Anda sedang login sebagai <strong>{activeUser.roleLabel}</strong> (mode baca saja).
              Matriks Hak Akses per Role hanya dapat diedit oleh <strong>Admin</strong>.
            </span>
            {adminAccount && (
              <button
                type="button"
                onClick={() => switchUser(adminAccount.id)}
                className="px-3 py-1 rounded bg-primary text-on-primary font-label text-label-sm hover:opacity-95 whitespace-nowrap"
              >
                Beralih ke Admin
              </button>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {USER_ROLE_OPTIONS.map((meta) => {
            const countUsers = userProfiles.filter((u) => u.role === meta.role).length;
            const countPerms = (rolePermissions[meta.role] || []).length;
            const isActiveRole = activeUser.role === meta.role;
            return (
              <article
                key={meta.role}
                className={`rounded-lg border p-3.5 flex flex-col gap-2 transition-colors ${
                  isActiveRole
                    ? 'border-primary bg-primary-container/25'
                    : 'border-outline bg-background'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`inline-flex px-2 py-0.5 rounded font-label text-[11px] ${meta.badgeClass}`}
                  >
                    {meta.role}
                  </span>
                  {isActiveRole && (
                    <span className="font-label text-[10px] text-primary uppercase">Aktif</span>
                  )}
                </div>
                <div className="font-title text-sm text-on-surface leading-snug">{meta.label}</div>
                <p className="font-body text-[12px] text-on-surface-variant leading-relaxed flex-1">
                  {meta.description}
                </p>
                <div className="pt-2 border-t border-outline/60 flex items-center justify-between text-[11px] font-label text-on-surface-variant tabular-nums">
                  <span>{countUsers} pengguna</span>
                  <span>
                    {countPerms}/{PERMISSION_DEFINITIONS.length} izin
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Matriks Hak Akses per Role */}
      <section className="bg-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-headline text-headline-sm text-on-surface">
                Matriks Hak Akses per Role
              </h3>
              {canManage ? (
                <span className="inline-flex items-center px-2 py-0.5 rounded bg-success-container text-on-success-container font-label text-[11px]">
                  Mode Edit Aktif ({activeUser.role})
                </span>
              ) : (
                <span className="inline-flex items-center px-2 py-0.5 rounded bg-warning-container text-on-warning-container font-label text-[11px]">
                  Baca Saja
                </span>
              )}
            </div>
            <p className="font-body text-body-sm text-on-surface-variant">
              Centang izin fitur yang diperbolehkan untuk setiap peran. Admin dapat mengedit seluruh
              matriks hak akses (kecuali izin Kelola Pengaturan milik Admin agar tetap aman).
            </p>
          </div>
          <button
            type="button"
            disabled={!canManage}
            onClick={resetRolePermissions}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded border border-outline bg-surface text-on-surface font-label text-label-sm hover:bg-hover-tint disabled:opacity-40"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Default</span>
          </button>
        </header>

        <div className="overflow-x-auto rounded-md border border-outline">
          <table className="w-full text-left border-collapse min-w-[880px]">
            <thead className="bg-navy-header text-on-navy-header">
              <tr>
                <th className="px-4 py-3 font-label text-label-sm uppercase">
                  Hak Akses / Modul
                </th>
                {USER_ROLE_OPTIONS.map((meta) => (
                  <th
                    key={meta.role}
                    className="px-3 py-3 font-label text-[11px] uppercase text-center whitespace-nowrap"
                  >
                    {meta.role === 'Pengendali Teknis' ? 'Pengendali Teknis' : meta.role}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-outline bg-surface">
              {permissionGroups.map((g) => (
                <React.Fragment key={g.group}>
                  <tr className="bg-background">
                    <td
                      colSpan={USER_ROLE_OPTIONS.length + 1}
                      className="px-4 py-1.5 font-label text-[11px] uppercase tracking-wider text-on-surface-variant"
                    >
                      {g.group}
                    </td>
                  </tr>
                  {g.items.map((perm) => (
                    <tr key={perm.key} className="hover:bg-hover-tint">
                      <td className="px-4 py-2.5 font-body text-body-sm text-on-surface">
                        {perm.label}
                      </td>
                      {USER_ROLE_OPTIONS.map((meta) => {
                        const checked = (rolePermissions[meta.role] || []).includes(perm.key);
                        const locked =
                          meta.role === 'Admin' && perm.key === 'manage_settings';
                        return (
                          <td key={meta.role} className="px-3 py-2.5 text-center">
                            <button
                              type="button"
                              role="checkbox"
                              aria-checked={checked}
                              aria-label={`${perm.label} untuk ${meta.role}`}
                              title={
                                locked
                                  ? 'Izin wajib Admin (dikunci)'
                                  : canManage
                                  ? `Ubah izin ${perm.label} untuk ${meta.role}`
                                  : 'Hanya Admin yang dapat mengubah'
                              }
                              disabled={!canManage || locked}
                              onClick={() => handleTogglePermission(meta.role, perm.key)}
                              className={`inline-flex items-center justify-center w-6 h-6 rounded border transition-colors ${
                                checked
                                  ? 'bg-primary border-primary text-on-primary'
                                  : 'bg-surface border-outline text-transparent hover:border-primary'
                              } ${!canManage || locked ? 'opacity-60 cursor-not-allowed' : ''}`}
                            >
                              <Check className="w-3.5 h-3.5" strokeWidth={3} />
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Daftar Pengguna & Penugasan Role */}
      <section className="bg-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-primary" />
            <div>
              <h3 className="font-headline text-headline-sm text-on-surface">
                Daftar Pengguna &amp; Penugasan Role ({userProfiles.length})
              </h3>
              <p className="font-body text-body-sm text-on-surface-variant">
                Data pengguna diambil otomatis dari{' '}
                <button
                  type="button"
                  onClick={() => setActiveRoute('master')}
                  className="text-primary underline underline-offset-2 hover:opacity-80 font-medium"
                >
                  Data Pegawai APIP (Master Data)
                </button>
                . Atur role setiap pegawai di sini; perubahan tercatat di Audit Log.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!canManage}
              onClick={syncUsersWithPegawai}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded border border-outline bg-surface text-on-surface font-label text-label-sm hover:bg-hover-tint disabled:opacity-40"
            >
              <RefreshCw className="w-4 h-4 text-primary" />
              <span>Sinkronkan Pegawai APIP</span>
            </button>
            <button
              type="button"
              disabled={!canManage}
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-primary text-on-primary font-label text-label-sm hover:opacity-95 disabled:opacity-40"
            >
              <UserPlus className="w-4 h-4" />
              <span>Atur Pengguna</span>
            </button>
          </div>
        </header>

        {/* Filter & Pencarian */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama, NIP, jabatan, atau wilayah..."
              className="w-full h-9 pl-9 pr-3 rounded border border-outline bg-background font-body text-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as UserRole | 'ALL')}
            aria-label="Filter berdasarkan role"
            className="h-9 px-3 rounded border border-outline bg-background font-body text-body-sm text-on-surface"
          >
            <option value="ALL">Semua Role</option>
            {USER_ROLE_OPTIONS.map((opt) => (
              <option key={opt.role} value={opt.role}>
                {opt.label}
              </option>
            ))}
          </select>
          <select
            value={irbanFilter}
            onChange={(e) => setIrbanFilter(e.target.value as IrbanCode | 'ALL')}
            aria-label="Filter berdasarkan Penanggung Jawab"
            className="h-9 px-3 rounded border border-outline bg-background font-body text-body-sm text-on-surface"
          >
            <option value="ALL">Semua Penanggung Jawab</option>
            {IRBAN_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
          {(searchQuery || roleFilter !== 'ALL' || irbanFilter !== 'ALL') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setRoleFilter('ALL');
                setIrbanFilter('ALL');
              }}
              className="h-9 px-3 rounded border border-outline bg-surface text-on-surface-variant font-label text-label-sm hover:bg-hover-tint"
            >
              Reset Filter
            </button>
          )}
        </div>

        <div className="overflow-x-auto rounded-md border border-outline">
          <table className="w-full text-left border-collapse min-w-[860px]">
            <thead className="bg-navy-header text-on-navy-header">
              <tr>
                <th className="px-4 py-3 font-label text-label-sm uppercase">Pegawai / Pengguna</th>
                <th className="px-4 py-3 font-label text-label-sm uppercase">NIP</th>
                <th className="px-4 py-3 font-label text-label-sm uppercase">Jabatan</th>
                <th className="px-4 py-3 font-label text-label-sm uppercase">Role</th>
                <th className="px-4 py-3 font-label text-label-sm uppercase">Penanggung Jawab</th>
                <th className="px-4 py-3 font-label text-label-sm uppercase text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline bg-surface">
              {filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center font-body text-body-sm text-on-surface-variant"
                  >
                    Tidak ada data pengguna yang cocok dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                filteredRows.map(({ user: u, pegawai }) => {
                  const meta = USER_ROLE_OPTIONS.find((r) => r.role === u.role);
                  const isSelf = u.id === activeUser.id;
                  const isSoleAdmin = u.role === 'Admin' && adminCount <= 1;
                  return (
                    <tr key={u.id} className="hover:bg-hover-tint">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`w-8 h-8 rounded-full flex items-center justify-center font-label text-label-sm shrink-0 ${u.avatarColor}`}
                          >
                            {u.initials}
                          </div>
                          <div className="min-w-0">
                            <div className="font-label text-label-lg text-on-surface flex items-center gap-1.5 flex-wrap">
                              <span className="truncate">{u.name}</span>
                              {isSelf && (
                                <span className="px-1.5 py-0.5 rounded bg-primary-container text-on-primary-container text-[10px]">
                                  Login
                                </span>
                              )}
                              {pegawai && !pegawai.aktif && (
                                <span className="px-1.5 py-0.5 rounded bg-warning-container text-on-warning-container text-[10px]">
                                  Nonaktif
                                </span>
                              )}
                              {!pegawai && u.role === 'Admin' && (
                                <span className="px-1.5 py-0.5 rounded bg-background border border-outline text-on-surface-variant text-[10px]">
                                  Akun Sistem
                                </span>
                              )}
                            </div>
                            <div className="font-body text-[12px] text-on-surface-variant">
                              {u.roleLabel}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-mono-sm text-on-surface-variant tabular-nums whitespace-nowrap">
                        {u.nip}
                      </td>
                      <td className="px-4 py-3 font-body text-body-sm text-on-surface">
                        {pegawai ? pegawai.jabatan : 'Administrator Sistem'}
                      </td>
                      <td className="px-4 py-3">
                        {canManage ? (
                          <select
                            value={u.role}
                            disabled={isSoleAdmin}
                            aria-label={`Ubah role untuk ${u.name}`}
                            title={
                              isSoleAdmin
                                ? 'Minimal harus ada satu akun Admin'
                                : `Ubah role ${u.name}`
                            }
                            onChange={(e) => {
                              const nextRole = e.target.value as UserRole;
                              const irbanless = nextRole === 'Admin' || nextRole === 'Inspektur';
                              updateUserProfile(u.id, {
                                role: nextRole,
                                irban: irbanless ? undefined : pegawai?.irban || u.irban || 'Irban II',
                              });
                            }}
                            className={`h-8 px-2 rounded border border-outline font-label text-label-sm disabled:opacity-60 disabled:cursor-not-allowed ${
                              meta?.badgeClass || 'bg-background text-on-surface'
                            }`}
                          >
                            {USER_ROLE_OPTIONS.map((opt) => (
                              <option
                                key={opt.role}
                                value={opt.role}
                                className="bg-surface text-on-surface"
                              >
                                {opt.role === 'Pengendali Teknis'
                                  ? 'Pengendali Teknis (Supervisor)'
                                  : opt.role}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span
                            className={`inline-flex px-2 py-0.5 rounded font-label text-label-sm whitespace-nowrap ${
                              meta?.badgeClass || 'bg-background text-on-surface'
                            }`}
                          >
                            {u.role === 'Pengendali Teknis'
                              ? 'Pengendali Teknis (Supervisor)'
                              : u.role}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-body text-body-sm text-on-surface whitespace-nowrap">
                        {u.irban || 'Seluruh Wilayah'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          {!isSelf && (
                            <button
                              type="button"
                              onClick={() => switchUser(u.id)}
                              className="px-2.5 py-1.5 rounded border border-outline bg-surface text-primary hover:bg-primary-container/40 font-label text-[11px] whitespace-nowrap"
                            >
                              Gunakan Akun
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={!canManage}
                            onClick={() => openEditModal(u)}
                            aria-label={`Edit ${u.name}`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-primary hover:bg-primary-container/40 disabled:opacity-40"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={
                              !canManage ||
                              isSelf ||
                              isSoleAdmin ||
                              Boolean(pegawai) ||
                              userProfiles.length <= 1
                            }
                            title={
                              pegawai
                                ? 'Data pegawai berasal dari Master Data → Data Pegawai APIP'
                                : isSelf
                                ? 'Tidak dapat menghapus pengguna yang sedang login'
                                : isSoleAdmin
                                ? 'Minimal harus ada satu akun Admin'
                                : `Hapus ${u.name}`
                            }
                            onClick={() => deleteUserProfile(u.id)}
                            aria-label={`Hapus ${u.name}`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline text-on-danger-container hover:bg-danger-container disabled:opacity-40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] font-body text-on-surface-variant">
          <span>
            Menampilkan <strong className="text-on-surface">{filteredRows.length}</strong> dari{' '}
            <strong className="text-on-surface">{userProfiles.length}</strong> pengguna (sumber:{' '}
            <strong className="text-on-surface">{masterPegawai.length}</strong> Data Pegawai APIP).
          </span>
          <span>Ubah nama, NIP, jabatan, atau status aktif di halaman Master Data.</span>
        </div>
      </section>

      {/* Modal Tambah / Edit Pengguna */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-sidebar/60 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleSaveUser}
            onClick={(e) => e.stopPropagation()}
            className="bg-surface rounded-lg border border-outline shadow-xl w-full max-w-md flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-outline flex items-center justify-between">
              <h3 className="font-headline text-headline-sm text-on-surface">
                {editingUser ? 'Edit Role Pengguna' : 'Atur Pengguna dari Pegawai APIP'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Tutup dialog"
                className="p-1 rounded hover:bg-hover-tint"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 flex flex-col gap-3.5">
              {formError && (
                <div className="rounded border border-danger bg-danger-container/60 text-on-danger-container px-3 py-2 text-xs">
                  {formError}
                </div>
              )}

              {!editingUser && (
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Pilih dari Data Pegawai APIP
                  </span>
                  <select
                    value={selectedPegawaiId}
                    onChange={(e) => handlePickPegawai(e.target.value)}
                    className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
                  >
                    {selectablePegawai.length === 0 ? (
                      <option value="">Belum ada Data Pegawai APIP</option>
                    ) : (
                      selectablePegawai.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nama} — {p.jabatan} ({p.irban}){p.aktif ? '' : ' [Nonaktif]'}
                        </option>
                      ))
                    )}
                  </select>
                </label>
              )}

              {editingUser && editingLinkedPegawai ? (
                <div className="rounded-md border border-outline bg-background p-3 flex flex-col gap-1">
                  <span className="font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
                    Tersinkron dari Data Pegawai APIP
                  </span>
                  <div className="font-label text-label-lg text-on-surface">
                    {editingLinkedPegawai.nama}
                  </div>
                  <div className="font-mono text-mono-sm text-on-surface-variant">
                    NIP: {editingLinkedPegawai.nip}
                  </div>
                  <div className="font-body text-body-sm text-on-surface-variant">
                    {editingLinkedPegawai.jabatan} • {editingLinkedPegawai.irban}
                  </div>
                </div>
              ) : (
                <>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Nama Lengkap
                    </span>
                    <input
                      type="text"
                      value={name}
                      readOnly={!editingUser && Boolean(selectedPegawaiId)}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Pilih pegawai APIP di atas"
                      className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm read-only:bg-background read-only:text-on-surface-variant"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-on-surface-variant">NIP</span>
                    <input
                      type="text"
                      value={nip}
                      readOnly={!editingUser && Boolean(selectedPegawaiId)}
                      onChange={(e) => setNip(e.target.value)}
                      placeholder="Terisi otomatis dari Data Pegawai APIP"
                      className="h-10 px-3 rounded border border-outline bg-surface font-mono text-mono-sm read-only:bg-background read-only:text-on-surface-variant"
                    />
                  </label>
                </>
              )}

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">Role</span>
                <select
                  value={role}
                  disabled={editingUser?.role === 'Admin' && adminCount <= 1}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm disabled:opacity-60"
                >
                  {USER_ROLE_OPTIONS.map((opt) => (
                    <option key={opt.role} value={opt.role}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
              {role !== 'Admin' && role !== 'Inspektur' && (
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Penanggung Jawab
                  </span>
                  <select
                    value={irban}
                    disabled={Boolean(editingLinkedPegawai || (!editingUser && selectedPegawaiId))}
                    onChange={(e) => setIrban(e.target.value as IrbanCode)}
                    className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm disabled:bg-background disabled:text-on-surface-variant"
                  >
                    {IRBAN_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                  {(editingLinkedPegawai || (!editingUser && selectedPegawaiId)) && (
                    <span className="font-body text-[11px] text-on-surface-variant">
                      Mengikuti wilayah kerja pegawai di Master Data → Data Pegawai APIP.
                    </span>
                  )}
                </label>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-outline bg-background flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded border border-outline bg-surface font-label text-label-sm hover:bg-hover-tint"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded bg-primary text-on-primary font-label text-label-sm hover:opacity-95"
              >
                {editingUser ? 'Simpan Perubahan' : 'Tambahkan'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
