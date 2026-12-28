import React from 'react';
import {
  Activity,
  Award,
  ClipboardList,
  Database,
  FileCheck2,
  FilePlus2,
  FileText,
  FolderArchive,
  Hash,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { NavRoute } from '../types';
import { useApipStore } from '../store/useApipStore';

interface NavItem {
  id: NavRoute;
  label: string;
  icon: React.FC<{ className?: string; 'aria-hidden'?: boolean }>;
  badgeCount?: number;
}

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}) => {
  const { activeRoute, setActiveRoute, setEditingAssignmentId, assignments, settings } =
    useApipStore();

  const verifikasiCount = assignments.filter(
    (a) => a.status === 'Diajukan' || a.status === 'Verifikasi'
  ).length;
  const irbanCount = assignments.filter((a) => a.status === 'Menunggu Persetujuan Irban').length;
  const inspekturCount = assignments.filter((a) => a.status === 'Menunggu Persetujuan').length;
  const siapSpCount = assignments.filter((a) => a.status === 'Disetujui').length;

  const navItems: NavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'usulan', label: 'Usulan Penugasan', icon: FilePlus2 },
    { id: 'daftar', label: 'Daftar Penugasan', icon: ClipboardList },
    {
      id: 'verifikasi',
      label: 'Verifikasi Administrasi',
      icon: FileCheck2,
      badgeCount: verifikasiCount,
    },
    {
      id: 'persetujuan-irban',
      label: 'Persetujuan Irban',
      icon: UserCheck,
      badgeCount: irbanCount,
    },
    {
      id: 'persetujuan-inspektur',
      label: 'Persetujuan Inspektur',
      icon: ShieldCheck,
      badgeCount: inspekturCount,
    },
    {
      id: 'nomor-sp',
      label: 'Administrasi Nomor SP',
      icon: Hash,
      badgeCount: siapSpCount,
    },
    { id: 'generator', label: 'Generator Dokumen', icon: FileText },
    { id: 'monitoring', label: 'Monitoring Penugasan', icon: Activity },
    { id: 'arsip', label: 'Arsip Digital', icon: FolderArchive },
    { id: 'master', label: 'Master Data', icon: Database },
    { id: 'pengaturan', label: 'Pengaturan', icon: Settings },
  ];

  const handleNavigate = (route: NavRoute) => {
    if (route === 'usulan') {
      setEditingAssignmentId(null);
    }
    setActiveRoute(route);
    onCloseMobile();
  };

  return (
    <>
      {mobileOpen && (
        <div
          onClick={onCloseMobile}
          aria-hidden="true"
          className="fixed inset-0 bg-sidebar/60 z-30 lg:hidden"
        />
      )}

      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen bg-sidebar text-on-sidebar flex flex-col justify-between shrink-0 transition-all duration-200 ${
          collapsed ? 'lg:w-20' : 'lg:w-64'
        } w-64 ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className="flex flex-col min-h-0 flex-1">
          {/* Brand Header */}
          <div className="h-16 px-gutter-md flex items-center justify-between border-b border-on-sidebar/10 shrink-0">
            <button
              type="button"
              onClick={() => handleNavigate('dashboard')}
              className="flex items-center gap-3 min-w-0 text-left"
            >
              {settings.logoAplikasiDataUrl ? (
                <div className="w-9 h-9 rounded-lg bg-surface p-0.5 flex items-center justify-center shrink-0 overflow-hidden">
                  <img
                    src={settings.logoAplikasiDataUrl}
                    alt="Logo Aplikasi"
                    className="w-full h-full object-contain rounded"
                  />
                </div>
              ) : (
                <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-primary to-secondary flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5 text-on-primary" aria-hidden={true} />
                </div>
              )}
              {!collapsed && (
                <div className="min-w-0">
                  <div className="font-title text-title-md text-on-sidebar leading-tight truncate">
                    PENUGASAN APIP
                  </div>
                  <div className="font-label text-label-sm text-on-sidebar/70 truncate">
                    Kab. Sumedang
                  </div>
                </div>
              )}
            </button>

            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={collapsed ? 'Perlebar sidebar' : 'Perkecil sidebar'}
              className="hidden lg:inline-flex items-center justify-center w-8 h-8 rounded text-on-sidebar/70 hover:text-on-sidebar hover:bg-on-sidebar/10 transition-colors shrink-0"
            >
              {collapsed ? (
                <PanelLeftOpen className="w-4 h-4" aria-hidden={true} />
              ) : (
                <PanelLeftClose className="w-4 h-4" aria-hidden={true} />
              )}
            </button>

            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Tutup menu navigasi"
              className="lg:hidden inline-flex items-center justify-center w-8 h-8 rounded text-on-sidebar/70 hover:text-on-sidebar shrink-0"
            >
              <X className="w-5 h-5" aria-hidden={true} />
            </button>
          </div>

          {/* 12 Menu Navigasi */}
          <nav aria-label="Navigasi utama" className="p-3 flex flex-col gap-1 overflow-y-auto flex-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeRoute === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  title={collapsed ? item.label : undefined}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-md text-left transition-colors duration-150 ${
                    collapsed ? 'lg:justify-center lg:px-0' : ''
                  } ${
                    isActive
                      ? 'bg-primary text-on-primary shadow-sm font-semibold'
                      : 'text-on-sidebar/80 hover:text-on-sidebar hover:bg-on-sidebar/10'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden={true} />
                  {!collapsed && (
                    <>
                      <span
                        className={`flex-1 truncate ${
                          isActive ? 'font-label text-label-lg' : 'font-body text-body-sm'
                        }`}
                      >
                        {item.label}
                      </span>
                      {item.badgeCount !== undefined && item.badgeCount > 0 && (
                        <span
                          className={`text-[11px] font-semibold tabular-nums px-1.5 py-0.5 rounded-full ${
                            isActive
                              ? 'bg-on-primary/20 text-on-primary'
                              : 'bg-on-sidebar/15 text-on-sidebar/90'
                          }`}
                        >
                          {item.badgeCount}
                        </span>
                      )}
                    </>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Catatan Instansi */}
        {!collapsed && (
          <div className="p-gutter-md shrink-0">
            <div className="rounded-md bg-on-sidebar/10 border border-on-sidebar/10 p-3.5 text-center">
              <div className="w-8 h-8 rounded-full bg-warning/20 text-warning mx-auto mb-2 flex items-center justify-center">
                <Award className="w-4 h-4" aria-hidden={true} />
              </div>
              <p className="font-body text-body-sm text-on-sidebar/90">
                Inspektorat Daerah Kabupaten Sumedang • Single Source of Truth
              </p>
            </div>
          </div>
        )}
      </aside>
    </>
  );
};
