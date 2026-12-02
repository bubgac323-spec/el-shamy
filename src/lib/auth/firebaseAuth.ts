import {
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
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

  async signOut() {
    await firebaseSignOut(firebaseAuth);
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
