import { useEffect } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  invalidateCachePrefix,
  deleteCacheKey,
  notifyCache,
} from '../lib/cache';

const DEBOUNCE_MS = 350;

/**
 * Subscribes to Supabase Realtime postgres_changes across core BatchHub tables.
 * Invalidates the local SWR cache and notifies subscribed hooks on remote mutations.
 * No-ops gracefully in demo mode or if Realtime is unavailable.
 */
export function useRealtimeSync() {
  useEffect(() => {
    if (!isSupabaseConfigured() || !supabase || typeof supabase.channel !== 'function') {
      return undefined;
    }

    const timers = new Map();

    const scheduleNotify = (domain, invalidator) => {
      const existing = timers.get(domain);
      if (existing) clearTimeout(existing);
      const timer = setTimeout(() => {
        timers.delete(domain);
        invalidator();
        notifyCache(domain);
      }, DEBOUNCE_MS);
      timers.set(domain, timer);
    };

    const channel = supabase
      .channel('batchhub-live-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'posts' },
        () => {
          scheduleNotify('posts', () => {
            invalidateCachePrefix('posts:');
            invalidateCachePrefix('calendar:');
            deleteCacheKey('deadlines:upcoming');
          });
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'subjects' },
        () => {
          scheduleNotify('subjects', () => {
            invalidateCachePrefix('subjects:');
            invalidateCachePrefix('posts:');
            invalidateCachePrefix('calendar:');
            invalidateCachePrefix('notes:');
            deleteCacheKey('deadlines:upcoming');
          });
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notes' },
        () => {
          scheduleNotify('notes', () => {
            invalidateCachePrefix('notes:');
          });
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'app_settings' },
        () => {
          scheduleNotify('settings', () => {
            invalidateCachePrefix('settings:');
          });
        }
      )
      .subscribe();

    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
      if (typeof supabase.removeChannel === 'function') {
        supabase.removeChannel(channel);
      }
    };
  }, []);
}
