import React, { useMemo, useState } from 'react';
import {
  Check,
  Pencil,
  RotateCcw,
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
  PERMISSION_DEFINITIONS,
  PermissionKey,
  USER_ROLE_OPTIONS,
  UserProfile,
  UserRole,
} from '../../types';

export const RoleAccessPanel: React.FC = () => {
  const {
    activeUser,
    userProfiles,
    rolePermissions,
    hasPermission,
    switchUser,
    updateRolePermissions,
    resetRolePermissions,
    addUserProfile,
    updateUserProfile,
    deleteUserProfile,
  } = useApipStore();

  const isAdmin = activeUser.role === 'Admin';
  const canManage = isAdmin || hasPermission('manage_settings');
  const adminAccount = useMemo(
    () => userProfiles.find((u) => u.role === 'Admin'),
    [userProfiles]
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [name, setName] = useState('');
  const [nip, setNip] = useState('');
  const [role, setRole] = useState<UserRole>('Ketua Tim');
  const [irban, setIrban] = useState<IrbanCode>('Irban II');
  const [formError, setFormError] = useState<string | null>(null);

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

  const openAddModal = () => {
    setEditingUser(null);
    setName('');
    setNip('');
    setRole('Ketua Tim');
    setIrban('Irban II');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (u: UserProfile) => {
    setEditingUser(u);
    setName(u.name);
    setNip(u.nip);
    setRole(u.role);
    setIrban(u.irban || 'Irban II');
    setFormError(null);
    setModalOpen(true);
  };

  const handleSaveUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Nama lengkap pengguna wajib diisi.');
      return;
    }
    if (!nip.trim()) {
      setFormError('NIP pengguna wajib diisi.');
      return;
    }
    const irbanless = role === 'Admin' || role === 'Inspektur';
    if (editingUser) {
      updateUserProfile(editingUser.id, {
        name: name.trim(),
        nip: nip.trim(),
        role,
        irban: irbanless ? undefined : irban,
      });
    } else {
      addUserProfile({
        name: name.trim(),
        nip: nip.trim(),
        role,
        irban: irbanless ? undefined : irban,
      });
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
                Tambahkan atau ubah peran pengguna serta Penanggung Jawab. Perubahan langsung tercatat di Audit Log.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={!canManage}
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-primary text-on-primary font-label text-label-sm hover:opacity-95 disabled:opacity-40"
          >
            <UserPlus className="w-4 h-4" />
            <span>Tambah Pengguna</span>
          </button>
        </header>

        <div className="overflow-x-auto rounded-md border border-outline">
          <table className="w-full text-left border-collapse min-w-[740px]">
            <thead className="bg-navy-header text-on-navy-header">
              <tr>
                <th className="px-4 py-3 font-label text-label-sm uppercase">Pengguna</th>
                <th className="px-4 py-3 font-label text-label-sm uppercase">NIP</th>
                <th className="px-4 py-3 font-label text-label-sm uppercase">Role</th>
                <th className="px-4 py-3 font-label text-label-sm uppercase">Penanggung Jawab</th>
                <th className="px-4 py-3 font-label text-label-sm uppercase text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline bg-surface">
              {userProfiles.map((u) => {
                const meta = USER_ROLE_OPTIONS.find((r) => r.role === u.role);
                const isSelf = u.id === activeUser.id;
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
                          <div className="font-label text-label-lg text-on-surface flex items-center gap-2">
                            <span className="truncate">{u.name}</span>
                            {isSelf && (
                              <span className="px-1.5 py-0.5 rounded bg-primary-container text-on-primary-container text-[10px]">
                                Login
                              </span>
                            )}
                          </div>
                          <div className="font-body text-[12px] text-on-surface-variant">
                            {u.roleLabel}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-mono-sm text-on-surface-variant tabular-nums">
                      {u.nip}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded font-label text-label-sm whitespace-nowrap ${
                          meta?.badgeClass || 'bg-background text-on-surface'
                        }`}
                      >
                        {u.role === 'Pengendali Teknis' ? 'Pengendali Teknis (Supervisor)' : u.role}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-body text-body-sm text-on-surface">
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
                          disabled={!canManage || isSelf || userProfiles.length <= 1}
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
              })}
            </tbody>
          </table>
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
                {editingUser ? 'Edit Pengguna & Role' : 'Tambah Pengguna Baru'}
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
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Nama Lengkap
                </span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Budi Santoso, S.E."
                  className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">NIP</span>
                <input
                  type="text"
                  value={nip}
                  onChange={(e) => setNip(e.target.value)}
                  placeholder="18 digit NIP"
                  className="h-10 px-3 rounded border border-outline bg-surface font-mono text-mono-sm"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">Role</span>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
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
                    onChange={(e) => setIrban(e.target.value as IrbanCode)}
                    className="h-10 px-3 rounded border border-outline bg-surface font-body text-body-sm"
                  >
                    {IRBAN_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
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
