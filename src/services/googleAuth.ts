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

/**
 * Login Google ringan untuk sinkronisasi data lintas perangkat (Firebase Firestore).
 * Sesi tetap aktif di perangkat ini meskipun halaman dimuat ulang.
 */
export const signInCloudUser = async (): Promise<User> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, baseProvider);
    return result.user;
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
