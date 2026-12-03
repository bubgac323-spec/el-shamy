import { backend } from '@/lib/backend';
import { limit, where } from '@/lib/db/types';
import { byNewest, timeOf } from '@/lib/db/clientQuery';
import { deletePaths } from './collections';
import type {
  AppUser,
  AttendanceRecord,
  AttendanceSession,
  Grade,
  Group,
  GroupMember,
} from '@/types/models';

const { db } = backend;

/** الحد الأقصى لقيم استعلام `in` في Firestore */
const IN_CHUNK = 30;

export interface GroupInput {
  name: string;
  grade: Grade;
  schedule: string;
  description: string;
  active: boolean;
}

/** أبجدية كود الحضور: أرقام وحروف إنجليزية بلا الحروف المتشابهة (O/0، I/1، L) لتفادي أخطاء الكتابة */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
/** طول كود الحضور — 6 حروف/أرقام على الأقل (8 مواضع = احتمال تخمين أقل من 1 من 10^11) */
export const ATTENDANCE_CODE_LENGTH = 8;

/**
 * كود عشوائي آمن تشفيرياً بـ crypto.getRandomValues مع رفض القيم الخارجة عن المضاعف
 * (rejection sampling) حتى لا تكون بعض الحروف أكثر احتمالاً من غيرها.
 */
function generateCode(): string {
  const size = CODE_ALPHABET.length;
  const highest = Math.floor(256 / size) * size;
  let code = '';
  while (code.length < ATTENDANCE_CODE_LENGTH) {
    const bytes = new Uint8Array(CODE_ALPHABET.length);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      crypto.getRandomValues(bytes);
    } else {
      // بيئة بلا crypto (نادرة جداً) — نتوقف بخطأ واضح بدل توليد كود ضعيف قابل للتخمين
      throw new Error('تعذّر توليد كود حضور آمن في هذا المتصفح. حدّث المتصفح ثم أعد المحاولة.');
    }
    for (const byte of bytes) {
      if (byte >= highest) continue;
      code += CODE_ALPHABET[byte % size];
      if (code.length === ATTENDANCE_CODE_LENGTH) break;
    }
  }
  return code;
}

async function generateUniqueCode(): Promise<string> {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = generateCode();
    const snap = await db.getDocs(db.query(db.collection('attendanceSecrets'), where('code', '==', code)));
    if (snap.empty) return code;
  }
  return generateCode();
}

/* ───────────────────────────── الطالب ───────────────────────────── */

export async function getMyGroups(uid: string): Promise<Array<{ group: Group; membership: GroupMember }>> {
  const snap = await db.getDocs<GroupMember>(db.query(db.collection('groupMembers'), where('uid', '==', uid)));
  const memberships = snap.docs.map((doc) => doc.data() as GroupMember);
  const groups = await Promise.all(
    memberships.map((membership) => db.getDoc<Group>(db.doc(`groups/${membership.groupId}`))),
  );
  return memberships
    .map((membership, index) => ({ membership, group: groups[index].data() }))
    .filter((entry): entry is { membership: GroupMember; group: Group } => Boolean(entry.group));
}

/**
 * الحصص المفتوحة لمجموعات الطالب.
 * استعلام واحد فقط (groupId in …)؛ حالة الفتح والترتيب في المتصفح.
 */
export async function getOpenSessions(groupIds: string[]): Promise<AttendanceSession[]> {
  const unique = Array.from(new Set(groupIds)).filter(Boolean);
  if (unique.length === 0) return [];
  const chunks: string[][] = [];
  for (let i = 0; i < unique.length; i += IN_CHUNK) chunks.push(unique.slice(i, i + IN_CHUNK));
  const snaps = await Promise.all(
    chunks.map((chunk) =>
      db.getDocs<AttendanceSession>(db.query(db.collection('attendanceSessions'), where('groupId', 'in', chunk))),
    ),
  );
  return snaps
    .flatMap((snap) => snap.docs.map((doc) => doc.data() as AttendanceSession))
    .filter((session) => session.isOpen === true)
    .sort((a, b) => timeOf(b.sessionDate) - timeOf(a.sessionDate));
}

/**
 * تسجيل الحضور بالكود. Security Rules تتحقق من:
 * أن الكود صحيح، وأن الحصة مفتوحة، وأن الطالب عضو في المجموعة، وعدم تكرار التسجيل.
 */
export async function submitAttendanceCode(
  session: AttendanceSession,
  user: Pick<AppUser, 'uid' | 'name'>,
  code: string,
): Promise<void> {
  const id = `${session.id}_${user.uid}`;
  await db.setDoc(db.doc(`attendanceRecords/${id}`), {
    id,
    sessionId: session.id,
    groupId: session.groupId,
    groupName: session.groupName,
    sessionTitle: session.title,
    uid: user.uid,
    userName: user.name,
    // مقارنة القواعد حرفية: نطبّع الكود لحروف كبيرة حتى لا يختلف A7k2 عن A7K2
    code: code.trim().toUpperCase(),
    createdAt: db.serverTimestamp(),
    points: 0,
  });
}

export async function getMyAttendance(uid: string): Promise<AttendanceRecord[]> {
  const snap = await db.getDocs<AttendanceRecord>(db.query(db.collection('attendanceRecords'), where('uid', '==', uid)));
  return snap.docs.map((doc) => doc.data() as AttendanceRecord).sort(byNewest('createdAt')).slice(0, 100);
}

/* ───────────────────────────── الأدمن ───────────────────────────── */

export async function getGroups(): Promise<Group[]> {
  const snap = await db.getDocs<Group>(db.query(db.collection('groups')));
  return snap.docs.map((doc) => doc.data() as Group).sort(byNewest('createdAt'));
}

export async function createGroup(input: GroupInput): Promise<string> {
  const id = `grp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const now = db.serverTimestamp();
  await db.setDoc(db.doc(`groups/${id}`), {
    id,
    name: input.name.trim(),
    grade: input.grade,
    schedule: input.schedule.trim(),
    description: input.description.trim(),
    active: input.active,
    createdAt: now,
    updatedAt: now,
  });
  return id;
}

export async function updateGroup(groupId: string, patch: Partial<GroupInput>): Promise<void> {
  await db.updateDoc(db.doc(`groups/${groupId}`), { ...patch, updatedAt: db.serverTimestamp() });
}

export async function deleteGroup(groupId: string): Promise<void> {
  const [membersSnap, sessionsSnap] = await Promise.all([
    db.getDocs(db.query(db.collection('groupMembers'), where('groupId', '==', groupId))),
    db.getDocs(db.query(db.collection('attendanceSessions'), where('groupId', '==', groupId))),
  ]);
  const records = await Promise.all(
    sessionsSnap.docs.map(async (session) => {
      const snap = await db.getDocs(db.query(db.collection('attendanceRecords'), where('sessionId', '==', session.id)));
      return snap.docs.map((doc) => doc.path);
    }),
  );
  await deletePaths([
    ...membersSnap.docs.map((doc) => doc.path),
    ...sessionsSnap.docs.map((doc) => doc.path),
    ...sessionsSnap.docs.map((doc) => `attendanceSecrets/${doc.id}`),
    ...records.flat(),
    `groups/${groupId}`,
  ]);
}

export async function getGroupMembers(groupId: string): Promise<GroupMember[]> {
  const snap = await db.getDocs<GroupMember>(db.query(db.collection('groupMembers'), where('groupId', '==', groupId)));
  return snap.docs.map((doc) => doc.data() as GroupMember).sort((a, b) => a.userName.localeCompare(b.userName, 'ar'));
}

export async function addGroupMember(group: Group, user: AppUser): Promise<void> {
  const id = `${group.id}_${user.uid}`;
  await db.setDoc(db.doc(`groupMembers/${id}`), {
    id,
    groupId: group.id,
    uid: user.uid,
    userName: user.name,
    userPhone: user.phone,
    joinedAt: db.serverTimestamp(),
  });
}

export async function removeGroupMember(groupId: string, uid: string): Promise<void> {
  await db.deleteDoc(db.doc(`groupMembers/${groupId}_${uid}`));
}

export async function getSessions(groupId: string): Promise<AttendanceSession[]> {
  const snap = await db.getDocs<AttendanceSession>(
    db.query(db.collection('attendanceSessions'), where('groupId', '==', groupId)),
  );
  return snap.docs.map((doc) => doc.data() as AttendanceSession).sort(byNewest('sessionDate'));
}

export async function getSessionCode(sessionId: string): Promise<string | null> {
  const snap = await db.getDoc<{ code: string }>(db.doc(`attendanceSecrets/${sessionId}`));
  return snap.data()?.code ?? null;
}

/** ينشئ حصة سنتر جديدة ويولّد لها كود حضور فريد */
export async function createSession(group: Group, title: string, date: Date): Promise<{ sessionId: string; code: string }> {
  const sessionId = `ses-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const code = await generateUniqueCode();
  const batch = db.batch();
  batch.set(db.doc(`attendanceSessions/${sessionId}`), {
    id: sessionId,
    groupId: group.id,
    groupName: group.name,
    title: title.trim(),
    sessionDate: db.Timestamp.fromDate(date),
    isOpen: true,
    createdAt: db.serverTimestamp(),
    closedAt: null,
  });
  batch.set(db.doc(`attendanceSecrets/${sessionId}`), { id: sessionId, code });
  await batch.commit();
  return { sessionId, code };
}

export async function regenerateSessionCode(sessionId: string): Promise<string> {
  const code = await generateUniqueCode();
  await db.setDoc(db.doc(`attendanceSecrets/${sessionId}`), { id: sessionId, code });
  return code;
}

export async function setSessionOpen(sessionId: string, open: boolean): Promise<void> {
  await db.updateDoc(db.doc(`attendanceSessions/${sessionId}`), {
    isOpen: open,
    closedAt: open ? null : db.serverTimestamp(),
  });
}

export async function getSessionRecords(sessionId: string): Promise<AttendanceRecord[]> {
  const snap = await db.getDocs<AttendanceRecord>(
    db.query(db.collection('attendanceRecords'), where('sessionId', '==', sessionId)),
  );
  return snap.docs.map((doc) => doc.data() as AttendanceRecord);
}

/** كل سجلات حضور المجموعة — تُستخدم في تقرير الحضور (للأدمن) */
export async function getGroupRecords(groupId: string): Promise<AttendanceRecord[]> {
  const snap = await db.getDocs<AttendanceRecord>(
    db.query(db.collection('attendanceRecords'), where('groupId', '==', groupId), limit(3000)),
  );
  return snap.docs.map((doc) => doc.data() as AttendanceRecord);
}

export async function getStudentAttendance(uid: string): Promise<AttendanceRecord[]> {
  const snap = await db.getDocs<AttendanceRecord>(db.query(db.collection('attendanceRecords'), where('uid', '==', uid)));
  return snap.docs.map((doc) => doc.data() as AttendanceRecord).sort(byNewest('createdAt')).slice(0, 200);
}
