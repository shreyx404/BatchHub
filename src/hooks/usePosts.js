import { useState, useEffect, useCallback, useRef } from 'react';
import {
  fetchPosts,
  fetchUpcomingDeadlines,
  peekPosts,
  peekUpcomingDeadlines,
} from '../lib/api';
import { subscribeCache } from '../lib/cache';

export function usePosts(filters = {}, { enabled = true } = {}) {
  const [posts, setPosts] = useState(() => (enabled ? peekPosts(filters) || [] : []));
  const [loading, setLoading] = useState(() => (enabled ? !peekPosts(filters) : false));
  const [error, setError] = useState(null);

  const forceRefreshRef = useRef(false);
  const [fetchIndex, setFetchIndex] = useState(0);

  const refetch = useCallback(() => {
    forceRefreshRef.current = true;
    setFetchIndex((prev) => prev + 1);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    return subscribeCache('posts', () => {
      setFetchIndex((prev) => prev + 1);
    });
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    const forceRefresh = forceRefreshRef.current;
    forceRefreshRef.current = false;

    const cached = !forceRefresh ? peekPosts(filters) : null;
    if (cached) {
      setPosts(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }

    async function load() {
      try {
        setError(null);
        const data = await fetchPosts({ ...filters, forceRefresh });
        if (!cancelled) {
          setPosts(data || []);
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
  }, [enabled, filters.type, filters.subjectId, filters.search, filters.status, fetchIndex]);

  return { posts, loading, error, refetch };
}

export function useUpcomingDeadlines({ enabled = true } = {}) {
  const [deadlines, setDeadlines] = useState(() => (enabled ? peekUpcomingDeadlines() || [] : []));
  const [loading, setLoading] = useState(() => (enabled ? !peekUpcomingDeadlines() : false));
  const [fetchIndex, setFetchIndex] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    return subscribeCache('posts', () => {
      setFetchIndex((prev) => prev + 1);
    });
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    const cached = peekUpcomingDeadlines();
    if (cached) {
      setDeadlines(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }

    fetchUpcomingDeadlines()
      .then((data) => {
        if (!cancelled) setDeadlines(data || []);
      })
      .catch(() => {
        if (!cancelled && !cached) setDeadlines([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, fetchIndex]);

  return { deadlines, loading };
}
