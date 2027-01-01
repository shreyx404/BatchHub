import { useState, useEffect, useCallback } from 'react';
import { fetchActiveSemester, updateActiveSemester } from '../lib/api';

let cachedActiveSemester = undefined; // undefined = not loaded yet, null = unset/all
const SYNC_EVENT = 'batchhub_active_semester_changed';

function parseSemester(val) {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  return Number.isInteger(num) && num >= 1 && num <= 12 ? num : null;
}

export function useActiveSemester() {
  const [activeSemester, setActiveSemester] = useState(
    cachedActiveSemester === undefined ? null : cachedActiveSemester
  );
  const [loading, setLoading] = useState(cachedActiveSemester === undefined);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const sem = await fetchActiveSemester();
      cachedActiveSemester = sem;
      setActiveSemester(sem);
    } catch (err) {
      setError(err.message || 'Failed to fetch active semester');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (cachedActiveSemester === undefined) {
      load();
    }

    const handleSync = (e) => {
      const next = parseSemester(e.detail?.semester);
      cachedActiveSemester = next;
      setActiveSemester(next);
    };

    window.addEventListener(SYNC_EVENT, handleSync);
    return () => window.removeEventListener(SYNC_EVENT, handleSync);
  }, [load]);

  const updateSemester = useCallback(async (newSemester) => {
    const parsed = parseSemester(newSemester);
    const result = await updateActiveSemester(parsed);
    cachedActiveSemester = parsed;
    setActiveSemester(parsed);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: { semester: parsed } }));
    }
    return result;
  }, []);

  return {
    activeSemester,
    loading,
    error,
    updateSemester,
    refetch: load,
  };
}
