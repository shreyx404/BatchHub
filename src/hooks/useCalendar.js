import { useState, useEffect } from 'react';
import { fetchCalendarDeadlines, peekCalendarDeadlines } from '../lib/api';
import { subscribeCache } from '../lib/cache';

export function useCalendarPosts(year, month, options = {}) {
  const [posts, setPosts] = useState(() => peekCalendarDeadlines(year, month, options) || []);
  const [loading, setLoading] = useState(() => !peekCalendarDeadlines(year, month, options));
  const [error, setError] = useState(null);
  const [fetchIndex, setFetchIndex] = useState(0);

  const optionsKey = JSON.stringify(options);

  useEffect(() => {
    return subscribeCache('posts', () => {
      setFetchIndex((prev) => prev + 1);
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    const cached = peekCalendarDeadlines(year, month, options);
    if (cached) {
      setPosts(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }

    async function load() {
      try {
        setError(null);
        const data = await fetchCalendarDeadlines(year, month, options);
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
  }, [year, month, optionsKey, fetchIndex]);

  return { posts, loading, error };
}
