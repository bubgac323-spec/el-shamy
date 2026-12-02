import { backend } from '@/lib/backend';
import { createUserProfile, type ProfileInput } from './users';
import type { AuthUser } from '@/lib/auth/types';

/**
 * طبقة المصادقة: تجمع بين Firebase Auth وملف المستخدم في Firestore.
 * تدير أيضاً "المطالبة بالجهاز" عند كل تسجيل دخول جديد.
 */

let pendingClaim = false;

function markPendingClaim(): void {
  pendingClaim = true;
}

export function isClaimPending(): boolean {
  return pendingClaim;
}

export function consumePendingClaim(): boolean {
  const value = pendingClaim;
  pendingClaim = false;
  return value;
}

export interface RegisterInput extends ProfileInput {
  email: string;
  password: string;
}

export async function login(email: string, password: string): Promise<AuthUser> {
  markPendingClaim();
  try {
    return await backend.auth.signIn(email, password);
  } catch (error) {
    pendingClaim = false;
    throw error;
  }
}

export async function register(input: RegisterInput): Promise<AuthUser> {
  markPendingClaim();
  try {
    const user = await backend.auth.register(input.email, input.password, input.name.trim());
    await createUserProfile(user.uid, user.email ?? input.email, input);
    return user;
  } catch (error) {
    pendingClaim = false;
    throw error;
  }
}

export async function logout(): Promise<void> {
  pendingClaim = false;
  await backend.auth.signOut();
}

export async function sendPasswordReset(email: string): Promise<void> {
  await backend.auth.sendPasswordReset(email);
}
