import React, { useMemo, useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, Clock, Filter, Search } from 'lucide-react';
import { useApipStore } from '../store/useApipStore';
import { formatPeriodId } from '../utils/dateUtils';
import { getSpDeadlineInfo, SP_EXPIRING_SOON_DAYS } from '../utils/spDeadline';
import { SpDeadlineBadge } from '../components/SpDeadlineBadge';
import { StatusBadge } from '../components/StatusBadge';
import { IRBAN_OPTIONS } from '../types';

export const MonitoringPage: React.FC = () => {
  const { assignments, updateMonitoringProgress, hasPermission } = useApipStore();
  const canUpdate = hasPermission('manage_monitoring');

  const [irbanFilter, setIrbanFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [deadlineOnly, setDeadlineOnly] = useState(false);
  const [query, setQuery] = useState('');

  const allMonitored = useMemo(
    () =>
      assignments.filter((a) =>
        ['Diterbitkan', 'Disetujui', 'Menunggu Persetujuan', 'Selesai'].includes(a.status)
      ),
    [assignments]
  );

  const alertCount = useMemo(
    () => allMonitored.filter((a) => getSpDeadlineInfo(a) !== null).length,
    [allMonitored]
  );

  const monitored = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allMonitored.filter((a) => {
      if (irbanFilter !== 'ALL' && a.irban !== irbanFilter) return false;
      if (statusFilter !== 'ALL' && a.status !== statusFilter) return false;
      if (deadlineOnly && !getSpDeadlineInfo(a)) return false;
      if (!q) return true;
      return `${a.nomorRegister} ${a.namaPenugasan} ${a.irban} ${a.nomorSp || ''} ${a.opdTargets
        .map((t) => t.opdName)
        .join(' ')}`
        .toLowerCase()
        .includes(q);
    });
  }, [allMonitored, deadlineOnly, irbanFilter, query, statusFilter]);

  const avgProgress = useMemo(() => {
    if (monitored.length === 0) return 0;
    return Math.round(
      monitored.reduce((acc, a) => acc + a.progressPercent, 0) / monitored.length
    );
  }, [monitored]);

  const irbanCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: allMonitored.length };
    IRBAN_OPTIONS.forEach((irban) => {
      counts[irban] = allMonitored.filter((a) => a.irban === irban).length;
    });
    return counts;
  }, [allMonitored]);

  return (
    <div className="flex flex-col gap-section">
      <section className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
        <article className="bg-surface rounded-lg border border-outline p-5 shadow-sm flex items-center gap-4">
          <div className="w-11 h-11 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <div className="font-label text-label-sm text-on-surface-variant uppercase">
              Penugasan Dipantau {irbanFilter !== 'ALL' ? `(${irbanFilter})` : ''}
            </div>
            <div className="font-headline text-headline-lg text-on-surface tabular-nums">
              {monitored.length} Aktif
            </div>
          </div>
        </article>
        <article className="bg-surface rounded-lg border border-outline p-5 shadow-sm flex items-center gap-4">
          <div className="w-11 h-11 rounded-full bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <div className="font-label text-label-sm text-on-surface-variant uppercase">
              Rata-Rata Capaian
            </div>
            <div className="font-headline text-headline-lg text-on-surface tabular-nums">
              {avgProgress}%
            </div>
          </div>
        </article>
        <article className="bg-surface rounded-lg border border-outline p-5 shadow-sm flex items-center gap-4">
          <div className="w-11 h-11 rounded-full bg-success-container text-on-success-container flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <div className="font-label text-label-sm text-on-surface-variant uppercase">
              Telah Selesai
            </div>
            <div className="font-headline text-headline-lg text-on-surface tabular-nums">
              {monitored.filter((a) => a.status === 'Selesai').length} Penugasan
            </div>
          </div>
        </article>
      </section>

      {alertCount > 0 && (
        <div className="rounded-lg border border-warning/50 bg-warning-container/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-on-warning-container">
            <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden={true} />
            <span className="font-body text-body-sm">
              Terdapat <strong className="tabular-nums">{alertCount} Surat Perintah (SP)</strong>{' '}
              yang lewat batas waktu atau akan berakhir dalam ≤ {SP_EXPIRING_SOON_DAYS} hari.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setDeadlineOnly((v) => !v)}
            className={`px-3 py-1.5 rounded font-label text-label-sm border transition-colors ${
              deadlineOnly
                ? 'bg-warning text-on-warning border-warning'
                : 'bg-surface text-on-surface border-outline hover:bg-hover-tint'
            }`}
          >
            {deadlineOnly ? 'Tampilkan Semua' : `Fokus SP Mendesak (${alertCount})`}
          </button>
        </div>
      )}

      <section className="bg-surface rounded-lg border border-outline p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
        <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">
              PROGRES PELAKSANAAN PENGAWASAN
            </h2>
            <p className="font-body text-body-sm text-on-surface-variant">
              Filter berdasarkan Penanggung Jawab (Irban) untuk memantau capaian tim dan status
              lapangan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari register, OPD, SP..."
                className="h-10 pl-9 pr-3 rounded border border-outline bg-background text-on-surface font-body text-body-sm focus:border-primary focus:outline-none w-56"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <Filter className="w-4 h-4 text-on-surface-variant shrink-0" />
              <select
                value={irbanFilter}
                onChange={(e) => setIrbanFilter(e.target.value)}
                aria-label="Filter Penanggung Jawab (Irban)"
                className="h-10 px-3 rounded border border-outline bg-background text-on-surface font-label text-label-sm focus:border-primary focus:outline-none"
              >
                <option value="ALL">Semua Irban ({irbanCounts.ALL})</option>
                {IRBAN_OPTIONS.map((irban) => (
                  <option key={irban} value={irban}>
                    {irban} ({irbanCounts[irban] || 0})
                  </option>
                ))}
              </select>
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter status pelaksanaan"
              className="h-10 px-3 rounded border border-outline bg-background text-on-surface font-label text-label-sm focus:border-primary focus:outline-none"
            >
              <option value="ALL">Semua Status</option>
              <option value="Menunggu Persetujuan">Menunggu Persetujuan</option>
              <option value="Disetujui">Disetujui</option>
              <option value="Diterbitkan">Diterbitkan</option>
              <option value="Selesai">Selesai</option>
            </select>
          </div>
        </header>

        {/* Tombol Cepat Penanggung Jawab (Irban) */}
        <div className="flex flex-wrap items-center gap-1.5 pb-1">
          <button
            type="button"
            onClick={() => setIrbanFilter('ALL')}
            className={`px-3 py-1.5 rounded font-label text-[12px] border transition-colors ${
              irbanFilter === 'ALL'
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-background text-on-surface-variant border-outline hover:bg-hover-tint'
            }`}
          >
            Semua Irban ({irbanCounts.ALL})
          </button>
          {IRBAN_OPTIONS.map((irban) => (
            <button
              key={irban}
              type="button"
              onClick={() => setIrbanFilter(irban)}
              className={`px-3 py-1.5 rounded font-label text-[12px] border transition-colors ${
                irbanFilter === irban
                  ? 'bg-primary text-on-primary border-primary'
                  : 'bg-background text-on-surface-variant border-outline hover:bg-hover-tint'
              }`}
            >
              {irban} ({irbanCounts[irban] || 0})
            </button>
          ))}
        </div>

        <div className="divide-y divide-outline border border-outline rounded-md overflow-hidden">
          {monitored.length === 0 ? (
            <div className="p-10 text-center font-body text-body-sm text-on-surface-variant">
              Tidak ada penugasan yang dipantau untuk filter Penanggung Jawab ({irbanFilter}) saat
              ini.
            </div>
          ) : (
            monitored.map((a) => {
              const deadlineInfo = getSpDeadlineInfo(a);
              return (
              <div
                key={a.id}
                className={`p-gutter-md flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-hover-tint transition-colors ${
                  deadlineInfo?.level === 'expired' || deadlineInfo?.level === 'due-today'
                    ? 'bg-danger-container/15'
                    : deadlineInfo
                    ? 'bg-warning-container/15'
                    : 'bg-surface'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="font-mono text-mono-sm text-primary tabular-nums">
                      {a.nomorRegister}
                    </span>
                    <StatusBadge status={a.status} compact />
                    {deadlineInfo && <SpDeadlineBadge info={deadlineInfo} />}
                    <span className="inline-flex px-2 py-0.5 rounded bg-accent-cyan-container text-on-accent-cyan-container font-label text-[11px]">
                      {a.irban}
                    </span>
                    <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
                      {formatPeriodId(a.tanggalMulai, a.tanggalSelesai)}
                    </span>
                  </div>
                  <div className="font-title text-title-md text-on-surface">{a.namaPenugasan}</div>
                  <div className="font-body text-body-sm text-on-surface-variant">
                    {a.opdTargets.map((t) => t.opdName).join(', ')}
                    {a.nomorSp ? ` • SP: ${a.nomorSp}` : ''}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-4 lg:w-[400px] shrink-0">
                  <div className="flex-1 flex flex-col gap-1">
                    <div className="flex items-center justify-between font-label text-label-sm">
                      <span className="text-on-surface-variant">Progres</span>
                      <span className="text-primary tabular-nums">{a.progressPercent}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      disabled={!canUpdate}
                      value={a.progressPercent}
                      aria-label={`Progres ${a.nomorRegister}`}
                      onChange={(e) =>
                        updateMonitoringProgress(a.id, Number(e.target.value), false)
                      }
                      className="w-full accent-primary cursor-pointer disabled:opacity-50"
                    />
                  </div>

                  {a.status !== 'Selesai' ? (
                    <button
                      type="button"
                      disabled={!canUpdate}
                      onClick={() => updateMonitoringProgress(a.id, 100, true)}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded bg-success text-on-success font-label text-label-sm hover:opacity-90 disabled:opacity-40 whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Tandai Selesai</span>
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-success-container text-on-success-container font-label text-label-sm whitespace-nowrap">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Terealisasi</span>
                    </span>
                  )}
                </div>
              </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};
