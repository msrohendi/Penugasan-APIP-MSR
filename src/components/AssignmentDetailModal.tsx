import React from 'react';
import {
  Calendar,
  FileText,
  Pencil,
  Users,
  X,
  Building2,
  Clock,
  FileCheck2,
  Hash,
} from 'lucide-react';
import { AssignmentRecord } from '../types';
import { formatDateId, formatRupiah } from '../utils/dateUtils';
import { StatusBadge } from './StatusBadge';
import { useApipStore } from '../store/useApipStore';

interface AssignmentDetailModalProps {
  assignment: AssignmentRecord | null;
  onClose: () => void;
}

export const AssignmentDetailModal: React.FC<AssignmentDetailModalProps> = ({
  assignment,
  onClose,
}) => {
  const { setActiveRoute, openAssignmentForEdit, openAssignmentInGenerator } = useApipStore();

  if (!assignment) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-sidebar/60 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-assignment-title"
      onClick={onClose}
    >
      <div
        className="bg-surface rounded-lg border border-outline shadow-xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <header className="px-gutter-lg py-4 border-b border-outline flex items-start justify-between gap-4 bg-background">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="font-mono text-mono-sm text-primary tabular-nums">
                {assignment.nomorRegister}
              </span>
              <span className="text-on-surface-variant text-xs">·</span>
              <span className="font-label text-label-sm text-on-surface-variant">
                Versi {assignment.version}
              </span>
              <StatusBadge status={assignment.status} />
            </div>
            <h2
              id="modal-assignment-title"
              className="font-headline text-headline-md text-on-surface"
            >
              {assignment.namaPenugasan}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail penugasan"
            className="inline-flex items-center justify-center w-9 h-9 rounded border border-outline bg-surface text-on-surface hover:bg-hover-tint shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Body */}
        <div className="p-gutter-lg overflow-y-auto flex flex-col gap-5">
          {assignment.catatanTerakhir && (
            <div className="rounded-md bg-primary-container/60 border border-outline px-4 py-3 font-body text-body-sm text-on-primary-container">
              <strong className="font-semibold">Catatan terakhir:</strong>{' '}
              {assignment.catatanTerakhir}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="font-label text-label-sm text-on-surface-variant">
                Jenis &amp; Penanggung Jawab
              </div>
              <div className="font-body text-body-md text-on-surface mt-0.5">
                {assignment.jenisPenugasan} · {assignment.irban}
              </div>
            </div>
            <div>
              <div className="font-label text-label-sm text-on-surface-variant">
                Nomor Surat Perintah (SP)
              </div>
              <div className="font-mono text-mono-sm text-on-surface mt-0.5 tabular-nums">
                {assignment.nomorSp || 'Belum diterbitkan'}
              </div>
            </div>
            <div>
              <div className="font-label text-label-sm text-on-surface-variant flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-primary" />
                Periode Pelaksanaan
              </div>
              <div className="font-body text-body-md text-on-surface mt-0.5 tabular-nums">
                {formatDateId(assignment.tanggalMulai)} – {formatDateId(assignment.tanggalSelesai)} (
                {assignment.hariKerja} Hari Kerja)
              </div>
            </div>
            <div>
              <div className="font-label text-label-sm text-on-surface-variant">
                Anggaran &amp; Alat Angkutan
              </div>
              <div className="font-body text-body-md text-on-surface mt-0.5 tabular-nums">
                {formatRupiah(assignment.biayaEstimasi)} · {assignment.alatAngkutan}
              </div>
            </div>
            <div className="sm:col-span-2">
              <div className="font-label text-label-sm text-on-surface-variant">
                Uraian Penugasan
              </div>
              <p className="font-body text-body-md text-on-surface mt-0.5">
                {assignment.uraianPenugasan}
              </p>
            </div>
            <div className="sm:col-span-2">
              <div className="font-label text-label-sm text-on-surface-variant">
                Dasar Surat Perintah
              </div>
              <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                {assignment.dasarSp}
              </p>
            </div>
          </div>

          {/* OPD Targets */}
          <div>
            <h3 className="font-title text-title-md text-on-surface mb-2 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-primary" />
              Objek Pemeriksaan ({assignment.opdTargets.length} OPD)
            </h3>
            <div className="divide-y divide-outline border border-outline rounded-md overflow-hidden">
              {assignment.opdTargets.map((t) => (
                <div key={t.id} className="px-4 py-3 bg-surface">
                  <div className="font-label text-label-lg text-on-surface">{t.opdName}</div>
                  <div className="font-body text-body-sm text-on-surface-variant">
                    Auditi: {t.auditiName} · Tujuan SPPD: {t.tujuanSppd}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Susunan Tim */}
          <div>
            <h3 className="font-title text-title-md text-on-surface mb-2 flex items-center gap-2">
              <Users className="w-4 h-4 text-primary" />
              Susunan Tim Pengawasan ({assignment.team.length} Personel)
            </h3>
            <div className="overflow-x-auto border border-outline rounded-md">
              <table className="w-full text-left border-collapse">
                <thead className="bg-navy-header text-on-navy-header">
                  <tr>
                    <th className="px-3 py-2 font-label text-label-sm uppercase">Peran</th>
                    <th className="px-3 py-2 font-label text-label-sm uppercase">Nama Pegawai</th>
                    <th className="px-3 py-2 font-label text-label-sm uppercase">NIP</th>
                    <th className="px-3 py-2 font-label text-label-sm uppercase text-right">Hari</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline bg-surface">
                  {assignment.team.map((m) => (
                    <tr key={m.id}>
                      <td className="px-3 py-2.5 font-label text-label-sm text-on-surface">
                        {m.role}
                      </td>
                      <td className="px-3 py-2.5 font-body text-body-sm text-on-surface">
                        {m.name}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-mono-sm text-on-surface-variant tabular-nums">
                        {m.nip}
                      </td>
                      <td className="px-3 py-2.5 font-body text-body-sm text-on-surface text-right tabular-nums">
                        {m.days} Hari
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Riwayat Alur */}
          {assignment.logs.length > 0 && (
            <div>
              <h3 className="font-title text-title-md text-on-surface mb-2 flex items-center gap-2">
                <Clock className="w-4 h-4 text-primary" />
                Riwayat Persetujuan &amp; Status
              </h3>
              <ul className="divide-y divide-outline border border-outline rounded-md bg-surface">
                {assignment.logs.map((log) => (
                  <li key={log.id} className="px-4 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-label text-label-lg text-on-surface">{log.action}</span>
                      <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                        {log.timestamp}
                      </span>
                    </div>
                    <div className="font-body text-body-sm text-on-surface-variant">
                      {log.actor} ({log.role}) · {log.note}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <footer className="px-gutter-lg py-3.5 border-t border-outline bg-background flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded border border-outline bg-surface text-on-surface font-label text-label-lg hover:bg-hover-tint"
          >
            Tutup
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {(assignment.status === 'Draft' || assignment.status === 'Dikembalikan') && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  openAssignmentForEdit(assignment.id);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-95"
              >
                <Pencil className="w-4 h-4" />
                <span>Edit Usulan</span>
              </button>
            )}
            {(assignment.status === 'Diajukan' || assignment.status === 'Verifikasi') && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  setActiveRoute('verifikasi');
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-95"
              >
                <FileCheck2 className="w-4 h-4" />
                <span>Buka Verifikasi</span>
              </button>
            )}
            {assignment.status === 'Disetujui' && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  setActiveRoute('nomor-sp');
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-95"
              >
                <Hash className="w-4 h-4" />
                <span>Terbitkan Nomor SP</span>
              </button>
            )}
            {(assignment.status === 'Diterbitkan' || assignment.status === 'Selesai') && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  openAssignmentInGenerator(assignment.id);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-95"
              >
                <FileText className="w-4 h-4" />
                <span>Generate Dokumen</span>
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
};
