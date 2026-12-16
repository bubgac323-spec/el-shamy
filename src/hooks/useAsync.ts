import { useCallback, useEffect, useRef, useState, type DependencyList, type Dispatch, type SetStateAction } from 'react';
import { getErrorMessage } from '@/lib/errors';
import type { Page } from '@/types/models';

export interface AsyncState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
  setData: Dispatch<SetStateAction<T | null>>;
}

/** جلب بيانات غير لحظي مع حالات التحميل والخطأ وإعادة المحاولة */
/**
 * enabled=false بيأجّل أول جلب لحد ما نبقى عارفين مين المستخدم — بيوفّر قراءات على الفاضي.
 * الافتراضي true، فكل الاستخدامات القديمة بتشتغل زي ما هي بالظبط.
 */
export function useAsync<T>(factory: () => Promise<T>, deps: DependencyList, enabled = true): AsyncState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const factoryRef = useRef(factory);
  factoryRef.current = factory;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    if (!enabled) {
      return () => {
        active = false;
      };
    }
    factoryRef
      .current()
      .then((result) => {
        if (!active) return;
        setData(result);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setData(null);
        setError(getErrorMessage(err));
        setLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick, enabled]);

  const reload = useCallback(() => setTick((value) => value + 1), []);
  return { data, loading, error, reload, setData };
}

export function useDebouncedValue<T>(value: T, delayMs = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

export interface CursorPagination<T> {
  items: T[];
  loading: boolean;
  error: string | null;
  hasNext: boolean;
  hasPrev: boolean;
  pageNumber: number;
  next: () => void;
  prev: () => void;
  reload: () => void;
}

/** ترقيم صفحات بمؤشر عام — يقرأ صفحة واحدة في كل مرة (الترقيم نفسه يتم في طبقة البيانات) */
export function useCursorPagination<T>(
  fetcher: (cursor: unknown[] | null) => Promise<Page<T>>,
  deps: DependencyList,
): CursorPagination<T> {
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cursor, setCursor] = useState<unknown[] | null>(null);
  const [history, setHistory] = useState<Array<unknown[] | null>>([]);
  const [nextCursor, setNextCursor] = useState<unknown[] | null>(null);
  const [tick, setTick] = useState(0);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetcherRef
      .current(cursor)
      .then((page) => {
        if (!active) return;
        setItems(page.items);
        setNextCursor(page.hasMore ? page.cursor : null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setItems([]);
        setNextCursor(null);
        setError(getErrorMessage(err));
        setLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, cursor, tick]);

  const next = useCallback(() => {
    if (!nextCursor) return;
    setHistory((current) => [...current, cursor]);
    setCursor(nextCursor);
  }, [cursor, nextCursor]);

  const prev = useCallback(() => {
    setHistory((current) => {
      if (current.length === 0) return current;
      const previous = current[current.length - 1];
      setCursor(previous ?? null);
      return current.slice(0, -1);
    });
  }, []);

  const reload = useCallback(() => {
    setHistory([]);
    setCursor(null);
    setTick((value) => value + 1);
  }, []);

  return {
    items,
    loading,
    error,
    hasNext: nextCursor !== null,
    hasPrev: history.length > 0,
    pageNumber: history.length + 1,
    next,
    prev,
    reload,
  };
}
