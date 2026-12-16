import {
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { getFirebaseApp } from '@/lib/firebaseApp';
import type { AuthAdapter, AuthUser } from './types';

const firebaseAuth = getAuth(getFirebaseApp());

function toAuthUser(user: User): AuthUser {
  return { uid: user.uid, email: user.email, displayName: user.displayName };
}

export const auth: AuthAdapter = {
  get currentUser(): AuthUser | null {
    return firebaseAuth.currentUser ? toAuthUser(firebaseAuth.currentUser) : null;
  },

  onAuthStateChanged(callback) {
    return onAuthStateChanged(firebaseAuth, (user) => callback(user ? toAuthUser(user) : null));
  },

  async signIn(email, password) {
    const credential = await signInWithEmailAndPassword(firebaseAuth, email.trim(), password);
    return toAuthUser(credential.user);
  },

  async register(email, password, displayName) {
    const credential = await createUserWithEmailAndPassword(firebaseAuth, email.trim(), password);
    await updateProfile(credential.user, { displayName });
    return toAuthUser(credential.user);
  },

  /**
   * الدخول بجوجل: popup أولاً (أسرع ويرجع لنفس التبويب)، ولو المتصفح منع النافذة
   * أو رفض العملية بنحوّل تلقائياً لـ redirect. (نفس الصفحة ثابتة الـ origin.)
   */
  async signInWithGoogle() {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      const credential = await signInWithPopup(firebaseAuth, provider);
      return { kind: 'success', user: toAuthUser(credential.user) };
    } catch (error) {
      const code = String((error as { code?: unknown })?.code ?? '');
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment' ||
        code === 'auth/cancelled-popup-request'
      ) {
        await signInWithRedirect(firebaseAuth, provider);
        return { kind: 'redirect' };
      }
      throw error;
    }
  },

  async completeGoogleRedirect() {
    const credential = await getRedirectResult(firebaseAuth);
    return credential ? toAuthUser(credential.user) : null;
  },

  async signOut() {
    await firebaseSignOut(firebaseAuth);
  },

  async deleteCurrentUser() {
    const user = firebaseAuth.currentUser;
    if (user) await deleteUser(user);
  },

  async sendPasswordReset(email) {
    await sendPasswordResetEmail(firebaseAuth, email.trim());
  },

  async updateDisplayName(name) {
    if (firebaseAuth.currentUser) {
      await updateProfile(firebaseAuth.currentUser, { displayName: name });
    }
  },
};
