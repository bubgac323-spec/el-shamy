import { DEMO_AUTH_USERS, type DemoAuthUser } from '@/lib/demo/seed';
import { generateId } from '@/lib/utils';
import { AuthError, type AuthAdapter, type AuthUser } from './types';

const USERS_KEY = 'el-shamy:demo:auth-users:v1';
const CURRENT_KEY = 'el-shamy:demo:auth-current:v1';

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function readUsers(): DemoAuthUser[] {
  const raw = storage()?.getItem(USERS_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as DemoAuthUser[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch {
      // ignore and reseed
    }
  }
  const seeded = DEMO_AUTH_USERS.map((user) => ({ ...user }));
  storage()?.setItem(USERS_KEY, JSON.stringify(seeded));
  return seeded;
}

function writeUsers(users: DemoAuthUser[]): void {
  storage()?.setItem(USERS_KEY, JSON.stringify(users));
}

function toAuthUser(user: DemoAuthUser | undefined): AuthUser | null {
  return user ? { uid: user.uid, email: user.email, displayName: user.displayName } : null;
}

const listeners = new Set<(user: AuthUser | null) => void>();

function notify(): void {
  const current = auth.currentUser;
  for (const listener of [...listeners]) listener(current);
}

if (typeof window !== 'undefined') {
  // مزامنة الجلسة بين تبويبات المتصفح
  window.addEventListener('storage', (event) => {
    if (event.key === CURRENT_KEY || event.key === USERS_KEY) notify();
  });
}

export const auth: AuthAdapter = {
  get currentUser(): AuthUser | null {
    const uid = storage()?.getItem(CURRENT_KEY);
    if (!uid) return null;
    return toAuthUser(readUsers().find((user) => user.uid === uid));
  },

  onAuthStateChanged(callback) {
    listeners.add(callback);
    const current = auth.currentUser;
    queueMicrotask(() => {
      if (listeners.has(callback)) callback(current);
    });
    return () => {
      listeners.delete(callback);
    };
  },

  async signIn(email, password) {
    await Promise.resolve();
    const user = readUsers().find((item) => item.email.toLowerCase() === email.trim().toLowerCase());
    if (!user || user.password !== password) {
      throw new AuthError('auth/invalid-credential');
    }
    storage()?.setItem(CURRENT_KEY, user.uid);
    notify();
    return toAuthUser(user) as AuthUser;
  },

  /**
   * وضع المعاينة: بنعمل حساب جوجل تجريبي بالبريد الافتراضي (أو أول حساب طالب موجود)
   * حتى نقدر نجرّب نفس المسار بدون Firebase. القواعد الحقيقية بتتختبر على الـ emulator.
   */
  async signInWithGoogle() {
    await Promise.resolve();
    const users = readUsers();
    const existing = users.find((item) => item.email === 'ahmed@student.demo') ?? users.find((item) => item.uid.startsWith('stu-'));
    if (existing) {
      storage()?.setItem(CURRENT_KEY, existing.uid);
      notify();
      return { kind: 'success', user: toAuthUser(existing) as AuthUser };
    }
    const user: DemoAuthUser = {
      uid: `demo-google-${generateId(8)}`,
      email: 'google.student.demo@gmail.com',
      password: 'Google@123',
      displayName: 'طالب جوجل',
    };
    writeUsers([...users, user]);
    storage()?.setItem(CURRENT_KEY, user.uid);
    notify();
    return { kind: 'success', user: toAuthUser(user) as AuthUser };
  },

  async completeGoogleRedirect() {
    await Promise.resolve();
    return null;
  },

  async register(email, password, displayName) {
    await Promise.resolve();
    const users = readUsers();
    const normalized = email.trim().toLowerCase();
    if (users.some((item) => item.email.toLowerCase() === normalized)) {
      throw new AuthError('auth/email-already-in-use');
    }
    const user: DemoAuthUser = { uid: `demo-${generateId(12)}`, email: normalized, password, displayName };
    writeUsers([...users, user]);
    storage()?.setItem(CURRENT_KEY, user.uid);
    notify();
    return toAuthUser(user) as AuthUser;
  },

  async signOut() {
    await Promise.resolve();
    storage()?.removeItem(CURRENT_KEY);
    notify();
  },

  async deleteCurrentUser() {
    await Promise.resolve();
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    writeUsers(readUsers().filter((user) => user.uid !== uid));
    storage()?.removeItem(CURRENT_KEY);
    notify();
  },

  async sendPasswordReset() {
    await Promise.resolve();
    throw new AuthError('auth/demo-unsupported');
  },

  async updateDisplayName(name) {
    await Promise.resolve();
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    const users = readUsers();
    const index = users.findIndex((user) => user.uid === uid);
    if (index === -1) return;
    users[index] = { ...users[index], displayName: name };
    writeUsers(users);
    notify();
  },
};
