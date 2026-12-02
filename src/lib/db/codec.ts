import type { Timestamp } from './types';

/**
 * طابع زمني متوافق بنيوياً مع Timestamp الخاصة بـ Firestore.
 * يُستخدم في وضع المعاينة وعند فكّ البيانات المخزّنة في الكاش.
 */
export class PlainTimestamp implements Timestamp {
  readonly seconds: number;
  readonly nanoseconds: number;

  constructor(seconds: number, nanoseconds: number) {
    this.seconds = seconds;
    this.nanoseconds = nanoseconds;
  }

  static now(): PlainTimestamp {
    return PlainTimestamp.fromMillis(Date.now());
  }

  static fromMillis(ms: number): PlainTimestamp {
    const seconds = Math.floor(ms / 1000);
    const nanoseconds = Math.round((ms - seconds * 1000) * 1_000_000);
    return new PlainTimestamp(seconds, nanoseconds);
  }

  static fromDate(date: Date): PlainTimestamp {
    return PlainTimestamp.fromMillis(date.getTime());
  }

  toDate(): Date {
    return new Date(this.toMillis());
  }

  toMillis(): number {
    return this.seconds * 1000 + Math.floor(this.nanoseconds / 1_000_000);
  }

  isEqual(other: Timestamp): boolean {
    return this.seconds === other.seconds && this.nanoseconds === other.nanoseconds;
  }

  toJSON(): { __ts: [number, number] } {
    return { __ts: [this.seconds, this.nanoseconds] };
  }
}

export function isTimestampLike(value: unknown): value is Timestamp {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as Timestamp).toMillis === 'function' &&
    typeof (value as Timestamp).seconds === 'number' &&
    typeof (value as Timestamp).nanoseconds === 'number'
  );
}

/** يحوّل الطوابع الزمنية إلى صيغة قابلة للحفظ في localStorage / JSON */
export function serializeValue(value: unknown): unknown {
  if (isTimestampLike(value)) return { __ts: [value.seconds, value.nanoseconds] };
  if (Array.isArray(value)) return value.map(serializeValue);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      if (item === undefined) continue;
      out[key] = serializeValue(item);
    }
    return out;
  }
  return value;
}

export function deserializeValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(deserializeValue);
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if (Array.isArray(record.__ts) && record.__ts.length === 2) {
      return new PlainTimestamp(Number(record.__ts[0]), Number(record.__ts[1]));
    }
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(record)) {
      out[key] = deserializeValue(item);
    }
    return out;
  }
  return value;
}
