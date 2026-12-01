import { useState, useEffect } from 'react';
import { fetchPost, peekPost } from '../lib/api';

export function usePost(id) {
  const [post, setPost] = useState(() => peekPost(id));
  const [loading, setLoading] = useState(() => !peekPost(id));
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!id) return;

    let cancelled = false;
    const cached = peekPost(id);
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
        if (!cancelled) setPost(data);
      } catch (err) {
        if (!cancelled && !cached) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => { cancelled = true; };
  }, [id]);

  return { post, loading, error };
}
