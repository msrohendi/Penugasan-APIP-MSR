import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from 'firebase/auth';
import { auth } from './firebase';

export const SCOPES = ['https://www.googleapis.com/auth/drive.file'];

const baseProvider = new GoogleAuthProvider();
baseProvider.setCustomParameters({ prompt: 'select_account' });

const driveProvider = new GoogleAuthProvider();
SCOPES.forEach((scope) => driveProvider.addScope(scope));

let isSigningIn = false;
// Strictly in-memory Drive OAuth token cache — never persisted in localStorage or sessionStorage
let cachedAccessToken: string | null = null;

/**
 * Memantau sesi login Google / Firebase Auth yang tersimpan otomatis di browser
 * (tidak terhapus saat muat ulang halaman).
 */
export const initAuthUser = (onUserChange: (user: User | null) => void) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (!user) {
      cachedAccessToken = null;
    }
    onUserChange(user);
  });
};

/**
 * Memantau ketersediaan sesi Google Drive (memerlukan token akses aktif di memori).
 */
export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        if (onAuthFailure) onAuthFailure();
      }
    } else {
      cachedAccessToken = null;
      if (onAuthFailure) onAuthFailure();
    }
  });
};

function formatGoogleAuthError(error: unknown): Error {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  const hostname =
    typeof window !== 'undefined' && window.location?.hostname
      ? window.location.hostname
      : 'domain ini';

  switch (code) {
    case 'auth/unauthorized-domain':
      return new Error(
        `Domain "${hostname}" belum diizinkan di Firebase Authentication. Tambahkan "${hostname}" di Firebase Console → Authentication → Settings → Authorized domains, lalu coba login kembali.`
      );
    case 'auth/popup-blocked':
      return new Error(
        'Jendela login Google diblokir oleh browser. Izinkan pop-up untuk situs ini lalu coba kembali.'
      );
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return new Error('Jendela login Google ditutup sebelum selesai.');
    case 'auth/network-request-failed':
      return new Error(
        'Koneksi jaringan terputus saat menghubungi Google/Firebase. Periksa internet Anda dan coba lagi.'
      );
    default:
      if (error instanceof Error && error.message) {
        return error;
      }
      return new Error('Login Google dibatalkan atau gagal. Pastikan pop-up browser diizinkan.');
  }
}

/**
 * Login Google ringan untuk sinkronisasi data lintas perangkat (Firebase Firestore).
 * Sesi tetap aktif di perangkat ini meskipun halaman dimuat ulang.
 */
export const signInCloudUser = async (): Promise<User> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, baseProvider);
    return result.user;
  } catch (err) {
    throw formatGoogleAuthError(err);
  } finally {
    isSigningIn = false;
  }
};

/**
 * Login Google dengan izin Google Drive (drive.file) sekaligus mengaktifkan
 * sesi Firebase Auth untuk sinkronisasi lintas perangkat.
 */
export const googleSignIn = async (): Promise<{
  user: User;
  accessToken: string;
}> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, driveProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Tidak dapat memperoleh token akses Google Drive.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (err) {
    throw formatGoogleAuthError(err);
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const hasDriveAccessToken = (): boolean => {
  return cachedAccessToken !== null;
};

export const getCurrentAuthUser = (): User | null => {
  return auth.currentUser;
};

export const clearDriveTokenOnly = (): void => {
  cachedAccessToken = null;
};

export const logoutGoogle = async (): Promise<void> => {
  cachedAccessToken = null;
  await auth.signOut();
};
