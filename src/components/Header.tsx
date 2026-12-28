import React, { useEffect, useRef, useState } from 'react';
import { Bell, Calendar, Check, ChevronRight, Menu, UserRoundCog } from 'lucide-react';
import { getTahunAnggaranOptions, useApipStore } from '../store/useApipStore';
import { NavRoute } from '../types';

const ROUTE_META: Record<NavRoute, { breadcrumb: string; title: string }> = {
  dashboard: { breadcrumb: 'Dashboard Utama', title: 'RINGKASAN PENUGASAN APIP' },
  usulan: { breadcrumb: 'Usulan Penugasan', title: 'FORMULIR USULAN PENUGASAN' },
  daftar: { breadcrumb: 'Daftar Penugasan', title: 'DAFTAR PENUGASAN APIP' },
  verifikasi: { breadcrumb: 'Verifikasi Administrasi', title: 'VERIFIKASI ADMINISTRASI' },
  'persetujuan-irban': { breadcrumb: 'Persetujuan Irban', title: 'PERSETUJUAN IRBAN WILAYAH' },
  'persetujuan-inspektur': {
    breadcrumb: 'Persetujuan Inspektur',
    title: 'PERSETUJUAN INSPEKTUR DAERAH',
  },
  'nomor-sp': { breadcrumb: 'Administrasi Nomor SP', title: 'ADMINISTRASI NOMOR SP' },
  generator: { breadcrumb: 'Generator Dokumen', title: 'GENERATOR DOKUMEN DOCX' },
  monitoring: { breadcrumb: 'Monitoring Penugasan', title: 'MONITORING PENUGASAN' },
  arsip: { breadcrumb: 'Arsip Digital', title: 'ARSIP DIGITAL PENUGASAN' },
  master: { breadcrumb: 'Master Data', title: 'MASTER DATA OPD & PEGAWAI' },
  pengaturan: { breadcrumb: 'Pengaturan', title: 'PENGATURAN SISTEM' },
};

interface HeaderProps {
  onOpenMobileMenu: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenMobileMenu }) => {
  const {
    activeRoute,
    setActiveRoute,
    tahunAnggaran,
    setTahunAnggaran,
    settings,
    activeUser,
    userProfiles,
    switchUser,
    notifications,
    unreadCount,
    markNotificationRead,
    markAllNotificationsRead,
  } = useApipStore();

  const yearOptions = getTahunAnggaranOptions(settings, tahunAnggaran);

  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const meta = ROUTE_META[activeRoute];

  return (
    <header className="sticky top-0 z-20 bg-surface border-b border-outline px-gutter-md lg:px-gutter-lg py-3 flex flex-wrap items-center justify-between gap-gutter-md">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Buka menu navigasi"
          className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded border border-outline text-on-surface hover:bg-hover-tint shrink-0"
        >
          <Menu className="w-5 h-5" aria-hidden={true} />
        </button>
        <div className="min-w-0">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-on-surface-variant mb-0.5">
            <button
              type="button"
              onClick={() => setActiveRoute('dashboard')}
              className="font-label text-label-sm hover:text-primary whitespace-nowrap"
            >
              Beranda
            </button>
            <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
            <span className="font-label text-label-sm text-primary truncate">
              {meta.breadcrumb}
            </span>
          </nav>
          <h1 className="font-headline text-headline-md sm:text-headline-lg text-on-surface truncate">
            {meta.title}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {/* Tahun Anggaran */}
        <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded border border-outline bg-background">
          <Calendar className="w-4 h-4 text-primary shrink-0" aria-hidden={true} />
          <label htmlFor="tahun-anggaran" className="sr-only">
            Tahun Anggaran
          </label>
          <select
            id="tahun-anggaran"
            value={tahunAnggaran}
            onChange={(e) => setTahunAnggaran(Number(e.target.value))}
            className="border-0 bg-transparent p-0 pr-1 font-label text-label-lg text-on-surface focus:outline-none focus:ring-0 tabular-nums cursor-pointer"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                TA {y}
              </option>
            ))}
          </select>
        </div>

        {/* Notifikasi */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => {
              setNotifOpen((v) => !v);
              setProfileOpen(false);
            }}
            aria-label={`Notifikasi penugasan (${unreadCount} belum dibaca)`}
            className="relative inline-flex items-center justify-center w-10 h-10 rounded bg-surface text-on-surface border border-outline hover:bg-hover-tint transition-colors"
          >
            <Bell className="w-4 h-4" aria-hidden={true} />
            {unreadCount > 0 && (
              <span
                aria-hidden="true"
                className="absolute -top-1.5 -right-1.5 inline-flex items-center justify-center min-w-5 h-5 px-1 rounded-full bg-danger text-on-danger font-label text-label-sm tabular-nums"
              >
                {unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-lg bg-surface border border-outline shadow-lg z-50 overflow-hidden">
              <div className="px-4 py-3 border-b border-outline flex items-center justify-between">
                <span className="font-title text-title-md text-on-surface">
                  Notifikasi Penugasan
                </span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllNotificationsRead}
                    className="font-label text-label-sm text-primary hover:underline"
                  >
                    Tandai dibaca
                  </button>
                )}
              </div>
              <ul className="divide-y divide-outline max-h-80 overflow-y-auto">
                {notifications.length === 0 ? (
                  <li className="p-4 text-center font-body text-body-sm text-on-surface-variant">
                    Belum ada notifikasi.
                  </li>
                ) : (
                  notifications.map((n) => (
                    <li key={n.id}>
                      <button
                        type="button"
                        onClick={() => {
                          markNotificationRead(n.id);
                          setActiveRoute(n.route);
                          setNotifOpen(false);
                        }}
                        className={`w-full text-left px-4 py-3 hover:bg-hover-tint transition-colors ${
                          n.read ? 'bg-surface' : 'bg-primary-container/50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-label text-label-lg text-on-surface">
                            {n.title}
                          </span>
                          <span className="font-label text-[11px] text-on-surface-variant whitespace-nowrap">
                            {n.timestamp}
                          </span>
                        </div>
                        <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                          {n.description}
                        </p>
                      </button>
                    </li>
                  ))
                )}
              </ul>
            </div>
          )}
        </div>

        {/* Profil Pengguna & Role Switcher */}
        <div className="relative pl-3 border-l border-outline" ref={profileRef}>
          <button
            type="button"
            onClick={() => {
              setProfileOpen((v) => !v);
              setNotifOpen(false);
            }}
            className="flex items-center gap-2.5 text-left rounded-md py-1 px-1.5 hover:bg-hover-tint transition-colors"
            aria-label="Profil pengguna dan ganti peran"
          >
            <div
              className={`w-9 h-9 rounded-full flex items-center justify-center font-label text-label-lg shrink-0 ${activeUser.avatarColor}`}
            >
              {activeUser.initials}
            </div>
            <div className="hidden md:block">
              <div className="font-label text-label-lg text-on-surface leading-tight whitespace-nowrap">
                {activeUser.name}
              </div>
              <div className="font-label text-label-sm text-on-surface-variant whitespace-nowrap">
                {activeUser.roleLabel}
              </div>
            </div>
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-72 rounded-lg bg-surface border border-outline shadow-lg z-50 overflow-hidden">
              <div className="px-4 py-3 border-b border-outline bg-background flex items-center gap-2">
                <UserRoundCog className="w-4 h-4 text-primary" aria-hidden={true} />
                <span className="font-label text-label-lg text-on-surface">
                  Simulasi Peran Pengguna
                </span>
              </div>
              <div className="p-1.5 flex flex-col gap-0.5">
                {userProfiles.map((u) => {
                  const selected = u.id === activeUser.id;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        switchUser(u.id);
                        setProfileOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-left transition-colors ${
                        selected ? 'bg-primary-container' : 'hover:bg-hover-tint'
                      }`}
                    >
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center font-label text-label-sm shrink-0 ${u.avatarColor}`}
                      >
                        {u.initials}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="font-label text-label-lg text-on-surface truncate">
                          {u.name}
                        </div>
                        <div className="font-body text-body-sm text-on-surface-variant truncate">
                          {u.roleLabel}
                        </div>
                      </div>
                      {selected && <Check className="w-4 h-4 text-primary shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
