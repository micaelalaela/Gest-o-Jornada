/* =========================================================
   Gestão de Jornada — nuvem (Supabase REST + Auth)
   ---------------------------------------------------------
   Fala com o Supabase usando só fetch: sem SDK, sem build.
   O app funciona offline com o localStorage; esta camada só
   espelha o documento no banco e busca de volta ao abrir.
   ========================================================= */

'use strict';

(function () {
  const config = Object.assign(
    {
      supabaseUrl: '',
      supabaseAnonKey: '',
      table: 'jornada_estado',
      photosTable: 'jornada_fotos',
    },
    window.JORNADA_CONFIG || {}
  );

  const baseUrl = String(config.supabaseUrl || '').trim().replace(/\/+$/, '');
  const anonKey = String(config.supabaseAnonKey || '').trim();
  const TABLE = String(config.table || 'jornada_estado');
  const PHOTOS_TABLE = String(config.photosTable || 'jornada_fotos');

  const SESSION_KEY = 'gestao-jornada/cloud-session';
  const META_KEY = 'gestao-jornada/cloud-meta';
  const TIMEOUT_MS = 20000;

  let session = readSession();
  let status = session ? 'signed-in' : 'signed-out';
  let lastError = '';
  const listeners = new Set();

  function isConfigured() {
    return Boolean(baseUrl && anonKey) && /^https?:\/\//.test(baseUrl);
  }

  function readSession() {
    try {
      const raw = window.localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.access_token || !parsed.user) return null;
      return parsed;
    } catch (error) {
      return null;
    }
  }

  function writeSession(next) {
    session = next;
    try {
      if (next) window.localStorage.setItem(SESSION_KEY, JSON.stringify(next));
      else window.localStorage.removeItem(SESSION_KEY);
    } catch (error) {
      /* modo privado: a sessão vale só nesta aba */
    }
  }

  function readMeta() {
    try {
      return JSON.parse(window.localStorage.getItem(META_KEY) || '{}') || {};
    } catch (error) {
      return {};
    }
  }

  function writeMeta(patch) {
    try {
      window.localStorage.setItem(META_KEY, JSON.stringify(Object.assign(readMeta(), patch)));
    } catch (error) {
      /* ignora */
    }
  }

  function getLastSyncAt() {
    return readMeta().lastSyncAt || null;
  }

  function setLastSyncAt(value) {
    writeMeta({ lastSyncAt: value });
  }

  function getError() {
    return lastError;
  }

  function setStatus(next, message = '') {
    status = next;
    lastError = next === 'error' ? message : '';
    listeners.forEach((listener) => {
      try {
        listener({ status, message, lastSyncAt: getLastSyncAt() });
      } catch (error) {
        /* ignora erro de listener */
      }
    });
  }

  function onStatus(listener) {
    if (typeof listener !== 'function') return () => {};
    listeners.add(listener);
    listener({ status, message: lastError, lastSyncAt: getLastSyncAt() });
    return () => listeners.delete(listener);
  }

  function networkError(error) {
    if (error && error.name === 'AbortError') {
      return new Error('O banco demorou para responder. Tente novamente.');
    }
    if (error instanceof TypeError) {
      return new Error('Sem conexão com o banco. Os dados continuam salvos neste aparelho.');
    }
    return error instanceof Error ? error : new Error('Falha de comunicação com o banco.');
  }

  async function apiFetch(path, options = {}) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), TIMEOUT_MS);
    const token = options.token || null;

    const headers = Object.assign(
      {
        apikey: anonKey,
        Authorization: `Bearer ${token || anonKey}`,
        'Content-Type': 'application/json',
      },
      options.headers || {}
    );

    let response;
    try {
      response = await fetch(`${baseUrl}${path}`, {
        method: options.method || 'GET',
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: controller.signal,
      });
    } catch (error) {
      throw networkError(error);
    } finally {
      window.clearTimeout(timer);
    }

    let data = null;
    const text = await response.text();
    if (text) {
      try {
        data = JSON.parse(text);
      } catch (error) {
        data = text;
      }
    }

    if (!response.ok) {
      const message =
        (data && (data.error_description || data.msg || data.message || data.hint)) ||
        `Erro ${response.status} do banco de dados.`;
      const error = new Error(message);
      error.statusCode = response.status;
      throw error;
    }

    return data;
  }

  /* ---------- Sessão ---------- */

  function persistAuth(data) {
    const expiresIn = Number(data.expires_in || 3600);
    writeSession({
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: Date.now() + Math.max(60, expiresIn - 60) * 1000,
      user: {
        id: data.user && data.user.id,
        email: (data.user && data.user.email) || '',
      },
    });
    setStatus('signed-in');
  }

  async function refreshToken() {
    if (!session || !session.refresh_token) {
      writeSession(null);
      setStatus('signed-out');
      return null;
    }

    let data;
    try {
      data = await apiFetch('/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        body: { refresh_token: session.refresh_token },
      });
    } catch (error) {
      const code = error && error.statusCode;
      if (code === 400 || code === 401 || code === 403) {
        writeSession(null);
        setStatus('signed-out');
        return null;
      }
      throw error;
    }

    if (!data || !data.access_token) {
      writeSession(null);
      setStatus('signed-out');
      return null;
    }

    persistAuth(data);
    return session.access_token;
  }

  async function getToken() {
    if (!session) return null;
    if (session.expires_at && session.expires_at > Date.now()) return session.access_token;
    return refreshToken();
  }

  async function signIn(email, password) {
    const data = await apiFetch('/auth/v1/token?grant_type=password', {
      method: 'POST',
      body: { email, password },
    });
    if (!data || !data.access_token) {
      throw new Error('Não foi possível entrar. Confira e-mail e senha.');
    }
    persistAuth(data);
    return session.user;
  }

  async function signUp(email, password, displayName) {
    const data = await apiFetch('/auth/v1/signup', {
      method: 'POST',
      body: {
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}${window.location.pathname}`,
          data: {
            full_name: String(displayName || '').trim().slice(0, 80),
          },
        },
      },
    });

    if (data && data.access_token) {
      persistAuth(data);
      return { needsConfirmation: false, user: session.user };
    }

    if (data && data.user && !data.access_token) {
      return { needsConfirmation: true, user: { id: data.user.id, email }, email };
    }

    throw new Error('Não foi possível criar a conta. Tente outro e-mail.');
  }

  async function signOut() {
    const token = session && session.access_token;
    writeSession(null);
    setStatus('signed-out');
    if (!token) return;
    try {
      await apiFetch('/auth/v1/logout', { method: 'POST', token });
    } catch (error) {
      /* sai só no aparelho, sem esperar o servidor */
    }
  }

  function getUser() {
    return session ? session.user : null;
  }

  function isSignedIn() {
    return Boolean(session && session.user && session.user.id);
  }

  /* ---------- Leitura ---------- */

  async function pullPhotos(token) {
    const userId = session.user.id;
    const rows = await apiFetch(
      `/rest/v1/${PHOTOS_TABLE}?select=id,data,updated_at&user_id=eq.${userId}`,
      { token }
    );
    const photos = {};
    (Array.isArray(rows) ? rows : []).forEach((row) => {
      if (row && row.id && typeof row.data === 'string') {
        photos[row.id] = { data: row.data, updatedAt: row.updated_at || null };
      }
    });
    return photos;
  }

  async function pull() {
    if (!isConfigured()) throw new Error('Banco de dados não configurado.');
    if (!isSignedIn()) throw new Error('Entre na sua conta para buscar os dados.');

    setStatus('syncing', 'Buscando dados do banco...');
    const token = await getToken();
    if (!token) throw new Error('Sessão expirada. Entre novamente.');

    const userId = session.user.id;
    const rows = await apiFetch(
      `/rest/v1/${TABLE}?select=payload,rev,updated_at&user_id=eq.${userId}`,
      { token }
    );

    const row = Array.isArray(rows) ? rows[0] : null;
    if (!row) {
      setStatus('synced');
      return { payload: null, rev: 0, updatedAt: null, photos: {} };
    }

    const photos = await pullPhotos(token);
    setStatus('synced');
    setLastSyncAt(new Date().toISOString());

    return {
      payload: row.payload || null,
      rev: Number(row.rev || 0),
      updatedAt: row.updated_at || null,
      photos,
    };
  }

  /* ---------- Escrita ---------- */

  async function upsertPhotos(token, photos) {
    if (!photos.length) return;
    const userId = session.user.id;
    const chunkSize = 4;

    for (let index = 0; index < photos.length; index += chunkSize) {
      const chunk = photos.slice(index, index + chunkSize).map((item) => ({
        id: item.id,
        user_id: userId,
        data: item.data,
        updated_at: item.updatedAt || new Date().toISOString(),
      }));

      await apiFetch(`/rest/v1/${PHOTOS_TABLE}?on_conflict=id,user_id`, {
        method: 'POST',
        token,
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: chunk,
      });
    }
  }

  async function deletePhotosExcept(token, keepIds) {
    const userId = session.user.id;
    const filter = keepIds.length
      ? `&id=not.in.(${keepIds.map((id) => `"${String(id).replace(/"/g, '')}"`).join(',')})`
      : '';

    await apiFetch(`/rest/v1/${PHOTOS_TABLE}?user_id=eq.${userId}${filter}`, {
      method: 'DELETE',
      token,
      headers: { Prefer: 'return=minimal' },
    });
  }

  async function push(doc, photos, baseRev) {
    if (!isConfigured()) throw new Error('Banco de dados não configurado.');
    if (!isSignedIn()) throw new Error('Entre na sua conta para salvar no banco.');

    setStatus('syncing', 'Salvando no banco...');
    const token = await getToken();
    if (!token) throw new Error('Sessão expirada. Entre novamente.');

    const userId = session.user.id;
    const list = Array.isArray(photos) ? photos : [];

    await upsertPhotos(token, list);
    await deletePhotosExcept(token, list.map((item) => item.id));

    const now = new Date().toISOString();
    let nextRev;

    if (!baseRev) {
      const rows = await apiFetch(`/rest/v1/${TABLE}`, {
        method: 'POST',
        token,
        headers: { Prefer: 'return=representation' },
        body: [{ user_id: userId, payload: doc, rev: 1, updated_at: now }],
      });

      if (!Array.isArray(rows) || !rows.length) {
        throw new Error('O banco recusou o primeiro salvamento.');
      }
      nextRev = 1;
    } else {
      const rows = await apiFetch(
        `/rest/v1/${TABLE}?user_id=eq.${userId}&rev=eq.${baseRev}`,
        {
          method: 'PATCH',
          token,
          headers: { Prefer: 'return=representation' },
          body: { payload: doc, rev: Number(baseRev) + 1, updated_at: now },
        }
      );

      if (!Array.isArray(rows) || !rows.length) {
        const conflict = new Error('Os dados mudaram em outro aparelho.');
        conflict.conflict = true;
        throw conflict;
      }
      nextRev = Number(baseRev) + 1;
    }

    setLastSyncAt(now);
    setStatus('synced');
    return { rev: nextRev, updatedAt: now };
  }

  /* ---------- Perfis e cargos ---------- */

  async function fetchProfile() {
    if (!isConfigured()) return null;
    if (!isSignedIn()) return null;
    const token = await getToken();
    if (!token) return null;
    const rows = await apiFetch(
      `/rest/v1/profiles?select=*&id=eq.${encodeURIComponent(session.user.id)}`,
      { token }
    );
    const row = Array.isArray(rows) ? rows[0] : null;
    return row || null;
  }

  async function ensureProfile() {
    if (!isConfigured()) return null;
    if (!isSignedIn()) return null;
    const token = await getToken();
    if (!token) return null;
    const data = await apiFetch('/rest/v1/rpc/ensure_my_profile', {
      method: 'POST',
      token,
      body: {},
    });
    const row = Array.isArray(data) ? data[0] : data;
    return row || null;
  }

  async function listProfiles() {
    if (!isConfigured() || !isSignedIn()) return [];
    const token = await getToken();
    if (!token) return [];
    const rows = await apiFetch(
      '/rest/v1/profiles?select=id,email,display_name,role,created_at,email_confirmed_at&order=created_at.asc',
      { token }
    );
    return Array.isArray(rows) ? rows : [];
  }

  async function setMemberRole(userId, role) {
    if (!isConfigured() || !isSignedIn()) throw new Error('Entre na conta para alterar cargos.');
    const token = await getToken();
    if (!token) throw new Error('Sessão expirada. Entre novamente.');
    await apiFetch('/rest/v1/rpc/set_member_role', {
      method: 'POST',
      token,
      body: { target: userId, new_role: role },
    });
  }

  async function resendConfirmation(email) {
    if (!isConfigured()) throw new Error('Banco de dados não configurado.');
    const token = await getToken();
    if (!token) throw new Error('Sessão expirada. Entre novamente.');
    await apiFetch('/auth/v1/resend', {
      method: 'POST',
      token,
      body: { type: 'signup', email: String(email || '').trim() },
    });
  }

  /* ---------- Auditoria ---------- */
  // Grava um evento no log append-only. Falhas de log nunca devem bloquear
  // a ação do usuário: o app segue, o evento fica apenas fora do registro.
  async function logEvent(action, details, category = 'app', actor = null) {
    if (!isConfigured()) return null;
    const user = actor || (isSignedIn() ? getUser() : null);
    if (!user || !user.id) return null;
    const token = await getToken();
    if (!token) return null;

    try {
      return await apiFetch('/rest/v1/audit_logs', {
        method: 'POST',
        token,
        headers: { Prefer: 'return=minimal' },
        body: {
          user_id: user.id,
          user_email: user.email || (actor && actor.email) || '',
          action: String(action || 'event').slice(0, 80),
          category: String(category || 'app').slice(0, 40),
          details: details && typeof details === 'object' ? details : {},
          user_agent: (navigator.userAgent || '').slice(0, 400),
        },
      });
    } catch (error) {
      console.warn('Falha ao gravar log:', error.message || error);
      return null;
    }
  }

  async function listLogs(limit = 300) {
    if (!isConfigured() || !isSignedIn()) throw new Error('Entre na conta para ver os logs.');
    const token = await getToken();
    if (!token) throw new Error('Sessão expirada. Entre novamente.');
    const safeLimit = Math.max(1, Math.min(1000, Number(limit) || 300));
    const rows = await apiFetch(
      `/rest/v1/audit_logs?select=id,created_at,user_id,user_email,action,category,details&order=created_at.desc&limit=${safeLimit}`,
      { token }
    );
    return Array.isArray(rows) ? rows : [];
  }

  window.JornadaCloud = {
    isConfigured,
    isSignedIn,
    getUser,
    signIn,
    signUp,
    signOut,
    pull,
    push,
    onStatus,
    getLastSyncAt,
    getStatus: () => status,
    getError,
    setStatus,
    hasPendingSession: () => Boolean(readSession()),
    fetchProfile,
    ensureProfile,
    listProfiles,
    setMemberRole,
    resendConfirmation,
    logEvent,
    listLogs,
  };
})();
