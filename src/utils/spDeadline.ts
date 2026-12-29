import { AssignmentRecord } from '../types';

export const SP_EXPIRING_SOON_DAYS = 7;
export const SP_CRITICAL_DAYS = 3;

export type SpDeadlineLevel = 'expired' | 'due-today' | 'critical' | 'soon';

export interface SpDeadlineInfo {
  level: SpDeadlineLevel;
  daysRemaining: number;
  label: string;
  shortLabel: string;
  alertKey: string;
}

export interface SpDeadlineAlert {
  assignment: AssignmentRecord;
  info: SpDeadlineInfo;
}

function parseIsoLocalMidnight(isoDate: string): Date | null {
  if (!isoDate) return null;
  const parts = isoDate.split('-');
  if (parts.length !== 3) return null;
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return null;
  const dt = new Date(y, m - 1, d);
  dt.setHours(0, 0, 0, 0);
  if (Number.isNaN(dt.getTime())) return null;
  return dt;
}

function getTodayLocalMidnight(reference?: Date): Date {
  const base = reference ? new Date(reference) : new Date();
  base.setHours(0, 0, 0, 0);
  return base;
}

export function formatCountdownLabel(daysRemaining: number): {
  label: string;
  shortLabel: string;
} {
  if (daysRemaining < 0) {
    const overdue = Math.abs(daysRemaining);
    return {
      label: `SP lewat batas waktu ${overdue} hari`,
      shortLabel: `Lewat ${overdue} hari`,
    };
  }
  if (daysRemaining === 0) {
    return {
      label: 'SP berakhir hari ini',
      shortLabel: 'Berakhir hari ini',
    };
  }
  return {
    label: `SP berakhir dalam ${daysRemaining} hari`,
    shortLabel: `Sisa ${daysRemaining} hari`,
  };
}

/**
 * Mengembalikan informasi pengingat batas waktu SP untuk penugasan aktif
 * yang telah terbit SP atau berstatus Diterbitkan dan belum Selesai.
 */
export function getSpDeadlineInfo(
  assignment: AssignmentRecord,
  warningDays: number = SP_EXPIRING_SOON_DAYS,
  referenceDate?: Date
): SpDeadlineInfo | null {
  const isActiveSp =
    assignment.status === 'Diterbitkan' ||
    (Boolean(assignment.nomorSp) &&
      assignment.status !== 'Selesai' &&
      assignment.status !== 'Draft' &&
      assignment.status !== 'Dikembalikan');

  if (!isActiveSp || !assignment.tanggalSelesai) return null;

  const endDate = parseIsoLocalMidnight(assignment.tanggalSelesai);
  if (!endDate) return null;

  const today = getTodayLocalMidnight(referenceDate);
  const diffMs = endDate.getTime() - today.getTime();
  const daysRemaining = Math.round(diffMs / 86_400_000);

  if (daysRemaining > warningDays) return null;

  let level: SpDeadlineLevel;
  if (daysRemaining < 0) {
    level = 'expired';
  } else if (daysRemaining === 0) {
    level = 'due-today';
  } else if (daysRemaining <= SP_CRITICAL_DAYS) {
    level = 'critical';
  } else {
    level = 'soon';
  }

  const { label, shortLabel } = formatCountdownLabel(daysRemaining);
  return {
    level,
    daysRemaining,
    label,
    shortLabel,
    alertKey: `${assignment.id}:${assignment.tanggalSelesai}:${level}`,
  };
}

/**
 * Mengembalikan daftar seluruh SP yang lewat batas waktu atau mendekati berakhir,
 * diurutkan dari yang paling mendesak.
 */
export function getSpAlerts(
  assignments: AssignmentRecord[],
  warningDays: number = SP_EXPIRING_SOON_DAYS,
  referenceDate?: Date
): SpDeadlineAlert[] {
  const alerts: SpDeadlineAlert[] = [];
  for (const assignment of assignments) {
    const info = getSpDeadlineInfo(assignment, warningDays, referenceDate);
    if (info) {
      alerts.push({ assignment, info });
    }
  }
  alerts.sort((a, b) => a.info.daysRemaining - b.info.daysRemaining);
  return alerts;
}
