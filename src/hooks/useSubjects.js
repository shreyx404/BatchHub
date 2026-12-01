import { useState, useEffect, useCallback, useRef } from 'react';
import { fetchSubjects, peekSubjects } from '../lib/api';
import { subscribeCache } from '../lib/cache';

export function useSubjects() {
  const [subjects, setSubjects] = useState(() => peekSubjects() || []);
  const [loading, setLoading] = useState(() => !peekSubjects());
  const [error, setError] = useState(null);

  const forceRefreshRef = useRef(false);
  const [fetchIndex, setFetchIndex] = useState(0);

  const refetch = useCallback(() => {
    forceRefreshRef.current = true;
    setFetchIndex((prev) => prev + 1);
  }, []);

  useEffect(() => {
    return subscribeCache('subjects', () => {
      setFetchIndex((prev) => prev + 1);
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    const forceRefresh = forceRefreshRef.current;
    forceRefreshRef.current = false;

    const cached = !forceRefresh ? peekSubjects() : null;
    if (cached) {
      setSubjects(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }

    async function load() {
      try {
        setError(null);
        const data = await fetchSubjects({ forceRefresh });
        if (!cancelled) {
          setSubjects(data || []);
        }
      } catch (err) {
        if (!cancelled && !cached) {
          setError(err.message);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [fetchIndex]);

  return { subjects, loading, error, refetch, setSubjects };
}
