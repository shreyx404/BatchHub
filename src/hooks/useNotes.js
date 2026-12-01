import { useState, useEffect, useCallback, useRef } from 'react';
import { fetchNotes, peekNotes } from '../lib/api';
import { subscribeCache } from '../lib/cache';

export function useNotes({ search, subjectId } = {}) {
  const [notes, setNotes] = useState(() => peekNotes({ search, subjectId }) || []);
  const [loading, setLoading] = useState(() => !peekNotes({ search, subjectId }));
  const [error, setError] = useState(null);

  const forceRefreshRef = useRef(false);
  const [fetchIndex, setFetchIndex] = useState(0);

  const refetch = useCallback(() => {
    forceRefreshRef.current = true;
    setFetchIndex((prev) => prev + 1);
  }, []);

  useEffect(() => {
    return subscribeCache('notes', () => {
      setFetchIndex((prev) => prev + 1);
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    const forceRefresh = forceRefreshRef.current;
    forceRefreshRef.current = false;

    const cached = !forceRefresh ? peekNotes({ search, subjectId }) : null;
    if (cached) {
      setNotes(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }

    async function load() {
      try {
        setError(null);
        const data = await fetchNotes({ search, subjectId, forceRefresh });
        if (!cancelled) {
          setNotes(data || []);
        }
      } catch (err) {
        if (!cancelled && !cached) {
          setError(err.message || 'Failed to load notes');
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
  }, [search, subjectId, fetchIndex]);

  return { notes, loading, error, refetch };
}
