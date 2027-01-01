import { useState, useEffect } from 'react';
import { fetchPost, peekPost } from '../lib/api';
import { isSupabaseConfigured } from '../lib/supabase';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function usePost(id) {
  const isInvalidUuid = Boolean(id && isSupabaseConfigured() && !UUID_REGEX.test(id));
  const [post, setPost] = useState(() => (isInvalidUuid ? null : peekPost(id)));
  const [loading, setLoading] = useState(() => (isInvalidUuid ? false : !peekPost(id)));
  const [error, setError] = useState(null);
  const [notFound, setNotFound] = useState(isInvalidUuid);

  useEffect(() => {
    if (!id) {
      setPost(null);
      setLoading(false);
      setNotFound(true);
      setError(null);
      return;
    }

    if (isSupabaseConfigured() && !UUID_REGEX.test(id)) {
      setPost(null);
      setLoading(false);
      setNotFound(true);
      setError(null);
      return;
    }

    let cancelled = false;
    const cached = peekPost(id);
    setNotFound(false);
    if (cached) {
      setPost(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }

    async function load() {
      try {
        setError(null);
        const data = await fetchPost(id);
        if (!cancelled) {
          setPost(data);
          setNotFound(!data);
        }
      } catch (err) {
        if (!cancelled && !cached) {
          const msg = err?.message || '';
          if (/invalid input syntax for type uuid|not found|0 rows|PGRST116/i.test(msg)) {
            setNotFound(true);
            setError(null);
          } else {
            setError('Unable to load this post right now. Please try again.');
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => { cancelled = true; };
  }, [id]);

  return { post, loading, error, notFound };
}
