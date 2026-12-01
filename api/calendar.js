import { createClient } from '@supabase/supabase-js';

function setCorsHeaders(req, res) {
  const allowedOrigin = process.env.ALLOWED_ORIGIN;
  const origin = allowedOrigin || req.headers.origin || '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Max-Age', '86400');
}

let cachedSupabase = { url: null, key: null, client: null };

function getSupabaseClient() {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  if (cachedSupabase.client && cachedSupabase.url === url && cachedSupabase.key === key) {
    return cachedSupabase.client;
  }
  cachedSupabase = { url, key, client: createClient(url, key) };
  return cachedSupabase.client;
}

export default async function handler(req, res) {
  setCorsHeaders(req, res);

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  const supabase = getSupabaseClient();
  if (!supabase) {
    return res.status(500).json({ error: 'Supabase credentials not configured on server.' });
  }

  const { start, end, status, autoArchive } = req.query || req.body || {};

  try {
    const cutoffMs = Date.now() - 24 * 60 * 60 * 1000;
    const cutoff = new Date(cutoffMs).toISOString();

    if (autoArchive) {
      let archivedPosts = [];
      if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
        try {
          const { data: archivedData } = await supabase
            .from('posts')
            .update({ status: 'archived' })
            .eq('status', 'published')
            .not('due_date', 'is', null)
            .lt('due_date', cutoff)
            .select('id, title');
          archivedPosts = archivedData || [];
        } catch (err) {
          console.error('[calendar API] Opportunistic auto-archive error:', err);
        }
      }
      return res.status(200).json({
        success: true,
        archived: archivedPosts.length,
        posts: archivedPosts,
      });
    }

    let query = supabase
      .from('posts')
      .select('*, subjects(*)')
      .not('due_date', 'is', null);

    // Include published when status === 'archived' so recently expired posts (>24h past due)
    // are caught and mapped without needing an eager UPDATE round trip before SELECT.
    if (status === 'published') {
      query = query.eq('status', 'published');
    } else {
      query = query.in('status', ['published', 'archived']);
    }

    if (start) {
      query = query.gte('due_date', start);
    }
    if (end) {
      query = query.lte('due_date', end);
    }

    const { data, error } = await query.order('due_date', { ascending: true });
    if (error) throw error;

    const expiredIds = [];
    const processed = [];

    for (const post of data || []) {
      const isExpiredPublished =
        post.status === 'published' &&
        post.due_date &&
        new Date(post.due_date).getTime() < cutoffMs;

      if (isExpiredPublished) {
        expiredIds.push(post.id);
        if (status === 'published') {
          continue;
        }
        processed.push({ ...post, status: 'archived' });
      } else if (status === 'archived') {
        if (post.status === 'archived') {
          processed.push(post);
        }
      } else {
        processed.push(post);
      }
    }

    // Only write to DB when expired published posts are actually found
    if (expiredIds.length > 0 && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      try {
        await supabase
          .from('posts')
          .update({ status: 'archived' })
          .in('id', expiredIds);
      } catch (err) {
        console.error('[calendar API] Opportunistic auto-archive error:', err);
      }
    }

    return res.status(200).json({ data: processed });
  } catch (error) {
    console.error('Calendar API Error:', error);
    return res.status(500).json({ error: error.message || 'Failed to fetch calendar deadlines.' });
  }
}
