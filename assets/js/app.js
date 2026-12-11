'use strict';

/* =========================================================
   Gestão de Jornada — lógica do painel
   ========================================================= */

const STORE_KEY = 'gestao-jornada/v2';
const LEGACY_STORE_KEYS = ['gestao-jornada/v1', 'gestao-trabalho/v1'];
const PENDING_KEY = 'gestao-jornada/pending';
const STATE_VERSION = 3;
const REFERENCE_MINUTES = 8 * 60; // jornada base para o saldo diário
const MAX_BATIDAS = 8; // até 4 turnos por dia

const MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

const MONTHS_SHORT = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
];

const WEEKDAYS = [
  'domingo',
  'segunda-feira',
  'terça-feira',
  'quarta-feira',
  'quinta-feira',
  'sexta-feira',
  'sábado',
];

const WEEKDAYS_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const WEEKDAYS_CALENDAR = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const AVATAR_TONES = [
  ['#49c69a', '#0d4234'],
  ['#37a983', '#092f25'],
  ['#5dd3a9', '#14583f'],
  ['#2e9070', '#082a21'],
  ['#6cdbb4', '#1a5b47'],
  ['#3fb28c', '#0b382b'],
];

const els = {
  meCard: document.getElementById('meCard'),
  teamGrid: document.getElementById('teamGrid'),
  teamCount: document.getElementById('teamCount'),
  todayShort: document.getElementById('todayShort'),
  liveClock: document.getElementById('liveClock'),
  footYear: document.getElementById('footYear'),

  reportOverlay: document.getElementById('reportOverlay'),
  reportContent: document.getElementById('reportContent'),

  personOverlay: document.getElementById('personOverlay'),
  personForm: document.getElementById('personForm'),
  personId: document.getElementById('personId'),
  personName: document.getElementById('personName'),
  personCargo: document.getElementById('personCargo'),
  personTurno: document.getElementById('personTurno'),
  personError: document.getElementById('personError'),
  personDanger: document.getElementById('personDanger'),
  personModalTitle: document.getElementById('personModalTitle'),
  personModalEyebrow: document.getElementById('personModalEyebrow'),
  personSubmit: document.getElementById('personSubmit'),
  formAvatar: document.getElementById('formAvatar'),
  deletePerson: document.getElementById('deletePerson'),

  photoOverlay: document.getElementById('photoOverlay'),
  photoImg: document.getElementById('photoImg'),
  photoTitle: document.getElementById('photoTitle'),
  photoMeta: document.getElementById('photoMeta'),
  photoDesc: document.getElementById('photoDesc'),
  photoDownload: document.getElementById('photoDownload'),

  confirmOverlay: document.getElementById('confirmOverlay'),
  confirmTitle: document.getElementById('confirmTitle'),
  confirmMessage: document.getElementById('confirmMessage'),
  confirmOk: document.getElementById('confirmOk'),
  confirmCancel: document.getElementById('confirmCancel'),

  toasts: document.getElementById('toasts'),

  dashboardBody: document.getElementById('dashboardBody'),
  dashMonth: document.getElementById('dashMonth'),
  cloudChip: document.getElementById('cloudChip'),
  cloudChipText: document.getElementById('cloudChipText'),

  cloudOverlay: document.getElementById('cloudOverlay'),
  logsButton: document.getElementById('logsButton'),
  logsOverlay: document.getElementById('logsOverlay'),
  logsList: document.getElementById('logsList'),
  logsStatus: document.getElementById('logsStatus'),
  logsFoot: document.getElementById('logsFoot'),
  logsFilter: document.getElementById('logsFilter'),
  logsRefresh: document.getElementById('logsRefresh'),
  logsExport: document.getElementById('logsExport'),
  cloudState: document.getElementById('cloudState'),
  cloudAuthBox: document.getElementById('cloudAuthBox'),
  cloudSessionBox: document.getElementById('cloudSessionBox'),
  cloudForm: document.getElementById('cloudForm'),
  cloudEmail: document.getElementById('cloudEmail'),
  cloudName: document.getElementById('cloudName'),
  cloudPassword: document.getElementById('cloudPassword'),
  cloudError: document.getElementById('cloudError'),
  cloudSignIn: document.getElementById('cloudSignIn'),
  cloudSignUp: document.getElementById('cloudSignUp'),
  cloudResend: document.getElementById('cloudResend'),
  cloudUser: document.getElementById('cloudUser'),
  cloudLastSync: document.getElementById('cloudLastSync'),
  cloudSyncNow: document.getElementById('cloudSyncNow'),
  cloudSignOut: document.getElementById('cloudSignOut'),
  membersBox: document.getElementById('membersBox'),
  membersList: document.getElementById('membersList'),
  membersHint: document.getElementById('membersHint'),
  membersRefresh: document.getElementById('membersRefresh'),
  cloudNotice: document.getElementById('cloudNotice'),
  pendingNotice: document.getElementById('pendingNotice'),
  exportData: document.getElementById('exportData'),
  importData: document.getElementById('importData'),
  importInput: document.getElementById('importInput'),

  appShell: document.getElementById('appShell'),
  authGate: document.getElementById('authGate'),
  authForm: document.getElementById('authForm'),
  authName: document.getElementById('authName'),
  authEmail: document.getElementById('authEmail'),
  authPassword: document.getElementById('authPassword'),
  authNameField: document.getElementById('authNameField'),
  authSubmit: document.getElementById('authSubmit'),
  authToggle: document.getElementById('authToggle'),
  authResend: document.getElementById('authResend'),
  authError: document.getElementById('authError'),
  authNotice: document.getElementById('authNotice'),
  authRefresh: document.getElementById('authRefresh'),
  authSignOutGate: document.getElementById('authSignOutGate'),
  authRetry: document.getElementById('authRetry'),
  authSignOutError: document.getElementById('authSignOutError'),
  authContinue: document.getElementById('authContinue'),
  authAccountEmail: document.getElementById('authAccountEmail'),
  authViewLogin: document.querySelector('[data-auth-view="login"]'),
  authViewPending: document.querySelector('[data-auth-view="pending"]'),
  authViewError: document.querySelector('[data-auth-view="error"]'),
  authViewConfig: document.querySelector('[data-auth-view="config"]'),
  authViewLoading: document.querySelector('[data-auth-view="loading"]'),
};

const state = loadState();

const cloud = window.JornadaCloud || null;

let logsRows = [];

/* ---------- Fotos: IndexedDB com fallback em localStorage ----------
   O comprovante não vai dentro do estado JSON: isso evita estourar o
   localStorage e mantém o documento sincronizado pequeno. A foto continua
   ligada ao id do ponto e é enviada para a tabela jornada_fotos. */
const PHOTOS_DB = 'gestao-jornada';
const PHOTOS_STORE = 'photos';
const PHOTOS_FALLBACK_KEY = 'gestao-jornada/photos/v1';
const photoEntries = new Map();
let photosReady = false;

const photoStore = (() => {
  let dbPromise = null;
  let useFallback = false;

  function readFallback() {
    try {
      const raw = window.localStorage.getItem(PHOTOS_FALLBACK_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (error) {
      return {};
    }
  }

  function writeFallback(value) {
    try {
      window.localStorage.setItem(PHOTOS_FALLBACK_KEY, JSON.stringify(value));
      return true;
    } catch (error) {
      toast(
        'Não foi possível salvar a foto neste aparelho: armazenamento cheio. Tente uma foto menor.',
        'error',
        4200
      );
      return false;
    }
  }

  function openDB() {
    if (useFallback) return Promise.resolve(null);
    if (dbPromise) return dbPromise;

    dbPromise = new Promise((resolve) => {
      if (!window.indexedDB) {
        useFallback = true;
        resolve(null);
        return;
      }
      const request = window.indexedDB.open(PHOTOS_DB, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(PHOTOS_STORE)) {
          db.createObjectStore(PHOTOS_STORE);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        useFallback = true;
        resolve(null);
      };
      request.onblocked = () => {};
    });

    return dbPromise;
  }

  return {
    async getAll() {
      const db = await openDB();
      if (!db) return readFallback();
      try {
        return await new Promise((resolve, reject) => {
          const transaction = db.transaction(PHOTOS_STORE, 'readonly');
          const request = transaction.objectStore(PHOTOS_STORE).getAll();
          request.onsuccess = () => {
            const entries = request.result || [];
            const map = {};
            entries.forEach((entry) => {
              if (entry && entry.id) map[entry.id] = entry;
            });
            resolve(map);
          };
          request.onerror = () => reject(request.error);
        });
      } catch (error) {
        useFallback = true;
        return readFallback();
      }
    },
    async put(id, entry) {
      const db = await openDB();
      if (!db) return writeFallback(Object.assign(readFallback(), { [id]: entry }));
      try {
        await new Promise((resolve, reject) => {
          const transaction = db.transaction(PHOTOS_STORE, 'readwrite');
          transaction.objectStore(PHOTOS_STORE).put(Object.assign({ id }, entry));
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
        });
      } catch (error) {
        useFallback = true;
        writeFallback(Object.assign(readFallback(), { [id]: entry }));
      }
    },
    async remove(id) {
      const db = await openDB();
      if (!db) {
        const fallback = readFallback();
        delete fallback[id];
        writeFallback(fallback);
        return;
      }
      try {
        await new Promise((resolve, reject) => {
          const transaction = db.transaction(PHOTOS_STORE, 'readwrite');
          transaction.objectStore(PHOTOS_STORE).delete(id);
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
        });
      } catch (error) {
        const fallback = readFallback();
        delete fallback[id];
        writeFallback(fallback);
      }
    },
  };
})();

const sync = {
  ready: false,
  busy: false,
  baseRev: 0,
  timer: null,
  again: false,
  retried: false,
};

let reportView = {
  id: null,
  year: new Date().getFullYear(),
  month: new Date().getMonth(),
};

let calendarMode = 'work';

const CALENDAR_MODES = [
  { id: 'work', label: 'Trabalhado' },
  { id: 'off', label: 'Folga' },
  { id: 'abono', label: 'Folga abono' },
  { id: 'vacation', label: 'Férias' },
  { id: 'substitution', label: 'Substituição' },
  { id: 'holiday', label: 'Feriado/DSR' },
  { id: 'clear', label: 'Limpar' },
];

const CALENDAR_MODE_LABELS = {
  work: 'dia trabalhado',
  off: 'folga normal (debita)',
  abono: 'folga abono (não debita)',
  vacation: 'férias (não debita)',
  substitution: 'substituição (não debita)',
  holiday: 'feriado/DSR',
  clear: 'dia sem marcação',
};

let editingPointId = null;
let pointDraft = { photo: null, photoName: null, batidas: null, pausas: null };
let editingPersonId = null;
let confirmCallback = null;
let currentProfile = null;
let membersLoaded = false;
let pendingConfirmationEmail = '';

/* ---------- Utilidades gerais ---------- */

const ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ESCAPE_MAP[char]);
}

function cap(value) {
  const string = String(value ?? '');
  return string.charAt(0).toUpperCase() + string.slice(1);
}

function pad(value) {
  return String(value).padStart(2, '0');
}

function nowIso() {
  return new Date().toISOString();
}

function minutesToTime(total) {
  const value = ((Math.round(Number(total) || 0) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(value / 60))}:${pad(value % 60)}`;
}

function currentTime() {
  const now = new Date();
  return `${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

function normalizeBatidas(rawBatidas) {
  if (!Array.isArray(rawBatidas)) return [];
  const times = rawBatidas.slice(0, MAX_BATIDAS).map((value) => (isTimeValue(value) ? value : ''));
  while (times.length && !times[times.length - 1]) times.pop();
  return times;
}

function uid() {
  if (window.crypto && typeof window.crypto.randomUUID === 'function') {
    return window.crypto.randomUUID();
  }
  return `id_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

function hashString(value) {
  let hash = 0;
  const string = String(value ?? '');
  for (let index = 0; index < string.length; index += 1) {
    hash = (hash << 5) - hash + string.charCodeAt(index);
    hash |= 0;
  }
  return Math.abs(hash);
}

function initials(name) {
  const parts = String(name || 'Conferente')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${Array.from(parts[0])[0] || ''}${Array.from(parts[parts.length - 1])[0] || ''}`.toUpperCase();
}

function avatarTone(seed) {
  return AVATAR_TONES[hashString(seed) % AVATAR_TONES.length];
}

function avatarHTML(person, extraClass = '') {
  const [toneA, toneB] = avatarTone(`${person.id}-${person.name}`);
  return `<span class="avatar ${extraClass}" style="--av-a:${toneA};--av-b:${toneB}" aria-hidden="true">${esc(
    initials(person.name)
  )}</span>`;
}

function icon(name, extraClass = '') {
  return `<svg class="icon ${extraClass}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
}

function toast(message, type = 'success', duration = 3200) {
  const node = document.createElement('div');
  node.className = `toast${type === 'error' ? ' toast--error' : ''}`;
  node.setAttribute('role', type === 'error' ? 'alert' : 'status');
  node.innerHTML = `${icon(type === 'error' ? 'alert' : 'check')}<span></span>`;
  node.querySelector('span').textContent = message;
  els.toasts.appendChild(node);

  const visibleToasts = Array.from(els.toasts.children);
  if (visibleToasts.length > 3) {
    visibleToasts.slice(0, visibleToasts.length - 3).forEach((oldToast) => oldToast.remove());
  }

  window.setTimeout(() => {
    node.classList.add('is-leaving');
    window.setTimeout(() => node.remove(), 240);
  }, duration);
}

/* ---------- Datas e horas ---------- */

function dateKey(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function parseDateKey(key) {
  const [year, month, day] = String(key).split('-').map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
}

function todayKey() {
  return dateKey(new Date());
}

function isDateKey(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isTimeValue(value) {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function isInMonth(key, year, month) {
  if (!isDateKey(key)) return false;
  const [keyYear, keyMonth] = key.split('-').map(Number);
  return keyYear === year && keyMonth - 1 === month;
}

function daysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate();
}

function formatMonthYear(year, month) {
  return `${cap(MONTHS[month])} ${year}`;
}

function formatDateShort(key) {
  const date = parseDateKey(key);
  return `${cap(WEEKDAYS_SHORT[date.getDay()])}, ${date.getDate()} ${MONTHS_SHORT[date.getMonth()]}`;
}

function formatDateLong(key) {
  const date = parseDateKey(key);
  return `${WEEKDAYS[date.getDay()]}, ${date.getDate()} de ${MONTHS[date.getMonth()]} de ${date.getFullYear()}`;
}

function timeToMinutes(value) {
  if (!isTimeValue(value)) return null;
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

function differenceInMinutes(from, to) {
  const fromMinutes = timeToMinutes(from);
  const toMinutes = timeToMinutes(to);
  if (fromMinutes === null || toMinutes === null) return null;
  let difference = toMinutes - fromMinutes;
  if (difference < 0) difference += 24 * 60;
  return difference;
}

/* Pausas explícitas (almoço, interrupção). O intervalo entre turnos
   continua sendo pausa automática; estas entradas são subtraídas das
   horas trabalhadas quando caem dentro de um turno. */
function normalizePauses(rawPauses) {
  if (!Array.isArray(rawPauses)) return [];
  return rawPauses
    .map((raw) => {
      if (!raw || typeof raw !== 'object') return null;
      const start = timeToMinutes(raw.start);
      let end = timeToMinutes(raw.end);
      if (start === null || end === null) return null;
      if (end <= start) end += 24 * 60;
      if (end - start > 16 * 60) return null;
      return {
        start,
        end,
        minutes: end - start,
        label: typeof raw.label === 'string' && raw.label ? raw.label.slice(0, 40) : 'Pausa',
      };
    })
    .filter(Boolean);
}

/* Calcula um dia de ponto a partir das batidas em ordem:
   [entrada, saída] ou [entrada, saída, entrada, saída, ...].
   Número ímpar de batidas = turno aberto (ainda trabalhando).
   Pausas explícitas vêm em point.pausas e são descontadas do total. */
function calculatePoint(point) {
  const times = normalizeBatidas(point && point.batidas).filter(Boolean);

  const base = {
    status: 'incomplete',
    message: 'Informe a entrada e a saída para calcular a jornada.',
    sessions: [],
    breaks: [],
    pauses: [],
    worked: 0,
    pause: 0,
    presence: 0,
    openFrom: null,
    balance: -REFERENCE_MINUTES,
  };

  if (!times.length) {
    return Object.assign({}, base, { status: 'empty', message: 'Nenhum horário registrado.' });
  }

  if (times.length === 1) {
    return Object.assign({}, base, {
      status: 'open',
      openFrom: times[0],
      message: `Turno aberto desde ${times[0]}.`,
    });
  }

  const sessions = [];
  const breaks = [];
  let worked = 0;
  let pause = 0;
  let cursor = null;
  const pairs = Math.floor(times.length / 2);

  for (let index = 0; index < pairs * 2; index += 2) {
    let start = timeToMinutes(times[index]);
    let duration = timeToMinutes(times[index + 1]) - start;

    if (duration < 0) duration += 24 * 60;
    if (duration === 0) {
      return Object.assign({}, base, {
        status: 'error',
        message: 'Um turno não pode começar e terminar no mesmo horário.',
      });
    }
    if (duration > 16 * 60) {
      return Object.assign({}, base, {
        status: 'error',
        message: 'Um turno passou de 16 horas. Confira os horários.',
      });
    }

    if (cursor !== null) {
      while (start < cursor) start += 24 * 60;
    }

    const end = start + duration;
    sessions.push({ start: times[index], end: times[index + 1], minutes: duration });
    worked += duration;

    if (cursor !== null) {
      const gap = start - cursor;
      if (gap > 0) {
        breaks.push({ start: minutesToTime(cursor), end: minutesToTime(start), minutes: gap });
        pause += gap;
      }
    }

    cursor = end;
  }

  // Desconta pausas explícitas que caem dentro dos turnos.
  const pauses = normalizePauses(point && point.pausas);
  let explicitMinutes = 0;
  pauses.forEach((pause) => {
    sessions.forEach((session) => {
      const sessionStart = timeToMinutes(session.start);
      const sessionEnd = sessionStart + session.minutes;
      const overlap = Math.max(
        0,
        Math.min(pause.end, sessionEnd) - Math.max(pause.start, sessionStart)
      );
      if (overlap > 0) explicitMinutes += overlap;
    });
  });
  explicitMinutes = Math.min(explicitMinutes, worked);
  worked -= explicitMinutes;
  pause += explicitMinutes;

  const openFrom = times.length % 2 === 1 ? times[times.length - 1] : null;
  const presence = sessions.length ? Math.max(0, cursor - timeToMinutes(sessions[0].start)) : 0;

  return {
    status: openFrom ? 'open' : 'ok',
    message: openFrom ? `Turno aberto desde ${openFrom}.` : '',
    sessions,
    breaks,
    pauses,
    worked,
    pause,
    presence: Math.max(0, presence),
    openFrom,
    balance: worked - REFERENCE_MINUTES,
  };
}

/* Horários sugeridos pelo turno do card: [entrada, saída]. */
function defaultBatidas(person) {
  const shift = shiftDefaultTimes(person && person.turno);
  return shift.start && shift.end ? [shift.start, shift.end] : [];
}

function formatMinutes(total, options = {}) {
  if (total === null || total === undefined || !Number.isFinite(Number(total))) {
    return '—';
  }

  const minutes = Math.round(Number(total));
  const absolute = Math.abs(minutes);
  const hoursPart = Math.floor(absolute / 60);
  const minutesPart = absolute % 60;

  let sign = '';
  if (minutes < 0) sign = '−';
  else if (options.signed && minutes > 0) sign = '+';

  if (options.compact) {
    if (minutes === 0) return '0h';
    if (hoursPart === 0) return `${sign}${minutesPart}min`;
    return `${sign}${hoursPart}h${minutesPart ? pad(minutesPart) : ''}`;
  }

  if (hoursPart === 0) {
    if (minutes === 0) return '0h';
    return `${sign}${minutesPart}min`;
  }
  if (minutesPart === 0) return `${sign}${hoursPart}h`;
  return `${sign}${hoursPart}h ${pad(minutesPart)}min`;
}

function shiftDefaultTimes(turno) {
  const matches = String(turno || '').match(/\b([01]?\d|2[0-3]):[0-5]\d\b/g);
  if (!matches || matches.length < 2) return { start: '', end: '' };
  const normalize = (value) => {
    const [hours, minutes] = value.split(':');
    return `${pad(Number(hours))}:${minutes}`;
  };
  return { start: normalize(matches[0]), end: normalize(matches[1]) };
}

/* ---------- Estado ---------- */

function createDefaultState() {
  return {
    version: STATE_VERSION,
    updatedAt: nowIso(),
    me: {
      id: 'me',
      name: 'Jonas Oliveira',
      cargo: 'Conferente',
      turno: 'Manhã · 06:00 – 14:00',
      calendar: {},
      points: [],
      createdAt: nowIso(),
      updatedAt: nowIso(),
    },
    people: [],
    tombstones: { points: {}, days: {}, people: {} },
  };
}

const CALENDAR_STATUSES = ['work', 'off', 'vacation', 'substitution'];

/* Cada dia guarda: status (trabalho, folga, férias ou substituição),
   abono (folga autorizada que não debita horas), holiday (feriado/DSR),
   substitute (quem cobre a substituição) e at (quando foi marcado). */
function normalizeCalendarDay(value) {
  if (CALENDAR_STATUSES.includes(value)) {
    return {
      status: value,
      abono: false,
      holiday: false,
      substitute: null,
      autoSubstitute: false,
      at: null,
    };
  }
  if (!value || typeof value !== 'object') return null;

  const status = CALENDAR_STATUSES.includes(value.status) ? value.status : null;
  const holiday = Boolean(value.holiday);
  if (!status && !holiday) return null;

  const absent = status === 'vacation' || status === 'substitution';
  return {
    status: status || 'off',
    abono: Boolean(value.abono) && !absent && status !== 'work',
    holiday,
    substitute:
      typeof value.substitute === 'string' && value.substitute
        ? value.substitute.slice(0, 48)
        : null,
    autoSubstitute: Boolean(value.autoSubstitute),
    at: typeof value.at === 'string' ? value.at : null,
  };
}

function normalizeCalendar(rawCalendar) {
  if (!rawCalendar || typeof rawCalendar !== 'object') return {};
  const calendar = {};
  Object.entries(rawCalendar).forEach(([key, value]) => {
    if (!isDateKey(key)) return;
    const day = normalizeCalendarDay(value);
    if (day) calendar[key] = day;
  });
  return calendar;
}

function normalizePauseList(rawPauses) {
  if (!Array.isArray(rawPauses)) return [];
  return rawPauses
    .map((raw) => {
      if (!raw || typeof raw !== 'object') return null;
      const start = typeof raw.start === 'string' && isTimeValue(raw.start) ? raw.start : null;
      const end = typeof raw.end === 'string' && isTimeValue(raw.end) ? raw.end : null;
      if (!start || !end) return null;
      return {
        start,
        end,
        label: typeof raw.label === 'string' && raw.label ? raw.label.slice(0, 40) : 'Pausa',
      };
    })
    .filter(Boolean)
    .slice(0, 10);
}

function normalizePoint(rawPoint) {
  if (!rawPoint || typeof rawPoint !== 'object' || !isDateKey(rawPoint.date)) {
    return null;
  }

  let batidas;
  if (Array.isArray(rawPoint.batidas)) {
    batidas = normalizeBatidas(rawPoint.batidas);
  } else {
    // Formato antigo: entrada / almoço / volta / saída viram batidas em ordem.
    batidas = [rawPoint.entrada, rawPoint.almocoIda, rawPoint.almocoVolta, rawPoint.saida]
      .filter((value) => isTimeValue(value));
  }

  return {
    id: String(rawPoint.id || uid()),
    date: rawPoint.date,
    batidas,
    pausas: normalizePauseList(rawPoint.pausas),
    descricao: String(rawPoint.descricao || '').slice(0, 300),
    photo:
      typeof rawPoint.photo === 'string' && rawPoint.photo.startsWith('data:image/')
        ? rawPoint.photo
        : null,
    photoName: rawPoint.photoName ? String(rawPoint.photoName).slice(0, 100) : null,
    hasPhoto: Boolean(rawPoint.hasPhoto) || Boolean(rawPoint.photo),
    updatedAt: rawPoint.updatedAt || nowIso(),
  };
}

function normalizePerson(rawPerson, fallbackId) {
  if (!rawPerson || typeof rawPerson !== 'object') return null;
  return {
    id: String(rawPerson.id || fallbackId || uid()),
    name: String(rawPerson.name || 'Conferente').slice(0, 48),
    cargo: String(rawPerson.cargo || 'Conferente').slice(0, 40),
    turno: String(rawPerson.turno || 'Manhã · 06:00 – 14:00').slice(0, 60),
    calendar: normalizeCalendar(rawPerson.calendar),
    points: Array.isArray(rawPerson.points)
      ? rawPerson.points.map(normalizePoint).filter(Boolean).slice(0, 4000)
      : [],
    createdAt: rawPerson.createdAt || null,
    updatedAt: rawPerson.updatedAt || null,
  };
}

/* Lápides: evitam que um item removido num aparelho volte na próxima
   sincronização. São limpas depois de 120 dias. */
function normalizeTombstones(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const clean = (map) => {
    const out = {};
    if (!map || typeof map !== 'object') return out;
    Object.entries(map).forEach(([key, value]) => {
      if (typeof value === 'string' && value) out[key] = value;
    });
    return out;
  };
  return { points: clean(source.points), days: clean(source.days), people: clean(source.people) };
}

function pruneTombstones() {
  const limit = Date.now() - 120 * 24 * 60 * 60 * 1000;
  const keep = (value) => {
    const time = Date.parse(value);
    return Number.isFinite(time) && time > limit;
  };
  ['points', 'days', 'people'].forEach((group) => {
    const map = state.tombstones[group] || {};
    Object.keys(map).forEach((key) => {
      if (!keep(map[key])) delete map[key];
    });
  });
}

function sanitizeState(rawState) {
  const fallback = createDefaultState();
  if (!rawState || typeof rawState !== 'object') return fallback;

  const me = normalizePerson(rawState.me, 'me') || fallback.me;
  me.id = 'me';
  /* Nome antigo do perfil padrão: atualiza dados já salvos. */
  if (me.name === 'Jonas Conferente') me.name = 'Jonas Oliveira';

  const people = Array.isArray(rawState.people)
    ? rawState.people
        .map((person, index) => normalizePerson(person, `person_${index}`))
        .filter((person) => person && person.id !== 'me')
    : [];

  const ids = new Set(['me']);
  const uniquePeople = people.filter((person) => {
    if (ids.has(person.id)) return false;
    ids.add(person.id);
    return true;
  });

  return {
    version: STATE_VERSION,
    updatedAt: rawState.updatedAt || me.updatedAt || null,
    me,
    people: uniquePeople,
    tombstones: normalizeTombstones(rawState.tombstones),
  };
}

function loadState() {
  try {
    const raw =
      window.localStorage.getItem(STORE_KEY) ||
      LEGACY_STORE_KEYS.map((key) => window.localStorage.getItem(key)).find(Boolean);
    if (!raw) return createDefaultState();
    return sanitizeState(JSON.parse(raw));
  } catch (error) {
    return createDefaultState();
  }
}

function persistLocal() {
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(state));
    return true;
  } catch (error) {
    toast(
      'Não foi possível salvar neste aparelho: o armazenamento do navegador está cheio. Tente uma foto menor.',
      'error',
      5200
    );
    return false;
  }
}

function markPending() {
  try {
    window.localStorage.setItem(PENDING_KEY, '1');
  } catch (error) {
    /* ignora */
  }
}

function clearPending() {
  try {
    window.localStorage.removeItem(PENDING_KEY);
  } catch (error) {
    /* ignora */
  }
}

function hasPending() {
  try {
    return window.localStorage.getItem(PENDING_KEY) === '1';
  } catch (error) {
    return false;
  }
}

function persist() {
  state.updatedAt = nowIso();
  const saved = persistLocal();
  if (saved) markPending();
  scheduleSync();
  return saved;
}

function getPerson(id) {
  if (id === 'me') return state.me;
  return state.people.find((person) => person.id === id) || null;
}

/* ---------- Perfis e permissões ---------- */

function isApprovedRole(role) {
  return role === 'admin' || role === 'editor' || role === 'viewer';
}

function currentRole() {
  // Sem banco configurado não há acesso: o painel fica na tela de configuração.
  if (!cloud || !cloud.isConfigured()) return 'blocked';
  if (!cloud.isSignedIn()) return 'signed-out';
  // Sem perfil carregado, tratar como pendente: nunca editor por padrão.
  return currentProfile?.role || 'pending';
}

function canEdit() {
  return currentRole() === 'admin' || currentRole() === 'editor';
}

function roleLabel(role) {
  if (role === 'admin') return 'Administrador';
  if (role === 'editor') return 'Editor';
  if (role === 'viewer') return 'Leitura';
  if (role === 'pending') return 'Aguardando aprovação';
  if (role === 'signed-out') return 'Sem sessão';
  if (role === 'blocked') return 'Banco indisponível';
  return 'Leitura';
}

function roleOptions(selected) {
  return ['admin', 'editor', 'viewer', 'pending']
    .map(
      (role) =>
        `<option value="${role}"${role === selected ? ' selected' : ''}>${roleLabel(role)}</option>`
    )
    .join('');
}

function requireEdit(action) {
  if (canEdit()) return true;
  toast(`Permissão de leitura: ${action} não é permitida.`, 'error', 3600);
  return false;
}

function audit(action, details, category = 'jornada') {
  if (!cloud || typeof cloud.logEvent !== 'function') return;
  if (!cloud.isConfigured() || !cloud.isSignedIn()) return;
  if (!isApprovedRole(currentProfile?.role)) return;
  void cloud.logEvent(action, details, category);
}

function auditAuth(action, details) {
  if (!cloud || typeof cloud.logEvent !== 'function') return;
  if (!cloud.isConfigured() || !cloud.isSignedIn()) return;
  void cloud.logEvent(action, details, 'auth');
}

function setAuthView(name) {
  const views = {
    login: els.authViewLogin,
    pending: els.authViewPending,
    error: els.authViewError,
    config: els.authViewConfig,
    loading: els.authViewLoading,
  };
  Object.entries(views).forEach(([key, element]) => {
    if (element) element.hidden = key !== name;
  });
  if (els.authGate) els.authGate.hidden = false;
  if (name === 'login') setLoginSession();
}

function setLoginSession() {
  if (!els.authContinue) return;
  const user = cloud && cloud.isSignedIn() ? cloud.getUser() : null;
  if (user) {
    if (els.authEmail && !els.authEmail.value) els.authEmail.value = user.email || '';
    els.authContinue.textContent = `Continuar como ${user.email || 'conta'}`;
    els.authContinue.hidden = false;
  } else {
    els.authContinue.hidden = true;
    els.authContinue.textContent = 'Continuar';
  }
}

function showAuthError(message) {
  if (!els.authError) return;
  els.authError.innerHTML = `${icon('alert')}<span></span>`;
  const text = els.authError.querySelector('span');
  if (text) text.textContent = message;
  els.authError.hidden = false;
}

function showAuthNotice(message) {
  if (!els.authNotice) return;
  els.authNotice.textContent = message;
  els.authNotice.hidden = false;
}

function hideAuthMessages() {
  if (els.authError) els.authError.hidden = true;
  if (els.authNotice) els.authNotice.hidden = true;
}

function setAuthBusy(busy) {
  [els.authSubmit, els.authToggle, els.authRefresh, els.authRetry].forEach((button) => {
    if (button) button.disabled = busy;
  });
}

function syncGate(profile = currentProfile) {
  const approved = isApprovedRole(profile && profile.role);

  if (approved) {
    els.appShell.hidden = false;
    els.authGate.hidden = true;
    renderCloudUI();
    if (profile) applyProfileDisplayName(profile);
    renderCards();
    if (cloud && cloud.isConfigured() && cloud.isSignedIn() && !sync.ready) {
      startCloud();
    }
    return true;
  }

  els.appShell.hidden = true;
  document.querySelectorAll('.overlay').forEach((element) => {
    element.hidden = true;
  });
  els.authGate.hidden = false;
  renderCloudUI();

  if (!cloud || !cloud.isConfigured()) {
    setAuthView('config');
  } else if (profile && profile.role === 'pending') {
    if (els.authAccountEmail) {
      els.authAccountEmail.textContent = profile.email || '—';
    }
    setAuthView('pending');
  } else if (profile) {
    // Cargo desconhecido ou sessão sem perfil: tratar como pendente.
    if (els.authAccountEmail) {
      els.authAccountEmail.textContent = profile.email || '—';
    }
    setAuthView('pending');
  } else if (cloud && cloud.isSignedIn()) {
    setAuthView('error');
  } else {
    setAuthView('login');
  }
  return false;
}

function applyProfile(profile) {
  const nextId = profile ? profile.id : null;
  const previousId = currentProfile ? currentProfile.id : null;
  currentProfile = profile || null;

  if (nextId !== previousId) {
    membersLoaded = false;
    sync.ready = false;
    sync.baseRev = 0;
  }

  document.body.dataset.role = currentProfile?.role || 'blocked';
  syncGate(profile);
}

function applyProfileDisplayName(profile) {
  const name = String(profile?.display_name || '').trim().slice(0, 48);
  if (!name || !state.me) return;
  const current = String(state.me.name || '').trim();
  if (current && current !== 'Jonas Oliveira' && current !== 'Conferente') return;
  state.me.name = name;
  persist();
  renderCards();
}

async function refreshProfile() {
  if (!cloud || !cloud.isConfigured() || !cloud.isSignedIn()) {
    currentProfile = null;
    return null;
  }
  const user = cloud.getUser && cloud.getUser();
  if (currentProfile && user && currentProfile.id !== user.id) currentProfile = null;
  try {
    let profile = await cloud.fetchProfile();
    if (!profile) profile = await cloud.ensureProfile();
    currentProfile = profile;
    return profile;
  } catch (error) {
    return currentProfile;
  }
}

/* ---------- Fotos (fora do estado JSON) ---------- */

async function hydratePhotos() {
  const stored = await photoStore.getAll();
  Object.entries(stored || {}).forEach(([id, entry]) => {
    if (entry && typeof entry.data === 'string') {
      photoEntries.set(id, {
        data: entry.data,
        name: entry.name || null,
        updatedAt: entry.updatedAt || null,
      });
    }
  });

  let migrated = false;
  [state.me, ...(state.people || [])].forEach((person) => {
    (person.points || []).forEach((point) => {
      if (adoptPointPhoto(point)) migrated = true;
    });
  });

  photosReady = true;
  if (migrated) persistLocal();
}

function getPointPhoto(point) {
  if (!point) return null;
  const entry = photoEntries.get(point.id);
  if (entry && entry.data) return entry.data;
  return typeof point.photo === 'string' && point.photo.startsWith('data:image/')
    ? point.photo
    : null;
}

function adoptPointPhoto(point) {
  if (!point || typeof point.photo !== 'string' || !point.photo.startsWith('data:image/')) {
    return false;
  }
  if (!photoEntries.has(point.id)) {
    photoEntries.set(point.id, {
      data: point.photo,
      name: point.photoName || null,
      updatedAt: point.updatedAt || nowIso(),
    });
  }
  point.photo = null;
  point.hasPhoto = true;
  return true;
}

async function savePointPhoto(pointId, data, name) {
  const entry = { data, name: name || null, updatedAt: nowIso() };
  photoEntries.set(pointId, entry);
  await photoStore.put(pointId, entry);
}

async function deletePointPhoto(pointId) {
  photoEntries.delete(pointId);
  await photoStore.remove(pointId);
}

function collectPhotoEntries() {
  const photos = [];
  [state.me, ...(state.people || [])].forEach((person) => {
    (person.points || []).forEach((point) => {
      const entry = photoEntries.get(point.id);
      if (entry && entry.data) {
        photos.push({
          id: point.id,
          data: entry.data,
          updatedAt: entry.updatedAt || nowIso(),
        });
      }
    });
  });
  return photos;
}

async function mergeRemotePhotos(remotePhotos) {
  if (!remotePhotos || typeof remotePhotos !== 'object') return;
  const entries = Array.isArray(remotePhotos)
    ? Object.fromEntries(remotePhotos.map((item) => [item.id, item]))
    : remotePhotos;

  for (const [id, remote] of Object.entries(entries)) {
    if (!remote || typeof remote.data !== 'string') continue;
    const local = photoEntries.get(id);
    const remoteTime = Date.parse(remote.updatedAt || '') || 0;
    const localTime = local ? Date.parse(local.updatedAt || '') || 0 : 0;
    if (local && remoteTime <= localTime) continue;

    const entry = {
      data: remote.data,
      name: remote.name || null,
      updatedAt: remote.updatedAt || nowIso(),
    };
    photoEntries.set(id, entry);
    await photoStore.put(id, entry);
  }
}

async function attachPhotos(nextState, photoMap) {
  await mergeRemotePhotos(photoMap);
  [nextState.me, ...(nextState.people || [])].forEach((person) => {
    (person.points || []).forEach((point) => {
      point.hasPhoto = Boolean(getPointPhoto(point));
    });
  });
  return nextState;
}

async function adoptStatePhotos(nextState) {
  let changed = false;
  [nextState.me, ...(nextState.people || [])].forEach((person) => {
    (person.points || []).forEach((point) => {
      if (adoptPointPhoto(point)) changed = true;
    });
  });
  return changed;
}

/* ---------- Presença ---------- */

function monthAttendance(person, year, month) {
  const worked = new Set();
  const off = new Set();
  const holidays = new Set();

  Object.entries(person.calendar || {}).forEach(([key, rawDay]) => {
    if (!isInMonth(key, year, month)) return;
    const day = normalizeCalendarDay(rawDay);
    if (!day) return;
    if (day.holiday) holidays.add(key);
    if (day.status === 'work') worked.add(key);
    if (
      day.status === 'off' ||
      day.status === 'vacation' ||
      day.status === 'substitution'
    ) {
      off.add(key);
    }
  });

  let hours = 0;
  let pause = 0;
  let pointDays = 0;
  let openDays = 0;

  (person.points || []).forEach((point) => {
    if (!isInMonth(point.date, year, month)) return;
    const metrics = calculatePoint(point);
    if (metrics.status !== 'ok' && metrics.status !== 'open') return;
    worked.add(point.date);
    off.delete(point.date);
    pointDays += 1;
    if (metrics.status === 'open') openDays += 1;
    hours += metrics.worked;
    pause += metrics.pause;
  });

  let offNormal = 0;
  let offAbono = 0;
  let vacation = 0;
  let substitution = 0;

  off.forEach((key) => {
    const day = normalizeCalendarDay(person.calendar[key]);
    if (!day || day.holiday) return;
    if (day.status === 'vacation') vacation += 1;
    else if (day.status === 'substitution') substitution += 1;
    else if (day.abono) offAbono += 1;
    else offNormal += 1;
  });

  let holidaysWorked = 0;
  holidays.forEach((key) => {
    if (worked.has(key)) holidaysWorked += 1;
  });

  // Dia em andamento ainda não tem jornada cumprida a cobrar.
  const closedDays = Math.max(0, pointDays - openDays);
  const expectedMinutes = closedDays * REFERENCE_MINUTES;
  const debitMinutes = offNormal * REFERENCE_MINUTES;

  return {
    worked: worked.size,
    off: off.size,
    offNormal,
    offAbono,
    vacation,
    substitution,
    holidays: holidays.size,
    holidaysWorked,
    hours,
    pause,
    pointDays,
    openDays,
    expectedMinutes,
    debitMinutes,
    balanceMinutes: hours - expectedMinutes - debitMinutes,
    extraMinutes: Math.max(0, hours - expectedMinutes),
    missingMinutes: Math.max(0, expectedMinutes - hours),
  };
}

function ringDegrees(worked, off) {
  const total = worked + off;
  if (!total) return 0;
  return Math.round((worked / total) * 360);
}

/* ---------- Cards ---------- */

function renderMeCard() {
  const person = state.me;
  const now = new Date();
  const attendance = monthAttendance(person, now.getFullYear(), now.getMonth());
  const ring = ringDegrees(attendance.worked, attendance.off);

  els.meCard.setAttribute('aria-label', `Abrir relatório completo de ${person.name}`);
  els.meCard.innerHTML = `
    <span class="me-card__watermark" aria-hidden="true">${esc(initials(person.name))}</span>
    <div class="me-card__inner">
      <div class="me-card__identity">
        <span class="avatar-ring avatar-ring--lg" style="--ring-deg:${ring}deg" aria-hidden="true">
          ${avatarHTML(person, 'avatar--xl')}
        </span>
        <div class="me-card__names">
          <span class="tag tag--glow">${icon('sparkle')} Seu perfil</span>
          <h2>${esc(person.name)}</h2>
          <p class="role-line">
            <span>${esc(person.cargo)}</span>
            <span class="dot" aria-hidden="true"></span>
            <span class="role-shift">${icon('clock')} ${esc(person.turno)}</span>
          </p>
        </div>
      </div>
      <div class="hero-stats" aria-label="Resumo do mês atual">
        <div class="hero-stat">
          <span class="hero-stat__value">${attendance.worked}</span>
          <span class="hero-stat__label">dias trabalhados</span>
        </div>
        <div class="hero-stat" title="Folgas normais debitam ${formatMinutes(
          attendance.debitMinutes
        )} das suas horas">
          <span class="hero-stat__value">${attendance.offNormal}</span>
          <span class="hero-stat__label">folgas debitam</span>
        </div>
        <div class="hero-stat" title="${attendance.holidaysWorked} feriados/DSR trabalhados de ${attendance.holidays} no mês">
          <span class="hero-stat__value">${attendance.holidaysWorked}<small>/${attendance.holidays}</small></span>
          <span class="hero-stat__label">feriados/DSR</span>
        </div>
        <div class="hero-stat hero-stat--accent">
          <span class="hero-stat__value" title="${formatMinutes(attendance.hours)}">${formatMinutes(
            attendance.hours,
            { compact: true }
          )}</span>
          <span class="hero-stat__label">horas no mês</span>
        </div>
      </div>
    </div>
    <p class="me-card__ledger">
      ${icon('calendar')}
      <span>Feriados/DSR: <b>${attendance.holidaysWorked}</b> trabalhados de <b>${attendance.holidays}</b> no mês</span>
      <span aria-hidden="true">·</span>
      <span>Folga abono: <b>${attendance.offAbono}</b> sem debitar</span>
      <span aria-hidden="true">·</span>
      <span>Folgas normais: <b>${attendance.offNormal}</b> debitam ${formatMinutes(
        attendance.debitMinutes,
        { compact: true }
      )}</span>
    </p>
    <div class="me-card__footer">
      <p class="me-card__hint">${icon('calendar')} Relatório completo · calendário e controle de ponto</p>
      <span class="me-card__open">Abrir relatório ${icon('arrow-up-right')}</span>
    </div>
    ${
        canEdit()
          ? `<button type="button" class="icon-btn me-card__edit" data-edit-person="me" aria-label="Editar dados de ${esc(
              person.name
            )}">
            ${icon('pencil')}
          </button>`
          : ''
      }
  `;
}

function renderPersonCard(person, index) {
  const now = new Date();
  const attendance = monthAttendance(person, now.getFullYear(), now.getMonth());
  const ring = ringDegrees(attendance.worked, attendance.off);

  const todayDay = normalizeCalendarDay(person.calendar[todayKey()]);
  const hasTodayPoint = (person.points || []).some((point) => point.date === todayKey());
  let todayLabel = '';
  if (hasTodayPoint) todayLabel = 'Ponto hoje';
  else if (todayDay && todayDay.status === 'vacation') todayLabel = 'Férias hoje';
  else if (todayDay && todayDay.status === 'substitution') todayLabel = 'Substituição hoje';
  else if (todayDay && todayDay.status === 'off') {
    todayLabel = todayDay.abono ? 'Folga abono' : 'Folga hoje';
  }

  return `
    <article
      class="person-card"
      data-open-person="${esc(person.id)}"
      tabindex="0"
      role="button"
      style="--i:${index}"
      aria-label="Abrir relatório de ${esc(person.name)}"
    >
      <div class="person-card__top">
        <span class="avatar-ring" style="--ring-deg:${ring}deg" aria-hidden="true">
          ${avatarHTML(person)}
        </span>
        <span class="role-chip" title="${esc(person.cargo)}">${esc(person.cargo)}</span>
      </div>
      <div class="person-card__names">
        <h3 title="${esc(person.name)}">${esc(person.name)}</h3>
        <p class="person-card__shift">${icon('clock')} ${esc(person.turno || 'Turno não definido')}</p>
        ${todayLabel ? `<span class="person-card__badge">${esc(todayLabel)}</span>` : ''}
      </div>
      <div class="person-metrics" aria-label="Resumo do mês atual">
        <div><b>${attendance.worked}</b><span>trabalhados</span></div>
        <div title="Folgas normais debitam ${formatMinutes(
          attendance.debitMinutes
        )}"><b>${attendance.offNormal}</b><span>folgas</span></div>
        <div title="${attendance.holidaysWorked} feriados/DSR trabalhados de ${attendance.holidays} · ${attendance.offAbono} folga(s) abono"><b>${attendance.holidaysWorked}/${attendance.holidays}</b><span>feriados</span></div>
      </div>
      ${
        canEdit()
          ? `<button
        type="button"
        class="icon-btn person-card__edit"
        data-edit-person="${esc(person.id)}"
        aria-label="Editar dados de ${esc(person.name)}"
      >
        ${icon('pencil')}
      </button>`
          : ''
      }
    </article>
  `;
}

function renderTeam() {
  const cards = state.people.map((person, index) => renderPersonCard(person, index)).join('');
  const addIndex = state.people.length;
  const count = state.people.length;

  els.teamGrid.innerHTML = `${cards}${
    canEdit()
      ? `<button type="button" class="add-card" data-add-person style="--i:${addIndex}">
      <span class="add-card__plus" aria-hidden="true">${icon('plus')}</span>
      <strong>Novo conferente</strong>
      <small>Adicionar personagem à equipe</small>
    </button>`
      : ''
  }`;

  els.teamCount.textContent =
    count === 0 ? 'Só você' : count === 1 ? 'Você + 1 card' : `Você + ${count} cards`;
}

function renderCards() {
  renderMeCard();
  renderTeam();
  renderDashboard();
  renderCloudUI();
}

/* ---------- Painel do dia e do mês ---------- */

function todayPoint() {
  return (state.me.points || []).find((point) => point.date === todayKey()) || null;
}

function dayMinutes(point) {
  if (!point) return 0;
  const metrics = calculatePoint(point);
  return metrics.status === 'ok' || metrics.status === 'open' ? metrics.worked : 0;
}

function todayPanelHTML() {
  const point = todayPoint();
  const metrics = point ? calculatePoint(point) : null;
  const day = normalizeCalendarDay(state.me.calendar[todayKey()]);
  const isHoliday = Boolean(day && day.holiday);
  const isOff = Boolean(day && day.status === 'off' && !point);

  let statusLabel = 'Sem ponto hoje';
  let statusClass = 'is-idle';
  let timer = '—';
  let meta = 'Bata o ponto para começar a contar as horas.';
  let actionLabel = 'Bater entrada agora';

  if (metrics && metrics.status === 'open') {
    const start = timeToMinutes(metrics.openFrom);
    let elapsed = timeToMinutes(currentTime()) - start;
    if (elapsed < 0) elapsed += 24 * 60;
    statusLabel = 'Trabalhando agora';
    statusClass = 'is-live';
    timer = formatMinutes(elapsed);
    meta = `Entrada às ${metrics.openFrom}`;
    actionLabel = 'Bater saída agora';
  } else if (metrics && metrics.status === 'ok') {
    statusLabel = 'Ponto fechado hoje';
    statusClass = 'is-done';
    timer = formatMinutes(metrics.worked);
    meta = `${metrics.sessions.length} turno${metrics.sessions.length === 1 ? '' : 's'} · pausas ${formatMinutes(metrics.pause)}`;
    actionLabel = 'Bater nova entrada';
  } else if (metrics && metrics.status === 'error') {
    statusLabel = 'Revise o ponto de hoje';
    statusClass = 'is-warn';
    meta = metrics.message;
    actionLabel = 'Bater novo horário';
  }

  if (isHoliday) meta += ' · feriado/DSR';
  else if (isOff) meta += ' · marcado como folga';

  return `
    <article class="dash-today">
      <div class="dash-today__head">
        <span class="eyebrow">Hoje · ${formatDateShort(todayKey())}</span>
        <span class="status-pill ${statusClass}">
          <i aria-hidden="true"></i>${statusLabel}
        </span>
      </div>
      <strong class="dash-today__timer" id="todayTimer"${metrics && metrics.status === 'open' ? ` data-start="${metrics.openFrom}"` : ''}>${timer}</strong>
      <p class="dash-today__meta">${esc(meta)}</p>
      <div class="dash-today__actions">
        ${
          canEdit()
            ? `<button type="button" class="btn btn--primary btn--sm" data-dash="punch">
          ${icon('timer')} ${actionLabel}
        </button>`
            : `<span class="dash-today__readonly">Somente leitura</span>`
        }
        <button type="button" class="btn btn--ghost btn--sm" data-dash="today">
          ${icon('calendar')} Ver ponto do dia
        </button>
      </div>
    </article>
  `;
}

function chartHTML(person, year, month) {
  const days = daysInMonth(year, month);
  const points = new Map();
  (person.points || []).forEach((point) => {
    if (!isInMonth(point.date, year, month)) return;
    points.set(point.date, dayMinutes(point));
  });

  const today = todayKey();
  const bars = [];

  for (let day = 1; day <= days; day += 1) {
    const key = `${year}-${pad(month + 1)}-${pad(day)}`;
    const minutes = points.get(key) || 0;
    const height = Math.min(100, Math.round((minutes / (REFERENCE_MINUTES * 1.5)) * 100));
    const isFuture = key > today;
    const classes = ['chart__bar', minutes ? 'has-value' : '', key === today ? 'is-today' : '', isFuture ? 'is-future' : '']
      .filter(Boolean)
      .join(' ');
    const label = minutes ? `${formatMinutes(minutes)} em ${day}` : `Sem horas em ${day}`;

    bars.push(
      `<span class="${classes}" style="--h:${height}%" title="${esc(label)}" aria-label="${esc(label)}"></span>`
    );
  }

  return `<div class="chart" role="img" aria-label="Horas trabalhadas por dia em ${formatMonthYear(year, month)}">${bars.join('')}</div>`;
}

function renderDashboard() {
  if (!els.dashboardBody) return;

  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const attendance = monthAttendance(state.me, year, month);
  const balance = attendance.balanceMinutes;
  const balanceClass = balance > 0 ? 'is-positive' : balance < 0 ? 'is-negative' : '';

  if (els.dashMonth) els.dashMonth.textContent = formatMonthYear(year, month);

  els.dashboardBody.innerHTML = `
    <div class="dash-grid">
      ${todayPanelHTML()}
      <div class="dash-kpis">
        <div class="kpi">
          <span class="kpi__label">${icon('timer')} Horas no mês</span>
          <strong class="kpi__value">${formatMinutes(attendance.hours)}</strong>
          <span class="kpi__sub">${attendance.pointDays} ${attendance.pointDays === 1 ? 'dia com ponto' : 'dias com ponto'}</span>
        </div>
        <div class="kpi">
          <span class="kpi__label">${icon('clock')} Banco de horas</span>
          <strong class="kpi__value ${balanceClass}">${formatMinutes(balance, { signed: true })}</strong>
          <span class="kpi__sub">${formatMinutes(attendance.extraMinutes, { compact: true })} extras · ${formatMinutes(
            attendance.missingMinutes,
            { compact: true }
          )} a cumprir</span>
        </div>
        <div class="kpi">
          <span class="kpi__label">${icon('calendar')} Dias trabalhados</span>
          <strong class="kpi__value">${attendance.worked}</strong>
          <span class="kpi__sub">${attendance.offNormal} folgas debitam · ${attendance.offAbono} abono</span>
        </div>
        <div class="kpi">
          <span class="kpi__label">${icon('sparkle')} Feriados/DSR</span>
          <strong class="kpi__value">${attendance.holidaysWorked}<small>/${attendance.holidays}</small></strong>
          <span class="kpi__sub">trabalhados / total do mês</span>
        </div>
      </div>
    </div>
    <div class="dash-chart">
      <div class="dash-chart__head">
        <span>Horas por dia</span>
        <span class="dash-chart__legend"><i class="legend-swatch legend-swatch--work"></i>8h de referência</span>
      </div>
      ${chartHTML(state.me, year, month)}
    </div>
  `;
}

/* ---------- Relatório ---------- */

function recordsForReport(person) {
  return (person.points || [])
    .filter((point) => isInMonth(point.date, reportView.year, reportView.month))
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
    );
}

function reportStatsHTML(person) {
  const attendance = monthAttendance(person, reportView.year, reportView.month);

  const stats = [
    `<div class="report-stat">
      <span class="report-stat__label">Dias trabalhados</span>
      <span class="report-stat__value">${attendance.worked}</span>
      <span class="report-stat__sub">no mês exibido</span>
    </div>`,
    `<div class="report-stat">
      <span class="report-stat__label">Folgas normais</span>
      <span class="report-stat__value">${attendance.offNormal}</span>
      <span class="report-stat__sub">debitam ${formatMinutes(attendance.debitMinutes, {
        compact: true,
      })} das horas</span>
    </div>`,
    `<div class="report-stat">
      <span class="report-stat__label">Folga abono</span>
      <span class="report-stat__value">${attendance.offAbono}</span>
      <span class="report-stat__sub">autorizadas · não debitam</span>
    </div>`,
    `<div class="report-stat">
      <span class="report-stat__label">Feriados/DSR</span>
      <span class="report-stat__value">${attendance.holidaysWorked}<small>/${attendance.holidays}</small></span>
      <span class="report-stat__sub">trabalhados / total no mês</span>
    </div>`,
  ];

  if (person.id === 'me') {
    stats.push(`<div class="report-stat report-stat--accent">
      <span class="report-stat__label">Horas trabalhadas</span>
      <span class="report-stat__value">${formatMinutes(attendance.hours)}</span>
      <span class="report-stat__sub">somando os turnos do mês</span>
    </div>`);
  }

  return stats.join('');
}

function calendarPanelHTML(person) {
  const { year, month } = reportView;
  const attendance = monthAttendance(person, year, month);
  const firstWeekday = new Date(year, month, 1).getDay();
  const today = todayKey();
  const cells = [];

  for (let index = 0; index < 42; index += 1) {
    const date = new Date(year, month, 1 - firstWeekday + index);
    const key = dateKey(date);

    if (date.getMonth() !== month) {
      cells.push(
        `<span class="cal-day is-other" aria-hidden="true">${date.getDate()}</span>`
      );
      continue;
    }

    const day = normalizeCalendarDay(person.calendar[key]);
    const hasPoint =
      person.id === 'me' && (person.points || []).some((point) => point.date === key);
    const autoHoliday = BR_HOLIDAYS.isHolidayKey(key);
    const holidayTitle = BR_HOLIDAYS.holidayName(key);
    const status = day ? day.status : null;
    const isWork = status === 'work' || hasPoint;
    const isOff = status === 'off' && !hasPoint;
    const isAbono = isOff && day.abono;
    const isVacation = status === 'vacation' && !hasPoint;
    const isSubstitution = status === 'substitution' && !hasPoint;
    const isHoliday = Boolean(day && day.holiday) || autoHoliday;
    const isToday = key === today;

    let statusLabel = 'Sem marcação';
    if (isWork) statusLabel = 'Dia trabalhado';
    else if (isVacation) statusLabel = 'Férias';
    else if (isSubstitution) {
      const substitute = day.substitute ? getPerson(day.substitute) : null;
      statusLabel = `Substituição${substitute ? ` por ${substitute.name}` : ''}`;
    } else if (isOff) statusLabel = isAbono ? 'Folga abono' : 'Folga normal';
    else if (autoHoliday && !day) statusLabel = 'Feriado';

    if (isHoliday) statusLabel += ' · feriado/DSR';

    const actionLabel = !canEdit()
      ? 'Somente leitura.'
      : hasPoint
        ? 'Ponto registrado neste dia.'
        : `Clique para marcar ${CALENDAR_MODE_LABELS[calendarMode]}.`;

    const ariaLabel = `${WEEKDAYS[date.getDay()]}, ${date.getDate()} de ${MONTHS[month]}${
      isToday ? ', hoje' : ''
    }. ${statusLabel}.${holidayTitle ? ` Feriado: ${holidayTitle}.` : ''} ${actionLabel}`;

    const classes = [
      'cal-day',
      isWork ? 'is-work' : '',
      isOff ? 'is-off' : '',
      isAbono ? 'is-abono' : '',
      isVacation ? 'is-vacation' : '',
      isSubstitution ? 'is-substitution' : '',
      isHoliday ? 'is-holiday' : '',
      autoHoliday && !day ? 'is-auto-holiday' : '',
      isToday ? 'is-today' : '',
      hasPoint ? 'has-point' : '',
    ]
      .filter(Boolean)
      .join(' ');

    cells.push(`<button
      type="button"
      class="${classes}"
      data-action="cal-day"
      data-day="${key}"
      aria-label="${esc(ariaLabel)}"
      title="${esc(ariaLabel)}"
    >${date.getDate()}${isHoliday ? '<span class="cal-day__flag" aria-hidden="true">F</span>' : ''}${hasPoint ? '<span class="cal-day__pin" aria-hidden="true"></span>' : ''}</button>`);
  }

  const hint =
    'Escolha o que marcar acima e clique no dia. Folga normal debita 8h das suas horas. Folga abono e feriado/DSR não debitam. ' +
    (person.id === 'me'
      ? 'Os dias com ponto são marcados automaticamente.'
      : 'As marcações ficam salvas neste navegador.');

  return `
    <div class="panel-head calendar-head">
      <div>
        <p class="eyebrow">Calendário</p>
        <h3>${formatMonthYear(year, month)}</h3>
        <p class="month-label">${attendance.worked} ${
          attendance.worked === 1 ? 'trabalhado' : 'trabalhados'
        } · ${attendance.offNormal} ${attendance.offNormal === 1 ? 'folga' : 'folgas'} · ${
          attendance.offAbono
        } abono · ${attendance.vacation} férias · ${attendance.substitution} substituições · ${
          attendance.holidays
        } feriados/DSR</p>
      </div>
      <div class="month-nav" role="group" aria-label="Navegar no calendário">
        <button type="button" class="month-nav__btn" data-action="prev-month" aria-label="Mês anterior">
          ${icon('chevron-left')}
        </button>
        <button type="button" class="month-nav__today" data-action="today">Hoje</button>
        <button type="button" class="month-nav__btn" data-action="next-month" aria-label="Próximo mês">
          ${icon('chevron-right')}
        </button>
      </div>
    </div>
    ${
      canEdit()
        ? `<div class="cal-modes" role="group" aria-label="O que marcar ao clicar no dia">
          ${CALENDAR_MODES.map(
            (mode) => `<button
            type="button"
            class="cal-mode${calendarMode === mode.id ? ' is-active' : ''}"
            data-action="cal-mode"
            data-mode="${mode.id}"
            aria-pressed="${calendarMode === mode.id}"
          >${mode.label}</button>`
          ).join('')}
        </div>
        <details class="calendar-tools">
          <summary>Férias e substituições</summary>
          <div class="tools-grid">
            <label class="field">
              <span>Férias de</span>
              <input type="date" id="vacationStart" value="${todayKey()}">
            </label>
            <label class="field">
              <span>Até</span>
              <input type="date" id="vacationEnd" value="${todayKey()}">
            </label>
            <button type="button" class="btn btn--ghost btn--sm" data-action="apply-vacation">
              Marcar férias
            </button>
            ${
              person.id !== 'me'
                ? `<label class="field">
                  <span>Substituir por</span>
                  <select id="substituteSelect">
                    <option value="">Escolha um conferente</option>
                    ${state.people
                      .filter((item) => item.id !== 'me' && item.id !== person.id)
                      .map((item) => `<option value="${esc(item.id)}">${esc(item.name)}</option>`)
                      .join('')}
                  </select>
                </label>
                <label class="field">
                  <span>Data</span>
                  <input type="date" id="substituteDate" value="${todayKey()}">
                </label>
                <button type="button" class="btn btn--ghost btn--sm" data-action="apply-substitution">
                  Marcar substituição
                </button>`
                : ''
            }
          </div>
          <p class="field-hint">
            Férias e substituição não debitam horas. A substituição marca o dia como trabalho para quem cobre.
          </p>
        </details>`
        : ''
    }
    <div class="weekdays" aria-hidden="true">
      ${WEEKDAYS_CALENDAR.map((day) => `<span>${day}</span>`).join('')}
    </div>
    <div class="calendar-grid">
      ${cells.join('')}
    </div>
    <div class="calendar-legend">
      <span class="legend-item"><i class="legend-swatch legend-swatch--work"></i>Trabalhado</span>
      <span class="legend-item"><i class="legend-swatch legend-swatch--off"></i>Folga normal</span>
      <span class="legend-item"><i class="legend-swatch legend-swatch--abono"></i>Folga abono</span>
      <span class="legend-item"><i class="legend-swatch legend-swatch--vacation"></i>Férias</span>
      <span class="legend-item"><i class="legend-swatch legend-swatch--substitution"></i>Substituição</span>
      <span class="legend-item"><i class="legend-swatch legend-swatch--holiday"></i>Feriado/DSR</span>
      <span class="legend-item"><i class="legend-swatch legend-swatch--today"></i>Hoje</span>
      ${
        person.id === 'me'
          ? '<span class="legend-item"><i class="legend-dot"></i>Com ponto</span>'
          : ''
      }
    </div>
    <p class="calendar-holidays">
      <strong>Feriados:</strong>
      ${BR_HOLIDAYS.holidaysInMonth(year, month)
        .map((item) => `${item.day} ${item.name}`)
        .join(' · ') || 'nenhum'}
    </p>
    <p class="calendar-hint">${
      canEdit()
        ? 'Escolha o que marcar acima e clique no dia. Folga normal debita 8h; abono, férias, substituição e feriado/DSR não debitam. ' +
          (person.id === 'me'
            ? 'Os dias com ponto são marcados automaticamente.'
            : 'As marcações ficam salvas neste navegador.')
        : 'Permissão de leitura: os dias são exibidos, mas não podem ser alterados.'
    }</p>
  `;
}

function summaryValueClass(value) {
  if (value > 0) return ' summary-card__value--positive';
  if (value < 0) return ' summary-card__value--negative';
  return '';
}

function pointSummaryHTML(person, records) {
  const attendance = monthAttendance(person, reportView.year, reportView.month);
  const worked = attendance.hours;
  const pause = attendance.pause;
  const balance = attendance.balanceMinutes;
  const balanceClass = summaryValueClass(balance);

  return `
    <div class="summary-card summary-card--accent">
      <span class="summary-card__label">${icon('timer')} Horas trabalhadas</span>
      <strong class="summary-card__value">${formatMinutes(worked)}</strong>
      <span class="summary-card__sub">${attendance.pointDays} ${
        attendance.pointDays === 1 ? 'dia com ponto' : 'dias com ponto'
      }</span>
    </div>
    <div class="summary-card">
      <span class="summary-card__label">${icon('clock')} Banco de horas</span>
      <strong class="summary-card__value${balanceClass}">${formatMinutes(balance, {
        signed: true,
      })}</strong>
      <span class="summary-card__sub">trabalhado − ${formatMinutes(attendance.expectedMinutes, {
        compact: true,
      })} previstos − folgas</span>
    </div>
    <div class="summary-card">
      <span class="summary-card__label">${icon('sparkle')} Horas extras</span>
      <strong class="summary-card__value">${formatMinutes(attendance.extraMinutes)}</strong>
      <span class="summary-card__sub">${formatMinutes(attendance.missingMinutes, {
        compact: true,
      })} ainda a cumprir</span>
    </div>
    <div class="summary-card">
      <span class="summary-card__label">${icon('coffee')} Pausas</span>
      <strong class="summary-card__value">${formatMinutes(pause)}</strong>
      <span class="summary-card__sub">intervalos entre turnos</span>
    </div>
    <div class="summary-card">
      <span class="summary-card__label">${icon('coffee')} Folgas normais</span>
      <strong class="summary-card__value">${attendance.offNormal}<small>${
        attendance.offNormal === 1 ? 'dia' : 'dias'
      }</small></strong>
      <span class="summary-card__sub">debitam ${formatMinutes(attendance.debitMinutes, {
        compact: true,
      })} · ${attendance.offAbono} abono sem debitar</span>
    </div>
    <div class="summary-card">
      <span class="summary-card__label">${icon('calendar')} Feriados/DSR</span>
      <strong class="summary-card__value">${attendance.holidaysWorked}<small>/${attendance.holidays}</small></strong>
      <span class="summary-card__sub">trabalhados / total no mês</span>
    </div>
  `;
}

function recordTimesHTML(metrics, point) {
  const cells = [];

  metrics.sessions.forEach((session, index) => {
    cells.push(
      `<span><small>Turno ${index + 1}</small><b>${esc(session.start)} – ${esc(
        session.end
      )}</b></span>`
    );
    const pause = metrics.breaks[index];
    if (pause) {
      cells.push(
        `<span class="record__time--pause"><small>Pausa</small><b>${esc(
          pause.start
        )} – ${esc(pause.end)}</b></span>`
      );
    }
  });

  (metrics.pauses || []).forEach((pause, index) => {
    const label = metrics.pauses.length > 1 ? `${pause.label || 'Pausa'} ${index + 1}` : pause.label || 'Pausa';
    cells.push(
      `<span class="record__time--pause"><small>${esc(label)}</small><b>${minutesToTime(
        pause.start
      )} – ${minutesToTime(pause.end)}</b></span>`
    );
  });

  if (metrics.openFrom) {
    cells.push(
      `<span class="record__time--open"><small>Em andamento</small><b>desde ${esc(
        metrics.openFrom
      )}</b></span>`
    );
  }

  if (!cells.length) {
    const times = (point.batidas || []).filter(Boolean);
    times.forEach((time, index) => {
      cells.push(
        `<span><small>${index % 2 === 0 ? 'Entrada' : 'Saída'}</small><b>${esc(time)}</b></span>`
      );
    });
  }

  if (!cells.length) {
    cells.push('<span><small>Horários</small><b>—</b></span>');
  }

  return `<div class="record__times">${cells.join('')}</div>`;
}

function recordHTML(point) {
  const date = parseDateKey(point.date);
  const metrics = calculatePoint(point);
  const isOpen = metrics.status === 'open';
  const workedLabel =
    metrics.status === 'ok' || isOpen ? formatMinutes(metrics.worked) : '—';
  const dayBalanceClass = summaryValueClass(metrics.balance);
  const dateLabel = `${cap(WEEKDAYS_SHORT[date.getDay()])}, ${date.getDate()} ${
    MONTHS_SHORT[date.getMonth()]
  }`;
  const isEditing = editingPointId === point.id;
  const safeName = `ponto de ${dateLabel}`;

  const photo = getPointPhoto(point);
  const thumbnail = photo
    ? `<button
        type="button"
        class="record__thumb"
        data-action="view-photo"
        data-id="${esc(point.id)}"
        aria-label="Ampliar foto do ${esc(safeName)}"
      >
        <img src="${esc(photo)}" alt="Comprovante do ${esc(safeName)}" loading="lazy">
      </button>`
    : `<span class="record__thumb record__thumb--empty" aria-hidden="true">${icon('image')}</span>`;

  const tools = canEdit()
    ? `<div class="record__tools">
            <button
              type="button"
              class="icon-btn"
              data-action="edit-point"
              data-id="${esc(point.id)}"
              aria-label="Editar registro do ${esc(safeName)}"
              title="Editar registro"
            >${icon('pencil')}</button>
            <button
              type="button"
              class="icon-btn"
              data-action="delete-point"
              data-id="${esc(point.id)}"
              aria-label="Remover registro do ${esc(safeName)}"
              title="Remover registro"
            >${icon('trash')}</button>
          </div>`
    : '';

  return `
    <article class="record${isEditing ? ' is-editing' : ''}" data-record-id="${esc(point.id)}">
      ${thumbnail}
      <div class="record__main">
        <div class="record__head">
          <div class="record__titles">
            <p class="record__date">${dateLabel}${isEditing ? ' · editando' : ''}</p>
            <p class="record__total"><strong>${workedLabel}</strong> trabalhadas${
              isOpen ? '<span class="record__badge">em andamento</span>' : ''
            }</p>
          </div>
          <div class="record__tools-wrap">${tools}</div>
        </div>
        ${recordTimesHTML(metrics, point)}
        ${
          point.descricao
            ? `<p class="record__desc" title="${esc(point.descricao)}">“${esc(
                point.descricao
              )}”</p>`
            : ''
        }
        <p class="record__foot">
          ${
            metrics.status === 'ok' || isOpen
              ? `<span>Presença ${formatMinutes(metrics.presence)}</span><i>·</i><span>Pausas ${formatMinutes(
                  metrics.pause
                )}</span><i>·</i><span class="record__balance${dayBalanceClass}">Saldo ${formatMinutes(
                  metrics.balance,
                  { signed: true }
                )}</span>`
              : `<span>${esc(metrics.message)}</span>`
          }
        </p>
      </div>
    </article>
  `;
}

function formBatidas(person, editingRecord) {
  if (Array.isArray(pointDraft.batidas)) return pointDraft.batidas;
  const initial = editingRecord ? normalizeBatidas(editingRecord.batidas) : defaultBatidas(person);
  pointDraft.batidas = initial.length ? initial : ['', ''];
  return pointDraft.batidas;
}

function sessionsFieldHTML(batidas) {
  const times = batidas && batidas.length ? batidas : ['', ''];
  const pairs = Math.max(1, Math.ceil(times.length / 2));
  const rows = [];

  for (let index = 0; index < pairs; index += 1) {
    const isFirst = index === 0;
    const start = times[index * 2] || '';
    const end = times[index * 2 + 1] || '';

    rows.push(`
      <div class="session-row${isFirst ? ' session-row--primary' : ''}">
        <span class="session-row__tag">${isFirst ? 'Turno do dia' : `Turno ${index + 1}`}</span>
        <label class="field field--time">
          <span>${isFirst ? 'Entrada' : 'Início'}</span>
          <input type="time" data-batida="${index * 2}" value="${esc(
            start
          )}" step="60" aria-label="Início do turno ${index + 1}">
        </label>
        <span class="session-row__arrow" aria-hidden="true">${icon('arrow-right')}</span>
        <label class="field field--time">
          <span>${isFirst ? 'Saída' : 'Fim'}</span>
          <input type="time" data-batida="${index * 2 + 1}" value="${esc(
            end
          )}" step="60" aria-label="Saída do turno ${index + 1}">
        </label>
        ${
          pairs > 1
            ? `<button type="button" class="icon-btn session-row__remove" data-action="remove-session" data-pair="${index}" aria-label="Remover turno ${
                index + 1
              }" title="Remover turno">${icon('trash')}</button>`
            : ''
        }
      </div>
    `);
  }

  return `<div class="sessions" id="sessionsField">${rows.join('')}</div>`;
}

function formPausas(editingRecord) {
  if (Array.isArray(pointDraft.pausas)) return pointDraft.pausas;
  pointDraft.pausas = editingRecord ? normalizePauseList(editingRecord.pausas) : [];
  return pointDraft.pausas;
}

function pausesFieldHTML(pausas) {
  const list = pausas && pausas.length ? pausas : [{ start: '', end: '', label: 'Almoço' }];
  return `<div class="pauses" id="pausesField">${list
    .map(
      (pause, index) => `
      <div class="pause-row">
        <span class="pause-row__label">${index === 0 ? 'Almoço' : `Pausa ${index + 1}`}</span>
        <label class="field field--time">
          <span>Início</span>
          <input type="time" data-pausa-start="${index}" value="${esc(pause.start || '')}">
        </label>
        <span class="session-row__arrow" aria-hidden="true">${icon('arrow-right')}</span>
        <label class="field field--time">
          <span>Fim</span>
          <input type="time" data-pausa-end="${index}" value="${esc(pause.end || '')}">
        </label>
        <button type="button" class="icon-btn pause-row__remove" data-action="remove-pause" data-index="${index}" aria-label="Remover pausa" title="Remover pausa">${icon('trash')}</button>
      </div>
    `
    )
    .join('')}</div>`;
}

function pointFormHTML(person) {
  let editingRecord = null;
  if (editingPointId) {
    editingRecord = (person.points || []).find((point) => point.id === editingPointId) || null;
    if (!editingRecord) editingPointId = null;
  }

  const batidas = formBatidas(person, editingRecord);
  const pausas = formPausas(editingRecord);
  const values = editingRecord || { date: todayKey(), descricao: '' };

  return `
    <form class="point-form${editingRecord ? ' is-editing' : ''}" id="pointForm" novalidate>
      <div class="form-inner-head">
        <div>
          <p class="eyebrow">Registro</p>
          <h4>${editingRecord ? 'Editando ponto' : 'Novo ponto'}</h4>
        </div>
        ${
          editingRecord
            ? `<button type="button" class="btn btn--ghost btn--xs" data-action="cancel-edit-point">Cancelar edição</button>`
            : ''
        }
      </div>

      <label class="field field--date">
        <span>Data do registro</span>
        <input type="date" name="date" id="pointDate" value="${esc(values.date)}" required>
      </label>

      ${sessionsFieldHTML(batidas)}

      <div class="quick-tools">
        <button type="button" class="btn btn--ghost btn--xs" data-action="stamp-start">
          ${icon('timer')} Entrada agora
        </button>
        <button type="button" class="btn btn--ghost btn--xs" data-action="stamp-end">
          ${icon('timer')} Saída agora
        </button>
        <button type="button" class="btn btn--ghost btn--xs" data-action="add-session">
          ${icon('plus')} Turno
        </button>
        <button type="button" class="btn btn--ghost btn--xs" data-action="repeat-last">
          ${icon('repeat')} Repetir último dia
        </button>
      </div>

      <details class="advanced">
        <summary>Pausas e almoço</summary>
        ${pausesFieldHTML(pausas)}
        <button type="button" class="link-btn" data-action="add-pause">+ Adicionar pausa</button>
      </details>

      <details class="advanced">
        <summary>Comprovante e descrição</summary>
        <div class="photo-field" id="photoField">${photoFieldHTML()}</div>
        <input type="file" id="pointPhoto" accept="image/*" hidden>
        <label class="field">
          <span>Descrição do registro <small>(opcional)</small></span>
          <textarea name="descricao" id="pointDescricao" maxlength="240" placeholder="Ex.: conferência de carga no pátio...">${esc(
            values.descricao || ''
          )}</textarea>
        </label>
      </details>

      <div class="calc-inline" id="calcPreview" aria-live="polite"></div>

      <p class="form-error" id="pointError" role="alert" hidden>
        ${icon('alert')}<span></span>
      </p>

      <button type="submit" class="btn btn--primary btn--block">
        ${icon('check')} ${editingRecord ? 'Atualizar registro' : 'Salvar registro de ponto'}
      </button>
    </form>
  `;
}

function photoFieldHTML() {
  if (pointDraft.photo) {
    return `
      <div class="photo-filled">
        <img src="${esc(pointDraft.photo)}" alt="Prévia do comprovante anexado">
        <div class="photo-filled__meta">
          <strong>${esc(pointDraft.photoName || 'Comprovante anexado')}</strong>
          <span>Foto pronta para salvar</span>
        </div>
        <div class="photo-filled__actions">
          <button type="button" class="link-btn" data-action="pick-photo">Trocar</button>
          <button type="button" class="link-btn link-btn--danger" data-action="remove-photo">Remover</button>
        </div>
      </div>
    `;
  }

  return `
    <button type="button" class="photo-drop" data-action="pick-photo">
      <span class="photo-drop__icon">${icon('camera')}</span>
      <span>
        <strong>Anexar foto do ponto</strong>
        <small>Arraste aqui ou toque para abrir a câmera/galeria</small>
      </span>
    </button>
  `;
}

function paintPhotoField() {
  const field = els.reportContent.querySelector('#photoField');
  if (field) field.innerHTML = photoFieldHTML();
}

function readBatidasFromForm() {
  const form = els.reportContent.querySelector('#pointForm');
  if (!form) return [];
  return Array.from(form.querySelectorAll('[data-batida]'))
    .sort((a, b) => Number(a.dataset.batida) - Number(b.dataset.batida))
    .map((input) => (isTimeValue(input.value) ? input.value : ''));
}

function paintSessions(focusIndex = null) {
  const current = els.reportContent.querySelector('#sessionsField');
  if (!current) return;
  current.outerHTML = sessionsFieldHTML(pointDraft.batidas || []);
  updateCalcPreview();
  if (focusIndex !== null) {
    const input = els.reportContent.querySelector(`[data-batida="${focusIndex}"]`);
    if (input) input.focus({ preventScroll: true });
  }
}

function addSession() {
  const times = normalizeBatidas(readBatidasFromForm());
  if (times.length >= MAX_BATIDAS) {
    toast(`Use no máximo ${MAX_BATIDAS} batidas por dia.`, 'error');
    return;
  }

  pointDraft.batidas = [...times, '', ''];
  paintSessions(times.length);
  hidePointError();
}

function removeSession(pairIndex) {
  const times = readBatidasFromForm();
  if (Math.ceil(times.length / 2) <= 1) return;

  pointDraft.batidas = times.filter(
    (_, index) => index !== pairIndex * 2 && index !== pairIndex * 2 + 1
  );
  paintSessions(Math.max(0, Math.min(pointDraft.batidas.length - 1, pairIndex * 2)));
  hidePointError();
}

function readPausasFromForm() {
  const form = els.reportContent.querySelector('#pointForm');
  if (!form) return [];
  const pauses = Array.from(form.querySelectorAll('.pause-row')).map((row) => ({
    start: row.querySelector('[data-pausa-start]')?.value || '',
    end: row.querySelector('[data-pausa-end]')?.value || '',
    label: row.querySelector('.pause-row__label')?.textContent || 'Pausa',
  }));
  return normalizePauseList(pauses);
}

function paintPauses() {
  const field = els.reportContent.querySelector('#pausesField');
  if (!field) return;
  field.outerHTML = pausesFieldHTML(formPausas(null));
  updateCalcPreview();
}

function addPause() {
  const list = formPausas(null);
  list.push({ start: '', end: '', label: 'Pausa' });
  pointDraft.pausas = list;
  paintPauses();
  hidePointError();
}

function removePause(index) {
  const list = formPausas(null).filter((_, itemIndex) => itemIndex !== Number(index));
  pointDraft.pausas = list;
  paintPauses();
  hidePointError();
}

function stampField(role) {
  const form = els.reportContent.querySelector('#pointForm');
  if (!form) return;

  const firstStart = form.querySelector('[data-batida="0"]');
  const firstEnd = form.querySelector('[data-batida="1"]');

  if (role === 'start') {
    if (!firstStart) addSession();
    const target = form.querySelector('[data-batida="0"]');
    if (target) target.value = currentTime();
  } else {
    if (!firstEnd) addSession();
    const target = form.querySelector('[data-batida="1"]');
    if (target) target.value = currentTime();
  }

  pointDraft.batidas = readBatidasFromForm();
  updateCalcPreview();
  hidePointError();
  const focus = role === 'start' ? firstStart : firstEnd;
  if (focus && focus.isConnected) focus.focus({ preventScroll: true });
}

function repeatLastDay() {
  const form = els.reportContent.querySelector('#pointForm');
  if (!form) return;
  const dateInput = form.querySelector('input[name="date"]');
  const date = dateInput && isDateKey(dateInput.value) ? dateInput.value : todayKey();

  const previous = (state.me.points || [])
    .filter((point) => point.date < date)
    .sort((a, b) => b.date.localeCompare(a.date))
    .find((point) => normalizeBatidas(point.batidas).filter(Boolean).length >= 2);

  if (!previous) {
    toast('Ainda não há um dia anterior com horários para repetir.', 'error');
    return;
  }

  pointDraft.batidas = normalizeBatidas(previous.batidas);
  paintSessions(0);
  hidePointError();
  toast(`Horários de ${formatDateShort(previous.date)} copiados.`);
}

function pointPanelHTML(person) {
  const head = `
      <div class="point-head">
        <div>
          <p class="eyebrow">Jornada</p>
          <h3 id="pointTitle">Controle de ponto</h3>
          <p class="point-head__sub">
            Registre os turnos do dia, anexe uma foto como comprovante e adicione uma descrição.
            O intervalo entre turnos é descontado automaticamente do total.
          </p>
        </div>
        <div class="point-head__tools">
          <span class="month-tag">
            ${icon('calendar')}
            <span id="pointMonthTag">${formatMonthYear(reportView.year, reportView.month)}</span>
          </span>
          <button type="button" class="btn btn--ghost btn--xs" data-action="export-csv" title="Baixar o mês em planilha">
            ${icon('download')} CSV
          </button>
        </div>
      </div>
  `;

  if (!canEdit()) {
    return `
      <section class="panel point-panel" id="pointPanel" aria-labelledby="pointTitle">
        ${head}
        <div class="readonly-box">
          ${icon('lock')}
          <div>
            <strong>Permissão de leitura</strong>
            <span>Você pode consultar os registros do mês, mas não criar, editar ou remover.</span>
          </div>
        </div>
        <div class="records-panel">
          <div class="records-head">
            <div>
              <p class="eyebrow">Histórico</p>
              <h4>Registros do mês</h4>
            </div>
            <span class="count-pill" id="recordCount"></span>
          </div>
          <div class="records-list" id="pointList"></div>
        </div>
      </section>
    `;
  }

  return `
    <section class="panel point-panel" id="pointPanel" aria-labelledby="pointTitle">
      ${head}
      <div class="summary-grid" id="pointSummary"></div>
      <div class="point-workspace">
        ${pointFormHTML(person)}
        <div class="records-panel">
          <div class="records-head">
            <div>
              <p class="eyebrow">Histórico</p>
              <h4>Registros do mês</h4>
            </div>
            <span class="count-pill" id="recordCount"></span>
          </div>
          <div class="records-list" id="pointList"></div>
          <p class="records-note">${icon('lock')} ${storageNote()}</p>
        </div>
      </div>
    </section>
  `;
}

function reportSkeletonHTML(person) {
  const isMe = person.id === 'me';
  const attendance = monthAttendance(person, reportView.year, reportView.month);
  const ring = ringDegrees(attendance.worked, attendance.off);

  return `
    <div class="report-head">
      <div class="report-head__identity">
        <span class="avatar-ring avatar-ring--lg" style="--ring-deg:${ring}deg" aria-hidden="true">
          ${avatarHTML(person, 'avatar--xl')}
        </span>
        <div class="report-head__names">
          <span class="tag tag--glow">${icon('sparkle')} ${
            isMe ? 'Seu relatório' : 'Perfil da equipe'
          }</span>
          <h2 id="reportTitle">${esc(person.name)}</h2>
          <p class="report-head__meta">
            <span>${esc(person.cargo)}</span>
            <span class="dot" aria-hidden="true"></span>
            <span>${icon('clock')} ${esc(person.turno)}</span>
          </p>
        </div>
      </div>
      <button type="button" class="icon-btn report-close" data-action="close-report" aria-label="Fechar relatório">
        ${icon('x')}
      </button>
    </div>

    <div class="report-stats" id="reportStats"></div>

    <div class="report-body">
      <div class="report-grid">
        <section class="panel info-panel" aria-labelledby="infoTitle">
          <div class="panel-head">
            <div>
              <p class="eyebrow">Relatório</p>
              <h3 id="infoTitle">Dados do conferente</h3>
            </div>
            ${
              canEdit()
                ? `<button type="button" class="btn btn--ghost btn--sm" data-action="edit-person">
              ${icon('pencil')} Editar
            </button>`
                : ''
            }
          </div>
          <dl class="info-list">
            <div class="info-row">
              <dt>${icon('user')} Nome</dt>
              <dd><strong>${esc(person.name)}</strong></dd>
            </div>
            <div class="info-row">
              <dt>${icon('briefcase')} Cargo</dt>
              <dd>${esc(person.cargo)}</dd>
            </div>
            <div class="info-row">
              <dt>${icon('clock')} Turno</dt>
              <dd>${esc(person.turno)}</dd>
            </div>
          </dl>
          <p class="info-note">
            <span class="status-dot${isMe ? '' : ' status-dot--quiet'}"></span>
            ${
              isMe
                ? 'Controle de ponto com foto habilitado para este perfil.'
                : 'Calendário manual — clique nos dias para marcar presença e folga.'
            }
          </p>
        </section>

        <section class="panel calendar-panel" id="calendarPanel" aria-label="Calendário de presença"></section>
      </div>

      ${isMe ? pointPanelHTML(person) : ''}
    </div>
  `;
}

function updateReportMonth() {
  const person = getPerson(reportView.id);
  if (!person) return;

  const stats = els.reportContent.querySelector('#reportStats');
  if (stats) stats.innerHTML = reportStatsHTML(person);

  const calendarPanel = els.reportContent.querySelector('#calendarPanel');
  if (calendarPanel) calendarPanel.innerHTML = calendarPanelHTML(person);

  if (person.id !== 'me') return;

  const records = recordsForReport(person);
  const summary = els.reportContent.querySelector('#pointSummary');
  const list = els.reportContent.querySelector('#pointList');
  const count = els.reportContent.querySelector('#recordCount');
  const monthTag = els.reportContent.querySelector('#pointMonthTag');

  if (summary) summary.innerHTML = pointSummaryHTML(person, records);

  if (list) {
    list.innerHTML = records.length
      ? records.map(recordHTML).join('')
      : `<div class="empty-records">
          <span class="empty-records__icon">${icon('camera')}</span>
          <strong>Nenhum ponto em ${MONTHS[reportView.month]}</strong>
          <p>Preencha os horários ao lado e anexe uma foto para começar o histórico.</p>
        </div>`;
  }

  if (count) {
    count.textContent = `${records.length} ${records.length === 1 ? 'registro' : 'registros'}`;
  }

  if (monthTag) monthTag.textContent = formatMonthYear(reportView.year, reportView.month);
}

function updateCalcPreview() {
  const preview = els.reportContent.querySelector('#calcPreview');
  if (!preview) return;

  const metrics = calculatePoint({ batidas: readBatidasFromForm() });

  if (metrics.status === 'ok' || metrics.status === 'open') {
    preview.classList.remove('is-muted');
    preview.innerHTML = `
      <div class="calc-head">
        <span>${icon('timer')} Cálculo automático</span>
        <span>${
          metrics.status === 'open'
            ? `Turno aberto desde ${esc(metrics.openFrom)}`
            : `${formatMinutes(metrics.presence)} de presença`
        }</span>
      </div>
      <div class="calc-flow">
        <div class="calc-item">
          <small>Presença</small>
          <strong>${formatMinutes(metrics.presence)}</strong>
        </div>
        <span class="calc-op" aria-hidden="true">−</span>
        <div class="calc-item">
          <small>Pausas</small>
          <strong>${formatMinutes(metrics.pause)}</strong>
        </div>
        <span class="calc-op" aria-hidden="true">=</span>
        <div class="calc-item calc-item--result">
          <small>Trabalhadas</small>
          <strong>${formatMinutes(metrics.worked)}</strong>
        </div>
      </div>
      <div class="calc-balance${summaryValueClass(metrics.balance)}">
        <span>Saldo do dia (base 8h)</span>
        <strong>${formatMinutes(metrics.balance, { signed: true })}</strong>
      </div>
    `;
    return;
  }

  preview.classList.add('is-muted');
  preview.innerHTML = `
    <div class="calc-head">
      <span>${icon('timer')} Cálculo automático</span>
      <span>${metrics.status === 'error' ? 'Revise os horários' : 'Aguardando horários'}</span>
    </div>
    <p class="calc-empty">${esc(metrics.message)}</p>
  `;
}

function renderReport() {
  const person = getPerson(reportView.id);
  if (!person) return;

  els.reportContent.innerHTML = reportSkeletonHTML(person);
  updateReportMonth();
  updateCalcPreview();
}

function scrollToPointForm(focus = false) {
  const form = els.reportContent.querySelector('#pointForm');
  if (!form) return;

  window.setTimeout(() => {
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (focus) {
      window.setTimeout(() => {
        const firstTime = form.querySelector('[data-batida="0"]');
        if (firstTime) firstTime.focus({ preventScroll: true });
      }, 320);
    }
  }, 60);
}

/* ---------- Controle dos overlays ---------- */

let photoBusy = false;

function syncScrollLock() {
  const hasOpenOverlay = Array.from(document.querySelectorAll('.overlay')).some(
    (overlay) => !overlay.hidden
  );
  document.body.classList.toggle('no-scroll', hasOpenOverlay);
}

function openOverlay(overlay, focusSelector = null) {
  if (!overlay) return;
  if (overlay.id !== 'logsOverlay') {
    audit('ui_panel_open', { panel: overlay.id || 'overlay' }, 'interface');
  }

  if (overlay.__closeTimer) {
    window.clearTimeout(overlay.__closeTimer);
    overlay.__closeTimer = null;
  }

  overlay.__lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  overlay.hidden = false;
  syncScrollLock();

  void overlay.getBoundingClientRect();
  overlay.classList.add('is-open');

  window.setTimeout(() => {
    if (!overlay.classList.contains('is-open')) return;
    const target = focusSelector ? overlay.querySelector(focusSelector) : null;
    if (target) target.focus({ preventScroll: true });
  }, 140);
}

function closeOverlay(overlay) {
  if (!overlay || overlay.hidden) return;
  if (overlay.id !== 'logsOverlay') {
    audit('ui_panel_close', { panel: overlay.id || 'overlay' }, 'interface');
  }

  overlay.classList.remove('is-open');
  syncScrollLock();

  if (overlay.__closeTimer) window.clearTimeout(overlay.__closeTimer);
  overlay.__closeTimer = window.setTimeout(() => {
    if (overlay.classList.contains('is-open')) return;
    overlay.hidden = true;
    overlay.__closeTimer = null;
    syncScrollLock();

    const lastFocus = overlay.__lastFocus;
    overlay.__lastFocus = null;
    if (lastFocus && document.contains(lastFocus) && typeof lastFocus.focus === 'function') {
      try {
        lastFocus.focus({ preventScroll: true });
      } catch (error) {
        /* elemento não está mais disponível */
      }
    }
  }, 230);
}

function askConfirm({ title, message, confirmLabel = 'Remover', onConfirm }) {
  els.confirmTitle.textContent = title;
  els.confirmMessage.textContent = message;
  els.confirmOk.textContent = confirmLabel;
  confirmCallback = typeof onConfirm === 'function' ? onConfirm : null;
  openOverlay(els.confirmOverlay, '#confirmCancel');
}

document.querySelectorAll('[data-close]').forEach((button) => {
  button.addEventListener('click', () => {
    if (button.dataset.close === 'person') closeOverlay(els.personOverlay);
    if (button.dataset.close === 'photo') closeOverlay(els.photoOverlay);
    if (button.dataset.close === 'cloud') closeOverlay(els.cloudOverlay);
    if (button.dataset.close === 'logs') closeOverlay(els.logsOverlay);
  });
});

[els.reportOverlay, els.personOverlay, els.photoOverlay, els.cloudOverlay, els.logsOverlay].forEach((overlay) => {
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) closeOverlay(overlay);
  });
});

els.confirmOverlay.addEventListener('click', (event) => {
  if (event.target !== els.confirmOverlay) return;
  confirmCallback = null;
  closeOverlay(els.confirmOverlay);
});

els.confirmCancel.addEventListener('click', () => {
  confirmCallback = null;
  closeOverlay(els.confirmOverlay);
});

els.confirmOk.addEventListener('click', () => {
  const callback = confirmCallback;
  confirmCallback = null;
  closeOverlay(els.confirmOverlay);
  if (callback) window.setTimeout(callback, 0);
});

document.addEventListener('keydown', (event) => {
  const openOverlays = Array.from(document.querySelectorAll('.overlay')).filter(
    (overlay) => !overlay.hidden
  );
  if (!openOverlays.length) return;
  const topOverlay = openOverlays[openOverlays.length - 1];

  if (event.key === 'Escape') {
    if (topOverlay === els.confirmOverlay) confirmCallback = null;
    closeOverlay(topOverlay);
    return;
  }

  if (event.key !== 'Tab') return;

  const focusable = Array.from(
    topOverlay.querySelectorAll(
      'a[href], button:not([disabled]), input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )
  ).filter((element) => element.getClientRects().length > 0);

  if (!focusable.length) return;

  const first = focusable[0];
  const last = focusable[focusable.length - 1];

  if (!topOverlay.contains(document.activeElement)) {
    event.preventDefault();
    first.focus();
    return;
  }

  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});

/* ---------- Relatório ---------- */

function openReport(personId) {
  const person = getPerson(personId);
  if (!person) return;

  const now = new Date();
  reportView = {
    id: person.id,
    year: now.getFullYear(),
    month: now.getMonth(),
  };

  editingPointId = null;
  pointDraft = { photo: null, photoName: null, batidas: null, pausas: null };

  renderReport();
  const modal = els.reportOverlay.querySelector('.report-modal');
  if (modal) modal.scrollTop = 0;
  openOverlay(els.reportOverlay, '[data-action="close-report"]');
}

function changeReportMonth(delta) {
  const target = new Date(reportView.year, reportView.month + delta, 1);
  reportView.year = target.getFullYear();
  reportView.month = target.getMonth();
  audit('ui_month_navigate', {
    year: reportView.year,
    month: reportView.month,
    delta,
  });
  updateReportMonth();

  const selector = delta < 0 ? '[data-action="prev-month"]' : '[data-action="next-month"]';
  const control = els.reportContent.querySelector(selector);
  if (control) control.focus({ preventScroll: true });
}

function goToCurrentMonth() {
  const now = new Date();
  reportView.year = now.getFullYear();
  reportView.month = now.getMonth();
  updateReportMonth();

  const control = els.reportContent.querySelector('[data-action="today"]');
  if (control) control.focus({ preventScroll: true });
}

function setCalendarDay(person, key, day) {
  person.calendar[key] = Object.assign({}, day, { at: nowIso() });
  delete state.tombstones.days[`${person.id}|${key}`];
}

function clearCalendarDay(person, key) {
  delete person.calendar[key];
  state.tombstones.days[`${person.id}|${key}`] = nowIso();
}

function clearAutoSubstitute(person, key) {
  if (!person) return;
  const day = normalizeCalendarDay(person.calendar[key]);
  if (day && day.autoSubstitute) {
    delete person.calendar[key];
    state.tombstones.days[`${person.id}|${key}`] = nowIso();
  }
}

function markVacationRange(person, start, end) {
  if (!person) return false;

  start = String(start || '');
  end = String(end || '');

  if (!isDateKey(start) || !isDateKey(end)) {
    toast('Informe uma data inicial e uma final válidas.', 'error', 3600);
    return false;
  }

  if (end < start) {
    toast('A data final não pode ser anterior à inicial.', 'error', 3600);
    return false;
  }

  const startDate = parseDateKey(start);
  const endDate = parseDateKey(end);
  const days = Math.round((endDate - startDate) / 86400000) + 1;

  if (days > 60) {
    toast('O período de férias deve ter no máximo 60 dias.', 'error', 3600);
    return false;
  }

  if ((person.points || []).some((point) => point.date >= start && point.date <= end)) {
    toast('Existem pontos neste período. Remova-os antes de marcar férias.', 'error', 3800);
    return false;
  }

  for (let index = 0; index < days; index += 1) {
    const date = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + index);
    const key = dateKey(date);
    const existing = normalizeCalendarDay(person.calendar[key]);
    if (existing && existing.status === 'substitution' && existing.substitute) {
      clearAutoSubstitute(getPerson(existing.substitute), key);
    }
    setCalendarDay(person, key, {
      status: 'vacation',
      abono: false,
      holiday: false,
      substitute: null,
      autoSubstitute: false,
    });
  }

  return true;
}

function markSubstitution(person, key, substituteId) {
  if (!person) return false;

  substituteId = String(substituteId || '');
  const target = getPerson(substituteId);

  if (!target || substituteId === person.id) {
    toast('Escolha um conferente válido.', 'error', 3600);
    return false;
  }

  const hasPoint = person.id === 'me' && (person.points || []).some((point) => point.date === key);
  if (hasPoint) {
    toast('Este dia tem registro de ponto. Remova o ponto para marcar substituição.', 'error', 3800);
    return false;
  }

  setCalendarDay(person, key, {
    status: 'substitution',
    substitute: substituteId,
    abono: false,
    holiday: false,
    autoSubstitute: false,
  });

  const substituteDay = normalizeCalendarDay(target.calendar[key]);
  const targetHasPoint = (target.points || []).some((point) => point.date === key);

  if (!targetHasPoint) {
    target.calendar[key] = {
      status: 'work',
      abono: false,
      holiday: Boolean(substituteDay && substituteDay.holiday),
      substitute: null,
      autoSubstitute: true,
      at: nowIso(),
    };
  }

  return true;
}

function applyCalendarMode(key, mode) {
  const person = getPerson(reportView.id);
  if (!person || !key) return;

  if (!canEdit()) {
    toast('Você tem permissão apenas de visualização.', 'info', 3200);
    return;
  }

  const hasPoint =
    person.id === 'me' && (person.points || []).some((point) => point.date === key);
  const current = normalizeCalendarDay(person.calendar[key]);
  const status = current ? current.status : null;
  const abono = current ? current.abono : false;
  const holiday = current ? current.holiday : false;

  if (mode === 'clear') {
    if (!current) {
      toast('Este dia já está sem marcação.', 'success', 2400);
      return;
    }
    if (current.status === 'substitution' && current.substitute) {
      clearAutoSubstitute(getPerson(current.substitute), key);
    }
    clearCalendarDay(person, key);
  } else if (mode === 'holiday') {
    if (status === 'vacation' || status === 'substitution') {
      toast('Remova a férias ou a substituição para marcar um feriado/DSR.', 'error', 3600);
      return;
    }
    const nextHoliday = !holiday;
    if (!nextHoliday && !status && !hasPoint) {
      clearCalendarDay(person, key);
    } else {
      setCalendarDay(person, key, {
        status: status || (hasPoint ? 'work' : 'off'),
        abono,
        holiday: nextHoliday,
        substitute: current ? current.substitute : null,
        autoSubstitute: Boolean(current && current.autoSubstitute),
      });
    }
  } else if (mode === 'vacation') {
    if (hasPoint) {
      toast('Este dia tem registro de ponto. Remova o ponto para marcar férias.', 'error', 3800);
      return;
    }
    if (status === 'substitution' && current.substitute) {
      clearAutoSubstitute(getPerson(current.substitute), key);
    }
    if (status === 'vacation' && !current.substitute) {
      clearCalendarDay(person, key);
    } else {
      setCalendarDay(person, key, {
        status: 'vacation',
        abono: false,
        holiday: false,
        substitute: null,
        autoSubstitute: false,
      });
    }
  } else if (mode === 'substitution') {
    if (person.id === 'me') {
      if (hasPoint) {
        toast('Este dia tem registro de ponto. Remova o ponto para marcar férias.', 'error', 3800);
        return;
      }
      if (status === 'vacation' && !current.substitute) {
        clearCalendarDay(person, key);
      } else {
        setCalendarDay(person, key, {
          status: 'vacation',
          abono: false,
          holiday: false,
          substitute: null,
          autoSubstitute: false,
        });
      }
    } else {
      const select = els.reportContent.querySelector('#substituteSelect');
      const substituteId = select ? String(select.value || '') : '';
      if (!substituteId) {
        toast('Escolha a pessoa que vai substituir.', 'error', 3200);
        return;
      }
      if (!markSubstitution(person, key, substituteId)) return;
      persist();
      updateReportMonth();
      renderCards();
      const button = els.reportContent.querySelector(`.cal-day[data-day="${key}"]`);
      if (button) button.focus({ preventScroll: true });
      toast(`Substituição marcada: ${person.name} cedeu a ${getPerson(substituteId).name}.`, 'success', 3800);
      return;
    }
  } else if (mode === 'work') {
    if (hasPoint) {
      toast('Este dia tem registro de ponto. Remova o ponto para marcar folga.', 'error', 3400);
      return;
    }
    if (status === 'substitution' && current.substitute) {
      clearAutoSubstitute(getPerson(current.substitute), key);
    }
    const alreadyWork = status === 'work' && !holiday && !abono;
    if (alreadyWork) clearCalendarDay(person, key);
    else setCalendarDay(person, key, { status: 'work', abono: false, holiday });
  } else if (mode === 'off') {
    if (hasPoint) {
      toast('Este dia tem registro de ponto. Remova o ponto para marcar folga.', 'error', 3400);
      return;
    }
    if (status === 'substitution' && current.substitute) {
      clearAutoSubstitute(getPerson(current.substitute), key);
    }
    const alreadyOff = status === 'off' && !abono && !holiday;
    if (alreadyOff) clearCalendarDay(person, key);
    else setCalendarDay(person, key, { status: 'off', abono: false, holiday });
  } else if (mode === 'abono') {
    if (hasPoint) {
      toast('Este dia tem registro de ponto. Remova o ponto para marcar abono.', 'error', 3400);
      return;
    }
    if (status === 'substitution' && current.substitute) {
      clearAutoSubstitute(getPerson(current.substitute), key);
    }
    const alreadyAbono = status === 'off' && abono;
    if (alreadyAbono) clearCalendarDay(person, key);
    else setCalendarDay(person, key, { status: 'off', abono: true, holiday });
  }

  persist();
  audit('calendar_changed', {
    personId: person.id,
    person: person.name,
    day: key,
    mode,
  });
  updateReportMonth();
  renderCards();

  const button = els.reportContent.querySelector(`.cal-day[data-day="${key}"]`);
  if (button) button.focus({ preventScroll: true });
}

function applyVacationRange() {
  const person = getPerson(reportView.id);
  if (!person) return;

  if (!canEdit()) {
    toast('Você tem permissão apenas de visualização.', 'info', 3200);
    return;
  }

  const start = els.reportContent.querySelector('#vacationStart');
  const end = els.reportContent.querySelector('#vacationEnd');
  if (!start || !end) return;

  if (!markVacationRange(person, start.value, end.value)) return;

  persist();
  audit('vacation_range', {
    personId: person.id,
    person: person.name,
    start: start.value,
    end: end.value,
  });
  updateReportMonth();
  renderCards();
  toast(`Férias marcadas de ${formatDateShort(start.value)} a ${formatDateShort(end.value)}.`, 'success', 3800);
}

function applySubstitutionFromForm() {
  const person = getPerson(reportView.id);
  if (!person) return;

  if (!canEdit()) {
    toast('Você tem permissão apenas de visualização.', 'info', 3200);
    return;
  }

  const select = els.reportContent.querySelector('#substituteSelect');
  const dateInput = els.reportContent.querySelector('#substituteDate');
  if (!select || !dateInput) return;

  if (!markSubstitution(person, dateInput.value, select.value)) return;

  persist();
  audit('substitution_created', {
    personId: person.id,
    person: person.name,
    date: dateInput.value,
    substitute: select.value,
  });
  updateReportMonth();
  renderCards();
  toast(`Substituição marcada para ${formatDateShort(dateInput.value)}.`, 'success', 3800);
}

function beginPointEdit(pointId) {
  const record = (state.me.points || []).find((point) => point.id === pointId);
  if (!record) return;

  editingPointId = record.id;
  pointDraft = {
    photo: getPointPhoto(record),
    photoName: record.photoName || null,
    batidas: normalizeBatidas(record.batidas),
    pausas: normalizePauseList(record.pausas),
  };

  const recordDate = parseDateKey(record.date);
  reportView.year = recordDate.getFullYear();
  reportView.month = recordDate.getMonth();

  renderReport();
  expandPointDetails();
  scrollToPointForm(true);
}

function expandPointDetails() {
  if (!els.reportContent) return;
  Array.from(els.reportContent.querySelectorAll('#pointForm details')).forEach((block) => {
    const text = block.textContent || '';
    if (/pausas e almoço/i.test(text) && (pointDraft.pausas || []).length) block.open = true;
    if (/comprovante/i.test(text) && pointDraft.photo) block.open = true;
  });
}

function cancelPointEdit() {
  editingPointId = null;
  pointDraft = { photo: null, photoName: null, batidas: null, pausas: null };
  renderReport();
  scrollToPointForm(false);
}

function showPointError(message) {
  const error = els.reportContent.querySelector('#pointError');
  if (!error) return;
  const text = error.querySelector('span');
  if (text) text.textContent = message;
  else error.textContent = message;
  error.hidden = false;
}

function hidePointError() {
  const error = els.reportContent.querySelector('#pointError');
  if (error) error.hidden = true;
}

async function savePoint() {
  const form = els.reportContent.querySelector('#pointForm');
  if (!form) return;

  if (!requireEdit('salvar registros de ponto')) return;

  if (photoBusy) {
    showPointError('Aguarde o processamento da foto terminar.');
    return;
  }

  const data = new FormData(form);
  const date = String(data.get('date') || '');

  if (!isDateKey(date) || Number.isNaN(parseDateKey(date).getTime())) {
    showPointError('Escolha uma data válida para o registro.');
    return;
  }

  const batidas = readBatidasFromForm().filter(Boolean);
  const pausas = readPausasFromForm();

  if (!batidas.length) {
    showPointError('Preencha pelo menos o horário de entrada.');
    return;
  }

  if (batidas.length > MAX_BATIDAS) {
    showPointError(`Use no máximo ${MAX_BATIDAS} batidas por dia.`);
    return;
  }

  const metrics = calculatePoint({ batidas, pausas });
  if (metrics.status === 'error' || metrics.status === 'incomplete') {
    showPointError(metrics.message);
    return;
  }

  const person = state.me;
  const duplicate = person.points.find(
    (point) => point.date === date && point.id !== editingPointId
  );
  if (duplicate) {
    showPointError(
      `Já existe um registro em ${formatDateShort(date)}. Edite ou remova o registro existente.`
    );
    return;
  }

  const wasEditing = Boolean(editingPointId);
  const hadPhoto = Boolean(pointDraft.photo);
  const descricao = String(data.get('descricao') || '').trim().slice(0, 240);

  const record = {
    id: editingPointId || uid(),
    date,
    batidas,
    pausas,
    descricao,
    hasPhoto: hadPhoto,
    updatedAt: nowIso(),
  };

  if (hadPhoto) {
    await savePointPhoto(record.id, pointDraft.photo, pointDraft.photoName);
  } else if (wasEditing) {
    await deletePointPhoto(record.id);
  }

  if (wasEditing) {
    person.points = person.points.map((point) => (point.id === record.id ? record : point));
  } else {
    person.points.unshift(record);
    if (person.points.length > 2000) person.points = person.points.slice(0, 2000);
  }

  // O ponto passa a ser a fonte de verdade do dia — o selo de feriado/DSR
  // permanece. Se o dia era uma substituição, remove o efeito no substituto.
  const existingDay = normalizeCalendarDay(person.calendar[date]);
  if (existingDay && existingDay.status === 'substitution' && existingDay.substitute) {
    const substitute = getPerson(existingDay.substitute);
    const substituteDay = substitute && normalizeCalendarDay(substitute.calendar[date]);
    if (
      substituteDay &&
      substituteDay.autoSubstitute &&
      !(substitute.points || []).some((point) => point.date === date)
    ) {
      delete substitute.calendar[date];
    }
  }

  person.calendar[date] = {
    status: 'work',
    abono: false,
    holiday: Boolean(existingDay && existingDay.holiday),
    substitute: null,
    autoSubstitute: false,
    at: nowIso(),
  };
  delete state.tombstones.days[`${person.id}|${date}`];

  const monthDate = parseDateKey(date);
  reportView.year = monthDate.getFullYear();
  reportView.month = monthDate.getMonth();

  editingPointId = null;
  pointDraft = { photo: null, photoName: null, batidas: null, pausas: null };

  const saved = persist();
  renderCards();
  renderReport();

  if (saved) {
    audit(wasEditing ? 'point_updated' : 'point_created', {
      id: record.id,
      date,
      editing: wasEditing,
      batidas: batidas.length,
      pausas: pausas.length,
      hasPhoto: hadPhoto,
    });
    toast(wasEditing ? 'Registro de ponto atualizado.' : 'Ponto registrado com sucesso.');
  }
}

function deletePoint(pointId) {
  const record = (state.me.points || []).find((point) => point.id === pointId);
  if (!record) return;

  askConfirm({
    title: 'Remover este ponto?',
    message: `O registro de ${formatDateShort(
      record.date
    )}${getPointPhoto(record) ? ' e a foto anexada' : ''} será removido definitivamente.`,
    confirmLabel: 'Remover ponto',
    onConfirm: async () => {
      const hadPhoto = Boolean(getPointPhoto(pointId));
      await deletePointPhoto(pointId);
      const removed = (state.me.points || []).find((point) => point.id === pointId);
      state.me.points = state.me.points.filter((point) => point.id !== pointId);
      state.tombstones.points[pointId] = nowIso();

      if (removed) {
        const day = normalizeCalendarDay(state.me.calendar[removed.date]);
        if (day && day.status === 'work' && !day.holiday) {
          clearCalendarDay(state.me, removed.date);
        } else if (day && day.holiday) {
          setCalendarDay(state.me, removed.date, { status: 'off', abono: false, holiday: true });
        }
      }

      if (editingPointId === pointId) {
        editingPointId = null;
        pointDraft = { photo: null, photoName: null, batidas: null, pausas: null };
      }

      persist();
      audit('point_deleted', {
        id: pointId,
        date: removed?.date || null,
        hasPhoto: hadPhoto,
      });
      renderCards();

      if (!els.reportOverlay.hidden) {
        const modal = els.reportOverlay.querySelector('.report-modal');
        const scroll = modal ? modal.scrollTop : 0;
        renderReport();
        if (modal) modal.scrollTop = scroll;
      }

      toast('Registro de ponto removido.');
    },
  });
}

function openPointPhoto(pointId) {
  const record = (state.me.points || []).find((point) => point.id === pointId);
  const data = getPointPhoto(record) || (record && record.photo);
  if (!record || !data) return;

  const metrics = calculatePoint(record);
  const workedLabel = metrics.status === 'ok' ? formatMinutes(metrics.worked) : '—';

  els.photoTitle.textContent = `Ponto de ${formatDateShort(record.date)}`;
  els.photoImg.src = data;
  els.photoImg.alt = `Comprovante do ponto de ${formatDateShort(record.date)}`;
  const timesLabel = (record.batidas || []).filter(Boolean).join(' → ') || '—';
  els.photoMeta.innerHTML = `
    <strong>${esc(formatDateLong(record.date))}</strong>
    <span>${esc(timesLabel)}</span>
    <span>${workedLabel} trabalhadas</span>
  `;
  els.photoDesc.textContent = record.descricao || '';
  els.photoDesc.hidden = !record.descricao;
  els.photoDownload.href = data;
  els.photoDownload.download = `ponto-${record.date}.jpg`;

  openOverlay(els.photoOverlay, '[data-close="photo"]');
}

function handleReportClick(event) {
  const trigger = event.target.closest('[data-action]');
  if (!trigger) return;
  const action = trigger.dataset.action;

  if (action === 'close-report') {
    closeOverlay(els.reportOverlay);
    return;
  }

  if (action === 'prev-month') {
    changeReportMonth(-1);
    return;
  }

  if (action === 'next-month') {
    changeReportMonth(1);
    return;
  }

  if (action === 'today') {
    goToCurrentMonth();
    return;
  }

  if (action === 'cal-mode') {
    calendarMode = trigger.dataset.mode || 'work';
    audit('ui_calendar_mode', {
      mode: calendarMode,
      person: reportView.id,
    });
    updateReportMonth();
    const control = els.reportContent.querySelector(
      `[data-action="cal-mode"][data-mode="${calendarMode}"]`
    );
    if (control) control.focus({ preventScroll: true });
    return;
  }

  if (action === 'apply-vacation') {
    applyVacationRange();
    return;
  }

  if (action === 'apply-substitution') {
    applySubstitutionFromForm();
    return;
  }

  if (action === 'cal-day') {
    applyCalendarMode(trigger.dataset.day, calendarMode);
    return;
  }

  if (action === 'edit-person') {
    openPersonModal(reportView.id);
    return;
  }

  if (action === 'edit-point') {
    beginPointEdit(trigger.dataset.id);
    return;
  }

  if (action === 'delete-point') {
    deletePoint(trigger.dataset.id);
    return;
  }

  if (action === 'cancel-edit-point') {
    cancelPointEdit();
    return;
  }

  if (action === 'view-photo') {
    openPointPhoto(trigger.dataset.id);
    return;
  }

  if (action === 'add-session') {
    addSession();
    return;
  }

  if (action === 'remove-session') {
    removeSession(Number(trigger.dataset.pair));
    return;
  }

  if (action === 'stamp-start') {
    stampField('start');
    return;
  }

  if (action === 'stamp-end') {
    stampField('end');
    return;
  }

  if (action === 'stamp-now') {
    stampNow();
    return;
  }

  if (action === 'repeat-last') {
    repeatLastDay();
    return;
  }

  if (action === 'export-csv') {
    exportCSV();
    return;
  }

  if (action === 'pick-photo') {
    const input = els.reportContent.querySelector('#pointPhoto');
    if (input) input.click();
    return;
  }

  if (action === 'remove-photo') {
    pointDraft = Object.assign({}, pointDraft, { photo: null, photoName: null });
    paintPhotoField();
  }
}

/* ---------- Foto do ponto ---------- */

function compressImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
    reader.onload = () => {
      const image = new Image();

      image.onerror = () => reject(new Error('Formato de imagem não suportado.'));
      image.onload = () => {
        try {
          const maxSide = 720;
          const width = image.naturalWidth || image.width;
          const height = image.naturalHeight || image.height;
          if (!width || !height) throw new Error('Imagem vazia.');

          const ratio = Math.min(1, maxSide / Math.max(width, height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(width * ratio));
          canvas.height = Math.max(1, Math.round(height * ratio));

          const context = canvas.getContext('2d');
          if (!context) throw new Error('Canvas indisponível.');

          context.fillStyle = '#071611';
          context.fillRect(0, 0, canvas.width, canvas.height);
          context.drawImage(image, 0, 0, canvas.width, canvas.height);

          let quality = 0.72;
          let dataUrl = canvas.toDataURL('image/jpeg', quality);

          while (dataUrl.length > 160000 && quality > 0.38) {
            quality = Math.round((quality - 0.08) * 100) / 100;
            dataUrl = canvas.toDataURL('image/jpeg', quality);
          }

          resolve(dataUrl);
        } catch (error) {
          reject(error);
        }
      };

      image.src = String(reader.result || '');
    };

    reader.readAsDataURL(file);
  });
}

async function handlePhotoFile(file) {
  if (!file) return;

  if (file.type && !file.type.startsWith('image/')) {
    toast('Escolha um arquivo de imagem para o comprovante.', 'error');
    return;
  }

  if (file.size > 15 * 1024 * 1024) {
    toast('A foto é muito grande. Use uma imagem de até 15 MB.', 'error');
    return;
  }

  photoBusy = true;

  try {
    const dataUrl = await compressImage(file);
    pointDraft = {
      photo: dataUrl,
      photoName: String(file.name || 'comprovante.jpg').slice(0, 100),
      batidas: readBatidasFromForm(),
    };
    paintPhotoField();
    hidePointError();
  } catch (error) {
    toast(error.message || 'Não foi possível processar a foto.', 'error');
  } finally {
    photoBusy = false;
  }
}

/* ---------- Cadastro e edição de personagens ---------- */

function updateFormAvatar() {
  const name = els.personName.value.trim() || 'Novo conferente';
  const [toneA, toneB] = avatarTone(name);
  els.formAvatar.textContent = initials(name);
  els.formAvatar.style.setProperty('--av-a', toneA);
  els.formAvatar.style.setProperty('--av-b', toneB);
}

function showPersonError(message) {
  els.personError.hidden = false;
  els.personError.innerHTML = `${icon('alert')}<span></span>`;
  const text = els.personError.querySelector('span');
  if (text) text.textContent = message;
}

function openPersonModal(personId = null) {
  if (!canEdit()) {
    toast('Você tem permissão apenas de visualização.', 'info', 3200);
    return;
  }

  const person = personId ? getPerson(personId) : null;
  if (personId && !person) return;

  editingPersonId = person ? person.id : null;
  const isEditing = Boolean(person);

  els.personModalTitle.textContent = isEditing
    ? person.id === 'me'
      ? 'Editar seu perfil'
      : 'Editar conferente'
    : 'Novo conferente';
  els.personModalEyebrow.textContent = isEditing ? 'Ajustar card' : 'Adicionar à equipe';
  els.personName.value = person ? person.name : '';
  els.personCargo.value = person ? person.cargo : 'Conferente';
  els.personTurno.value = person ? person.turno : 'Manhã · 06:00 – 14:00';
  els.personError.hidden = true;
  els.personError.textContent = '';
  els.personDanger.hidden = !person || person.id === 'me';
  els.personSubmit.innerHTML = `${icon('check')} ${
    isEditing ? 'Salvar alterações' : 'Criar card'
  }`;

  updateFormAvatar();
  openOverlay(els.personOverlay, '#personName');
}

function handlePersonSubmit(event) {
  event.preventDefault();

  if (!requireEdit('editar conferentes')) return;

  const name = els.personName.value.trim().replace(/\s+/g, ' ');
  const cargo = els.personCargo.value.trim().replace(/\s+/g, ' ');
  const turno = els.personTurno.value.trim().replace(/\s+/g, ' ');

  if (name.length < 2) {
    showPersonError('Informe um nome com pelo menos 2 caracteres.');
    els.personName.focus();
    return;
  }
  if (!cargo) {
    showPersonError('Informe o cargo do conferente.');
    els.personCargo.focus();
    return;
  }
  if (!turno) {
    showPersonError('Informe o turno de trabalho.');
    els.personTurno.focus();
    return;
  }

  const existing = editingPersonId ? getPerson(editingPersonId) : null;
  let targetId;

  if (existing) {
    existing.name = name.slice(0, 48);
    existing.cargo = cargo.slice(0, 40);
    existing.turno = turno.slice(0, 60);
    existing.updatedAt = nowIso();
    targetId = existing.id;
  } else {
    const newPerson = {
      id: uid(),
      name: name.slice(0, 48),
      cargo: cargo.slice(0, 40),
      turno: turno.slice(0, 60),
      calendar: {},
      points: [],
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    state.people.push(newPerson);
    targetId = newPerson.id;
  }

  const saved = persist();
  if (saved) {
    audit(existing ? 'person_updated' : 'person_created', {
      id: targetId,
      name,
      cargo,
      turno,
    });
  }
  renderCards();

  const reportNeedsRefresh = !els.reportOverlay.hidden && reportView.id === targetId;
  closeOverlay(els.personOverlay);

  if (reportNeedsRefresh) {
    const modal = els.reportOverlay.querySelector('.report-modal');
    const scroll = modal ? modal.scrollTop : 0;
    renderReport();
    if (modal) modal.scrollTop = scroll;
  }

  editingPersonId = null;

  if (saved) {
    toast(existing ? 'Dados do card atualizados.' : 'Novo conferente adicionado à equipe.');
  }
}

els.personForm.addEventListener('submit', handlePersonSubmit);

els.personName.addEventListener('input', updateFormAvatar);

[els.personName, els.personCargo, els.personTurno].forEach((input) => {
  input.addEventListener('input', () => {
    els.personError.hidden = true;
  });
});

els.deletePerson.addEventListener('click', () => {
  if (!requireEdit('remover conferente')) return;
  const person = getPerson(editingPersonId);
  if (!person || person.id === 'me') return;

  askConfirm({
    title: 'Remover conferente?',
    message: `O card de ${person.name} e todas as marcações do calendário serão apagados deste painel.`,
    confirmLabel: 'Remover conferente',
    onConfirm: () => {
      state.people = state.people.filter((item) => item.id !== person.id);
      state.tombstones.people[person.id] = nowIso();
      persist();
      audit('person_deleted', { id: person.id, name: person.name });
      renderCards();

      if (reportView.id === person.id) {
        closeOverlay(els.reportOverlay);
        reportView.id = null;
      }

      editingPersonId = null;
      closeOverlay(els.personOverlay);
      toast('Conferente removido da equipe.');
    },
  });
});

/* ---------- Eventos do relatório ---------- */

els.reportContent.addEventListener('click', handleReportClick);

els.reportContent.addEventListener('submit', (event) => {
  if (event.target.id !== 'pointForm') return;
  event.preventDefault();
  savePoint();
});

els.reportContent.addEventListener('input', (event) => {
  if (!event.target.closest('#pointForm')) return;
  updateCalcPreview();
  hidePointError();
});

els.reportContent.addEventListener('change', (event) => {
  if (event.target.id !== 'pointPhoto') return;
  const file = event.target.files && event.target.files[0];
  event.target.value = '';
  if (file) handlePhotoFile(file);
});

['dragenter', 'dragover'].forEach((type) => {
  els.reportContent.addEventListener(type, (event) => {
    if (!event.target.closest('#photoField')) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    const zone = els.reportContent.querySelector('#photoField');
    if (zone) zone.classList.add('is-dragover');
  });
});

els.reportContent.addEventListener('dragleave', (event) => {
  const zone = event.target.closest('#photoField');
  if (!zone || zone.contains(event.relatedTarget)) return;
  zone.classList.remove('is-dragover');
});

els.reportContent.addEventListener('drop', (event) => {
  const zone = event.target.closest('#photoField');
  if (!zone) return;
  event.preventDefault();
  zone.classList.remove('is-dragover');
  const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
  if (file) handlePhotoFile(file);
});

/* ---------- Cliques nos cards ---------- */

els.meCard.addEventListener('click', (event) => {
  if (event.target.closest('[data-edit-person]')) {
    event.stopPropagation();
    openPersonModal('me');
    return;
  }
  openReport('me');
});

els.meCard.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  if (event.target !== els.meCard) return;
  event.preventDefault();
  openReport('me');
});

els.teamGrid.addEventListener('click', (event) => {
  const editButton = event.target.closest('[data-edit-person]');
  if (editButton) {
    openPersonModal(editButton.dataset.editPerson);
    return;
  }

  if (event.target.closest('[data-add-person]')) {
    openPersonModal(null);
    return;
  }

  const card = event.target.closest('[data-open-person]');
  if (card) openReport(card.dataset.openPerson);
});

els.teamGrid.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  const card = event.target.closest('[data-open-person]');
  if (!card || event.target !== card) return;
  event.preventDefault();
  openReport(card.dataset.openPerson);
});

/* ---------- Nuvem: estado, mescla e envio ---------- */

function isOnline() {
  return navigator.onLine !== false;
}

function storageNote() {
  if (!cloud || !cloud.isConfigured()) {
    return 'Salvo somente neste aparelho. Configure o banco para sincronizar.';
  }
  if (!sync.ready) return 'Salvo neste aparelho. Entre na conta para sincronizar com o banco.';
  return 'Salvo neste aparelho e sincronizado com o banco de dados.';
}

function cloudStatusLabel() {
  if (!cloud || !cloud.isConfigured()) return { text: 'Local', state: 'local' };
  if (!cloud.isSignedIn()) return { text: 'Entrar no banco', state: 'out' };
  if (!isOnline()) return { text: 'Offline · salvo aqui', state: 'offline' };
  if (sync.busy) return { text: 'Sincronizando…', state: 'busy' };
  if (hasPending()) return { text: 'Aguardando envio', state: 'pending' };
  return { text: 'Nuvem', state: 'ok' };
}

function showCloudNotice(message) {
  if (!els.cloudNotice) return;
  els.cloudNotice.textContent = message || '';
  els.cloudNotice.hidden = !message;
}

function hideCloudNotice() {
  if (!els.cloudNotice) return;
  els.cloudNotice.hidden = true;
  els.cloudNotice.textContent = '';
}

function membersAreAdmin() {
  return Boolean(currentProfile && currentProfile.role === 'admin');
}

function renderMembersList(profiles) {
  if (!els.membersList) return;

  const meId = cloud && cloud.isSignedIn() && cloud.getUser() ? cloud.getUser().id : null;

  els.membersList.innerHTML = (profiles || [])
    .map((profile) => {
      const isMe = profile.id === meId;
      const confirmed = Boolean(profile.email_confirmed_at);
      const email = profile.email || 'Sem e-mail';

      const displayName = profile.display_name || email;
        const secondaryEmail =
          profile.display_name && profile.display_name !== email ? email : '';

        return `<div class="member-row${isMe ? ' is-me' : ''}">
        <div class="member-row__info">
          <strong>${esc(displayName)}${
            isMe ? ' <span class="tag tag--sm">você</span>' : ''
          }</strong>
          <span>${
            secondaryEmail ? `${esc(secondaryEmail)} · ` : ''
          }${confirmed ? 'E-mail confirmado' : 'Aguardando confirmação de e-mail'} · entrou em ${formatDateShort(
            profile.created_at
          )}</span>
        </div>
        <div class="member-row__actions">
          <select
            class="role-select"
            data-member-role="${esc(profile.id)}"
            aria-label="Cargo de ${esc(email)}"
          >${roleOptions(profile.role)}</select>
          ${
            confirmed
              ? ''
              : `<button
            type="button"
            class="btn btn--ghost btn--xs"
            data-resend-confirmation="${esc(profile.id)}"
            data-resend-email="${esc(profile.email || '')}"
          >Reenviar e-mail</button>`
          }
        </div>
      </div>`;
    })
    .join('');
}

async function renderMembers(force = false) {
  if (!els.membersBox) return;

  const configured = Boolean(cloud && cloud.isConfigured());
  const signed = Boolean(cloud && cloud.isSignedIn());
  const admin = membersAreAdmin();

  els.membersBox.hidden = !configured || !signed || !admin;
  if (!admin || !configured || !signed) return;

  if (!force && membersLoaded) return;
  membersLoaded = true;

  if (!els.membersList) return;

  try {
    const profiles = await cloud.listProfiles();
    renderMembersList(profiles);
  } catch (error) {
    els.membersList.innerHTML = `<p class="form-error">${esc(
      error.message || 'Não foi possível carregar os membros.'
    )}</p>`;
    membersLoaded = false;
  }
}

if (els.membersList && !els.membersList.__delegation) {
  els.membersList.__delegation = true;

  els.membersList.addEventListener('change', async (event) => {
    const select = event.target.closest('[data-member-role]');
    if (!select || !cloud) return;

    const id = select.dataset.memberRole;
    const role = select.value;
    select.disabled = true;

    try {
      await cloud.setMemberRole(id, role);
      const profile = await refreshProfile();
      if (profile) applyProfile(profile);
      renderMembers(true);
      toast('Cargo atualizado.');
    } catch (error) {
      select.disabled = false;
      showCloudError(error.message || 'Não foi possível alterar o cargo.');
    }
  });

  els.membersList.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-resend-confirmation]');
    if (!button || !cloud) return;

    button.disabled = true;
    try {
      await cloud.resendConfirmation(button.dataset.resendEmail || '');
      toast('Solicite um novo e-mail de confirmação para o membro.', 'success');
    } catch (error) {
      toast(error.message || 'Não foi possível reenviar o e-mail.', 'error');
    } finally {
      button.disabled = false;
    }
  });
}

if (els.membersRefresh) {
  els.membersRefresh.addEventListener('click', () => renderMembers(true));
}

function renderCloudUI() {
  const info = cloudStatusLabel();

  if (els.cloudChipText) els.cloudChipText.textContent = info.text;
  if (els.cloudChip) {
    els.cloudChip.dataset.state = info.state;
    els.cloudChip.title = info.text;
  }
  if (!els.cloudState) return;

  const configured = Boolean(cloud && cloud.isConfigured());
  const signed = Boolean(cloud && cloud.isSignedIn());
  const user = signed ? cloud.getUser() : null;
  const last = cloud ? cloud.getLastSyncAt() : null;

  els.cloudState.className = `cloud-state is-${info.state}`;
  els.cloudState.innerHTML = `
    <strong>${esc(info.text)}</strong>
    <span>${
      configured
        ? signed
          ? 'Os dados são lidos do banco ao abrir o app e enviados a cada mudança.'
          : 'Entre com a conta do seu projeto Supabase para ativar o banco.'
        : 'O banco ainda não está ligado. Veja o README para configurar o Supabase.'
    }</span>
  `;

  if (els.cloudAuthBox) els.cloudAuthBox.hidden = !configured || signed;
  if (els.cloudSessionBox) els.cloudSessionBox.hidden = !configured || !signed;
  if (els.cloudUser) els.cloudUser.textContent = user ? user.email || user.id : '—';
  if (els.cloudLastSync) {
    els.cloudLastSync.textContent = last
      ? `${formatDateShort(last.slice(0, 10))} às ${new Date(last).toLocaleTimeString('pt-BR', {
          hour: '2-digit',
          minute: '2-digit',
        })}`
      : 'Ainda não sincronizou';
  }
  if (els.cloudSyncNow) els.cloudSyncNow.disabled = !signed || sync.busy;

  if (els.pendingNotice) {
    const role = signed && currentProfile ? currentProfile.role : null;
    const messages = {
      viewer:
        'Sua conta tem permissão de leitura. Peça ao administrador para liberar a edição.',
      editor: 'Sua conta pode criar e editar registros.',
      admin: 'Sua conta é administradora e pode gerenciar membros e cargos.',
      pending: 'Sua conta aguarda aprovação do administrador.',
    };
    els.pendingNotice.hidden = !role;
    if (messages[role]) els.pendingNotice.textContent = messages[role];
  }

  if (els.logsButton) {
    els.logsButton.hidden = !(currentProfile && currentProfile.role === 'admin');
  }
  if (els.logsOverlay && currentProfile?.role !== 'admin') {
    closeOverlay(els.logsOverlay);
  }

  if (els.membersBox && membersAreAdmin()) renderMembers();
}

const LOG_ACTION_LABELS = {
  login: 'Login',
  account_created: 'Criação de conta',
  point_created: 'Ponto criado',
  point_updated: 'Ponto editado',
  point_deleted: 'Ponto removido',
  punch_added: 'Batida rápida',
  person_created: 'Conferente criado',
  person_updated: 'Conferente editado',
  person_deleted: 'Conferente removido',
  calendar_changed: 'Calendário alterado',
  vacation_range: 'Férias marcadas',
  substitution_created: 'Substituição marcada',
  export_json: 'Exportação JSON',
  export_csv: 'Exportação CSV',
  data_imported: 'Backup importado',
  ui_click: 'Clique na interface',
  ui_change: 'Alteração na interface',
  ui_panel_open: 'Painel aberto',
  ui_panel_close: 'Painel fechado',
  ui_month_navigate: 'Navegação de mês',
  ui_calendar_mode: 'Modo do calendário',
};

const LOG_CATEGORY_LABELS = {
  auth: 'Login/conta',
  jornada: 'Jornada',
  interface: 'Interface',
  admin: 'Administração',
  sistema: 'Sistema',
  app: 'App',
};

function logActionLabel(action) {
  return LOG_ACTION_LABELS[action] || action || 'Evento';
}

function logCategoryLabel(category) {
  return LOG_CATEGORY_LABELS[category] || category || 'App';
}

function logTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

function filteredLogs() {
  const query = String(els.logsFilter?.value || '').trim().toLowerCase();
  if (!query) return logsRows;
  return logsRows.filter((row) => {
    const details = row.details && typeof row.details === 'object' ? JSON.stringify(row.details) : '';
    const haystack = `${logActionLabel(row.action)} ${row.user_email || ''} ${row.category || ''} ${details}`.toLowerCase();
    return haystack.includes(query);
  });
}

function logSummary(row, details) {
  const action = row.action || '';
  if (action === 'login' || action === 'account_created') {
    return details.user_email || row.user_email || 'Conta';
  }
  if (action === 'point_created' || action === 'point_updated' || action === 'point_deleted') {
    const verb = action === 'point_deleted' ? 'removido' : details.editing ? 'editado' : 'criado';
    return `${details.date || 'data desconhecida'} · ${verb}${details.hasPhoto ? ' · com foto' : ''}`;
  }
  if (action === 'punch_added') {
    return `${details.date || ''} · ${details.time || ''}${details.created ? ' · nova batida' : ' · batida adicionada'}`;
  }
  if (action === 'person_created' || action === 'person_updated' || action === 'person_deleted') {
    return details.name || 'Conferente';
  }
  if (action === 'calendar_changed') {
    return `${details.day || ''} · ${details.mode || 'alteração'} · ${details.person || ''}`;
  }
  if (action === 'vacation_range') return `${details.start || ''} a ${details.end || ''}`;
  if (action === 'substitution_created') return `${details.date || ''} · ${details.person || ''}`;
  if (action === 'export_json' || action === 'export_csv') return details.format || 'exportação';
  if (action === 'data_imported') return 'Backup importado e mesclado';
  if (action === 'ui_click' || action === 'ui_change') return details.label || 'Interface';
  if (action === 'ui_panel_open' || action === 'ui_panel_close') return details.panel || 'Painel';
  if (action === 'ui_month_navigate') {
    return `${details.year || ''}/${String(details.month || '').padStart(2, '0')}`;
  }
  if (action === 'ui_calendar_mode') return `Modo ${details.mode || ''}`;
  const keys = Object.keys(details);
  if (!keys.length) return 'Sem detalhes';
  return JSON.stringify(details);
}

function logRowHTML(row) {
  const details = row.details && typeof row.details === 'object' ? row.details : {};
  const summary = logSummary(row, details);
  const safeSummary = summary.length > 240 ? `${summary.slice(0, 237)}...` : summary;
  const user = row.user_email || (row.user_id ? String(row.user_id).slice(0, 10) : 'Sistema');

  return `<article class="log-row">
    <div class="log-row__top">
      <span class="log-row__time">${esc(logTime(row.created_at))}</span>
      <span class="log-row__action">${esc(logActionLabel(row.action))}</span>
      <span class="log-row__user" title="${esc(row.user_email || row.user_id || 'Sistema')}">${esc(user)}</span>
      <span class="log-row__cat">${esc(logCategoryLabel(row.category))}</span>
    </div>
    <div class="log-row__summary">${esc(safeSummary)}</div>
    <details class="log-row__raw"><summary>Detalhes</summary><pre>${esc(
      JSON.stringify(details, null, 2)
    )}</pre></details>
  </article>`;
}

function renderLogs() {
  if (!els.logsList) return;
  const rows = filteredLogs();

  if (!rows.length) {
    els.logsList.innerHTML = `<p class="logs-empty">${
      logsRows.length ? 'Nenhum evento corresponde ao filtro.' : 'Nenhum evento ainda.'
    }</p>`;
  } else {
    els.logsList.innerHTML = rows.map(logRowHTML).join('');
  }

  const total = logsRows.length;

  if (els.logsStatus) {
    els.logsStatus.textContent = total
      ? `${rows.length} de ${total} evento(s)${total >= 300 ? ' · mostrando os 300 mais recentes' : ''}`
      : 'Nenhum evento registrado.';
  }
  if (els.logsFoot) {
    els.logsFoot.textContent = total
      ? 'Log append-only no Supabase. A exportação inclui os eventos visíveis neste filtro.'
      : 'Os eventos ficam salvos no Supabase.';
  }
}

async function loadLogs() {
  if (!cloud || !cloud.isConfigured() || !cloud.isSignedIn()) {
    logsRows = [];
    if (els.logsList) els.logsList.innerHTML = '<p class="logs-empty">Entre na conta para ver os logs.</p>';
    if (els.logsStatus) els.logsStatus.textContent = 'Faça login para carregar os eventos.';
    return;
  }
  if (!currentProfile || currentProfile.role !== 'admin') {
    logsRows = [];
    if (els.logsList) els.logsList.innerHTML = '<p class="logs-empty">Acesso restrito ao administrador.</p>';
    if (els.logsStatus) els.logsStatus.textContent = 'Somente o administrador pode ver o log.';
    return;
  }

  if (els.logsStatus) els.logsStatus.textContent = 'Carregando eventos...';
  if (els.logsList) els.logsList.innerHTML = '<p class="logs-empty">Carregando eventos...</p>';

  try {
    logsRows = await cloud.listLogs(300);
    renderLogs();
  } catch (error) {
    logsRows = [];
    if (els.logsList) {
      els.logsList.innerHTML = `<p class="logs-empty">${esc(
        error.message || 'Não foi possível carregar os logs.'
      )}</p>`;
    }
    if (els.logsStatus) els.logsStatus.textContent = 'Falha ao carregar os eventos.';
  }
}

function openLogs() {
  if (!currentProfile || currentProfile.role !== 'admin') {
    toast('Acesso restrito ao administrador.', 'error');
    return;
  }
  if (els.logsFilter) els.logsFilter.value = '';
  logsRows = [];
  loadLogs();
  openOverlay(els.logsOverlay, '#logsRefresh');
}

function exportLogs() {
  const rows = filteredLogs();
  if (!rows.length) {
    toast('Não há eventos para exportar.', 'info');
    return;
  }

  const escapeCell = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
  const lines = [['Data', 'Usuário', 'Ação', 'Categoria', 'Detalhes'].map(escapeCell).join(';')];

  rows.forEach((row) => {
    const details = row.details && typeof row.details === 'object' ? row.details : {};
    lines.push(
      [
        logTime(row.created_at),
        row.user_email || (row.user_id ? String(row.user_id) : 'Sistema'),
        logActionLabel(row.action),
        logCategoryLabel(row.category),
        JSON.stringify(details),
      ]
        .map(escapeCell)
        .join(';')
    );
  });

  downloadFile(
    `\ufeff${lines.join('\r\n')}`,
    `jornada-log-${todayKey()}.csv`,
    'text/csv;charset=utf-8'
  );
  toast('Log exportado em CSV.');
}

function timeOf(value) {
  return Date.parse(value || '') || 0;
}

function mergeTombstoneMaps(a, b) {
  const out = { points: {}, days: {}, people: {} };
  ['points', 'days', 'people'].forEach((group) => {
    const merged = Object.assign({}, a && a[group], b && b[group]);
    Object.entries(merged).forEach(([key, value]) => {
      if (!value) return;
      const time = timeOf(value);
      if (!out[group][key] || time > timeOf(out[group][key])) {
        out[group][key] = new Date(time || Date.now()).toISOString();
      }
    });
  });
  return out;
}

function mergePerson(a, b, tombstones) {
  const primary = timeOf(b.updatedAt) > timeOf(a.updatedAt) ? b : a;
  const calendar = {};
  const photos = {};

  [a, b].forEach((person) => {
    Object.entries(person.calendar || {}).forEach(([key, day]) => {
      const tomb = tombstones.days[`${person.id}|${key}`];
      if (tomb && timeOf(tomb) >= timeOf(day.at)) return;
      const current = calendar[key];
      if (!current || timeOf(day.at) > timeOf(current.at)) calendar[key] = day;
    });
  });

  const pointMap = new Map();
  [a, b].forEach((person) => {
    (person.points || []).forEach((point) => {
      const tomb = tombstones.points[point.id];
      if (tomb && timeOf(tomb) >= timeOf(point.updatedAt)) return;
      if (point.photo) photos[point.id] = point.photo;
      const current = pointMap.get(point.id);
      if (!current || timeOf(point.updatedAt) > timeOf(current.updatedAt)) {
        pointMap.set(point.id, point);
      }
    });
  });

  const points = Array.from(pointMap.values())
    .map((point) => {
      if (!point.photo && photos[point.id]) return Object.assign({}, point, { photo: photos[point.id] });
      return point;
    })
    .sort((x, y) => x.date.localeCompare(y.date));

  return {
    id: primary.id,
    name: primary.name,
    cargo: primary.cargo,
    turno: primary.turno,
    createdAt: a.createdAt || b.createdAt || null,
    updatedAt: new Date(Math.max(timeOf(a.updatedAt), timeOf(b.updatedAt)) || Date.now()).toISOString(),
    calendar,
    points,
  };
}

function mergeStates(localRaw, remoteRaw) {
  const a = sanitizeState(localRaw);
  const b = sanitizeState(remoteRaw);
  const tombstones = mergeTombstoneMaps(a.tombstones, b.tombstones);

  const me = mergePerson(a.me, b.me, tombstones);
  me.id = 'me';

  const byId = new Map();
  [...a.people, ...b.people].forEach((person) => {
    if (person.id === 'me') return;
    const tomb = tombstones.people[person.id];
    if (tomb && timeOf(tomb) >= timeOf(person.updatedAt)) return;
    const existing = byId.get(person.id);
    byId.set(person.id, existing ? mergePerson(existing, person, tombstones) : person);
  });

  const people = Array.from(byId.values());

  return { version: STATE_VERSION, updatedAt: nowIso(), me, people, tombstones };
}

function attachPhotos(nextState, photoMap) {
  if (!photoMap) return nextState;
  [nextState.me, ...(nextState.people || [])].forEach((person) => {
    (person.points || []).forEach((point) => {
      const photo = photoMap[point.id];
      if (photo && photo.data && !point.photo) point.photo = photo.data;
      if (point.photo) point.hasPhoto = true;
    });
  });
  return nextState;
}

async function applyState(nextState) {
  state.version = STATE_VERSION;
  state.updatedAt = nextState.updatedAt || nowIso();
  state.me = nextState.me;
  state.people = nextState.people;
  state.tombstones = nextState.tombstones;

  await adoptStatePhotos(state);
  persistLocal();
  renderCards();

  if (!els.reportOverlay.hidden && reportView.id) {
    const modal = els.reportOverlay.querySelector('.report-modal');
    const scroll = modal ? modal.scrollTop : 0;
    renderReport();
    if (modal) modal.scrollTop = scroll;
  }
  renderCloudUI();
}

async function cloudDoc() {
  const photos = collectPhotoEntries();
  const clonePerson = (person) => ({
    id: person.id,
    name: person.name,
    cargo: person.cargo,
    turno: person.turno,
    createdAt: person.createdAt || null,
    updatedAt: person.updatedAt || null,
    calendar: person.calendar,
    points: (person.points || []).map((point) =>
      Object.assign({}, point, { photo: null })
    ),
  });

  return {
    doc: {
      version: STATE_VERSION,
      updatedAt: state.updatedAt || nowIso(),
      me: clonePerson(state.me),
      people: state.people.map(clonePerson),
      tombstones: state.tombstones,
    },
    photos,
  };
}

function scheduleSync(delay = 1200) {
  if (!sync.ready) return;
  if (sync.timer) window.clearTimeout(sync.timer);
  sync.timer = window.setTimeout(() => {
    sync.timer = null;
    syncNow('change');
  }, delay);
}

async function syncNow(reason = 'change') {
  if (!sync.ready || !cloud) return;
  if (sync.busy) {
    sync.again = true;
    return;
  }
  if (cloud.isSignedIn() && !isApprovedRole(currentProfile?.role)) {
    sync.ready = false;
    syncGate(currentProfile);
    return;
  }
  if (!isOnline()) {
    renderCloudUI();
    return;
  }

  sync.busy = true;
  renderCloudUI();

  try {
    if (reason === 'start' || reason === 'manual' || reason === 'conflict') {
      const remote = await cloud.pull();
      if (remote && remote.payload) {
        const merged = await attachPhotos(mergeStates(state, remote.payload), remote.photos);
        if (remote.rev) sync.baseRev = remote.rev;
        await applyState(merged);

        const profile = await refreshProfile();
        if (profile) {
          applyProfile(profile);
          applyProfileDisplayName(profile);
          if (!isApprovedRole(profile.role)) {
            sync.ready = false;
            syncGate(profile);
            return;
          }
        }
      } else if (remote) {
        sync.baseRev = remote.rev || 0;
      }
    }

    const { doc, photos } = await cloudDoc();
    const result = await cloud.push(doc, photos, sync.baseRev || null);
    sync.baseRev = result.rev;
    clearPending();
    sync.retried = false;
    renderCloudUI();
  } catch (error) {
    if (error && error.conflict && !sync.retried) {
      sync.retried = true;
      sync.busy = false;
      await syncNow('conflict');
      return;
    }

    markPending();

    if (error && error.statusCode === 401) {
      sync.ready = false;
      cloud.setStatus('signed-out');
      toast('Sua sessão expirou. Entre novamente para voltar a sincronizar.', 'error', 5200);
    } else if (reason === 'manual' || reason === 'start') {
      toast(error && error.message ? error.message : 'Não foi possível sincronizar agora.', 'error', 5000);
    }
  } finally {
    sync.busy = false;
    renderCloudUI();
    if (sync.again) {
      sync.again = false;
      scheduleSync(400);
    }
  }
}

function startCloud() {
  if (!cloud || !cloud.isConfigured() || !cloud.isSignedIn()) {
    sync.ready = false;
    renderCloudUI();
    syncGate();
    return;
  }
  if (!isApprovedRole(currentProfile?.role)) {
    sync.ready = false;
    syncGate(currentProfile);
    return;
  }
  sync.ready = true;
  renderCloudUI();
  syncNow(hasPending() ? 'manual' : 'start');
}

/* ---------- Relógio e inicialização ---------- */

function updateClock() {
  const now = new Date();
  els.todayShort.textContent = `${cap(WEEKDAYS_SHORT[now.getDay()])}, ${now.getDate()} ${
    MONTHS_SHORT[now.getMonth()]
  }`;
  els.liveClock.textContent = `${pad(now.getHours())}:${pad(now.getMinutes())}`;

  const timer = document.getElementById('todayTimer');
  if (timer && timer.dataset.start) {
    let diff = timeToMinutes(currentTime()) - timeToMinutes(timer.dataset.start);
    if (diff < 0) diff += 24 * 60;
    timer.textContent = formatMinutes(diff);
  }
}

/* ---------- Batida rápida no painel ---------- */

function quickPunch() {
  if (!requireEdit('bater o ponto')) return;

  const key = todayKey();
  const time = currentTime();
  const hadRecord = Boolean(todayPoint());
  let record = todayPoint();

  if (!record) {
    record = {
      id: uid(),
      date: key,
      batidas: [time],
      descricao: '',
      photo: null,
      photoName: null,
      hasPhoto: false,
      updatedAt: nowIso(),
    };
    state.me.points.unshift(record);
  } else {
    const times = normalizeBatidas(record.batidas).filter(Boolean);
    if (times.length >= MAX_BATIDAS) {
      toast(`Este dia já tem ${MAX_BATIDAS} batidas. Edite o registro no relatório.`, 'error');
      return;
    }
    if (times[times.length - 1] === time) {
      toast('A última batida de hoje já é deste horário.', 'error');
      return;
    }
    record.batidas = [...times, time];
    record.updatedAt = nowIso();
    record.hasPhoto = Boolean(getPointPhoto(record));
  }

  const day = normalizeCalendarDay(state.me.calendar[key]);
  setCalendarDay(state.me, key, {
    status: 'work',
    abono: false,
    holiday: Boolean(day && day.holiday),
  });

  persist();
  audit('punch_added', { date: key, time, created: !hadRecord });
  renderCards();
  if (!els.reportOverlay.hidden) updateReportMonth();
  toast(`Ponto batido às ${time}.`);
}

/* ---------- Backup e planilha ---------- */

function downloadFile(content, filename, type) {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function exportJSON() {
  const photos = {};
  photoEntries.forEach((entry, id) => {
    if (entry && entry.data) photos[id] = entry;
  });

  const payload = {
    app: 'gestao-jornada',
    version: STATE_VERSION,
    exportedAt: nowIso(),
    state,
    photos,
  };
  downloadFile(JSON.stringify(payload, null, 2), `jornada-${todayKey()}.json`, 'application/json');
  audit('export_json', { format: 'json' });
  toast('Backup exportado com pontos, fotos e calendário.');
}

async function importJSONFile(file) {
  if (!file) return;
  const reader = new FileReader();

  reader.onerror = () => toast('Não foi possível ler o arquivo.', 'error');
  reader.onload = async () => {
    try {
      const parsed = JSON.parse(String(reader.result || ''));
      const incoming = parsed && parsed.state ? parsed.state : parsed;
      const merged = mergeStates(state, incoming);
      await mergeRemotePhotos(parsed.photos);
      await applyState(merged);
      persist();
      audit('data_imported', {
        version: incoming.version || null,
        exportedAt: parsed.exportedAt || null,
      });
      toast('Backup importado e mesclado com os dados atuais.');
    } catch (error) {
      toast('Arquivo inválido. Use um backup exportado pelo próprio app.', 'error', 4200);
    }
  };

  reader.readAsText(file);
}

function exportCSV() {
  const person = getPerson(reportView.id || 'me');
  if (!person) return;

  const records = (person.points || [])
    .filter((point) => isInMonth(point.date, reportView.year, reportView.month))
    .sort((a, b) => a.date.localeCompare(b.date));

  const rows = [['Data', 'Dia', 'Batidas', 'Horas trabalhadas', 'Pausas', 'Saldo do dia', 'Descrição']];

  records.forEach((record) => {
    const metrics = calculatePoint(record);
    rows.push([
      record.date,
      WEEKDAYS[parseDateKey(record.date).getDay()],
      (record.batidas || []).filter(Boolean).join(' | '),
      formatMinutes(metrics.worked),
      formatMinutes(metrics.pause),
      metrics.status === 'ok' || metrics.status === 'open'
        ? formatMinutes(metrics.balance, { signed: true })
        : '',
      record.descricao || '',
    ]);
  });

  const csv = rows
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(';'))
    .join('\r\n');

  downloadFile(
    `\ufeff${csv}`,
    `ponto-${reportView.year}-${pad(reportView.month + 1)}.csv`,
    'text/csv;charset=utf-8'
  );
  audit('export_csv', {
    format: 'csv',
    personId: person.id,
    month: `${reportView.year}-${pad(reportView.month + 1)}`,
  });
  toast('Planilha do mês exportada.');
}

/* ---------- Controles da nuvem ---------- */

async function finishCloudAuth(successMessage) {
  const profile = await refreshProfile();
  if (profile) {
    currentProfile = profile;
    syncGate(profile);
    if (isApprovedRole(profile.role)) {
      if (els.cloudOverlay) els.cloudOverlay.hidden = true;
      if (successMessage) toast(successMessage, 'success');
    } else if (els.cloudOverlay) {
      els.cloudOverlay.hidden = true;
    }
    return profile;
  }
  if (els.cloudOverlay) els.cloudOverlay.hidden = true;
  return null;
}

function showCloudError(message) {
  if (!els.cloudError) return;
  els.cloudError.innerHTML = `${icon('alert')}<span></span>`;
  const text = els.cloudError.querySelector('span');
  if (text) text.textContent = message;
  els.cloudError.hidden = false;
}

function hideCloudError() {
  if (els.cloudError) els.cloudError.hidden = true;
}

function setCloudBusy(busy) {
  [els.cloudSignIn, els.cloudSignUp].forEach((button) => {
    if (button) button.disabled = busy;
  });
}

if (els.cloudChip) {
  els.cloudChip.addEventListener('click', () => {
    renderCloudUI();
    let target = null;
    if (cloud && cloud.isConfigured()) {
      target = cloud.isSignedIn() ? '#cloudSyncNow' : '#cloudEmail';
    } else {
      target = '#exportData';
    }
    openOverlay(els.cloudOverlay, target);
  });
}

if (els.logsButton) els.logsButton.addEventListener('click', openLogs);
if (els.logsRefresh) els.logsRefresh.addEventListener('click', loadLogs);
if (els.logsFilter) els.logsFilter.addEventListener('input', renderLogs);
if (els.logsExport) els.logsExport.addEventListener('click', exportLogs);

if (els.cloudForm) {
  els.cloudForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    hideCloudError();

    if (!cloud || !cloud.isConfigured()) {
      showCloudError('Ligue o banco primeiro: preencha assets/js/config.js e rode o SQL do README.');
      return;
    }

    const email = els.cloudEmail.value.trim();
    const password = els.cloudPassword.value;

    if (!email || password.length < 6) {
      showCloudError('Informe o e-mail e uma senha com 6 caracteres ou mais.');
      return;
    }

    setCloudBusy(true);
    try {
      await cloud.signIn(email, password);
      auditAuth('login', { email, via: 'cloud' });
      els.cloudPassword.value = '';
      hideCloudNotice();
      if (els.cloudResend) els.cloudResend.hidden = true;
      const profile = await finishCloudAuth('Conectado ao banco de dados.');
      if (!profile) showCloudError('Não foi possível confirmar sua conta. Tente novamente.');
    } catch (error) {
      showCloudError(error.message || 'Não foi possível entrar.');
    } finally {
      setCloudBusy(false);
    }
  });
}

if (els.cloudSignUp) {
  els.cloudSignUp.addEventListener('click', async () => {
    hideCloudError();

    if (!cloud || !cloud.isConfigured()) {
      showCloudError('Ligue o banco primeiro: preencha assets/js/config.js e rode o SQL do README.');
      return;
    }

    const email = els.cloudEmail.value.trim();
    const password = els.cloudPassword.value;
    const name = els.cloudName.value.trim();

    if (!name || name.length < 2) {
      showCloudError('Informe seu nome com pelo menos 2 caracteres para criar a conta.');
      return;
    }
    if (!email || password.length < 6) {
      showCloudError('Informe o e-mail e uma senha com 6 caracteres ou mais.');
      return;
    }

    setCloudBusy(true);
    try {
      const result = await cloud.signUp(email, password, name);
      els.cloudPassword.value = '';
      if (result.needsConfirmation) {
        if (els.cloudResend) els.cloudResend.hidden = false;
        showCloudNotice(
          'Conta criada. Confirme o e-mail para ativar o acesso. Se não chegou, clique em “Reenviar e-mail de confirmação”.'
        );
        toast('Conta criada. Confirme o e-mail para ativar.', 'success', 6000);
      } else {
        auditAuth('login', { email, via: 'signup' });
        state.me.name = name.slice(0, 48);
        persist();
        hideCloudNotice();
        if (els.cloudResend) els.cloudResend.hidden = true;
        const profile = await finishCloudAuth('Conta criada e conectada ao banco.');
        if (!profile) showCloudError('Não foi possível confirmar sua conta. Tente novamente.');
      }
    } catch (error) {
      showCloudError(error.message || 'Não foi possível criar a conta.');
    } finally {
      setCloudBusy(false);
    }
  });
}

if (els.cloudSyncNow) {
  els.cloudSyncNow.addEventListener('click', () => syncNow('manual'));
}

if (els.cloudResend) {
  els.cloudResend.addEventListener('click', async () => {
    const email = els.cloudEmail.value.trim();
    if (!email) {
      showCloudError('Informe o e-mail da conta antes de reenviar.');
      return;
    }
    hideCloudNotice();
    els.cloudResend.disabled = true;
    try {
      await cloud.resendConfirmation(email);
      showCloudNotice('Solicitei um novo e-mail de confirmação. Verifique a caixa de entrada.');
    } catch (error) {
      showCloudError(error.message || 'Não foi possível reenviar o e-mail.');
    } finally {
      els.cloudResend.disabled = false;
    }
  });
}

if (els.cloudSignOut) {
  els.cloudSignOut.addEventListener('click', async () => {
    sync.ready = false;
    currentProfile = null;
    if (cloud) await cloud.signOut();
    renderCloudUI();
    syncGate(null);
    if (els.cloudOverlay) els.cloudOverlay.hidden = true;
    toast('Você saiu da conta. Os dados continuam neste aparelho.', 'success', 4200);
  });
}

if (els.exportData) els.exportData.addEventListener('click', exportJSON);

if (els.importData) {
  els.importData.addEventListener('click', () => {
    if (els.importInput) els.importInput.click();
  });
}

if (els.importInput) {
  els.importInput.addEventListener('change', (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = '';
    if (file) importJSONFile(file);
  });
}

if (els.dashboardBody) {
  els.dashboardBody.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-dash]');
    if (!trigger) return;
    if (trigger.dataset.dash === 'punch') quickPunch();
    if (trigger.dataset.dash === 'today') openReport('me');
  });
}

if (els.authForm) {
  let authMode = 'login';

  function setAuthMode(mode) {
    authMode = mode;
    const signup = mode === 'signup';
    if (els.authNameField) els.authNameField.hidden = !signup;
    if (els.authSubmit) els.authSubmit.textContent = signup ? 'Criar conta' : 'Entrar';
    if (els.authToggle) els.authToggle.textContent = signup ? 'Já tenho conta' : 'Criar conta';
    if (els.authResend) els.authResend.hidden = true;
    hideAuthMessages();
  }

  if (els.authToggle) {
    els.authToggle.addEventListener('click', () => {
      setAuthMode(authMode === 'login' ? 'signup' : 'login');
    });
  }

  els.authForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    hideAuthMessages();

    if (!cloud || !cloud.isConfigured()) {
      showAuthError('Banco não configurado. Preencha o config.js ou use o deploy do GitHub Actions.');
      return;
    }

    const email = els.authEmail.value.trim();
    const password = els.authPassword.value;
    const name = (els.authName && els.authName.value ? els.authName.value : '').trim();

    if (!email || password.length < 6) {
      showAuthError('Informe o e-mail e uma senha com 6 caracteres ou mais.');
      return;
    }
    if (authMode === 'signup' && name.length < 2) {
      showAuthError('Informe seu nome com pelo menos 2 caracteres para criar a conta.');
      return;
    }

    setAuthBusy(true);
    try {
      if (authMode === 'login') {
        await cloud.signIn(email, password);
        auditAuth('login', { email, via: 'gate' });
      } else {
        const result = await cloud.signUp(email, password, name);
        if (result.needsConfirmation) {
          if (els.authResend) els.authResend.hidden = false;
          showAuthNotice(
            'Conta criada. Confirme o e-mail para ativar o acesso. Se não chegou, clique em “Reenviar confirmação”.'
          );
          if (els.authPassword) els.authPassword.value = '';
          return;
        }
        auditAuth('login', { email, via: 'signup' });
      }

      const profile = await finishCloudAuth(null);
      if (!profile) showAuthError('Não foi possível confirmar sua conta. Tente novamente.');
      if (els.authPassword) els.authPassword.value = '';
    } catch (error) {
      showAuthError(error.message || 'Não foi possível entrar.');
    } finally {
      setAuthBusy(false);
    }
  });

  if (els.authResend) {
    els.authResend.addEventListener('click', async () => {
      const email = els.authEmail.value.trim();
      if (!email) {
        showAuthError('Informe o e-mail antes de reenviar.');
        return;
      }
      hideAuthMessages();
      els.authResend.disabled = true;
      try {
        await cloud.resendConfirmation(email);
        showAuthNotice('Solicitei um novo e-mail de confirmação. Verifique a caixa de entrada.');
      } catch (error) {
        showAuthError(error.message || 'Não foi possível reenviar o e-mail.');
      } finally {
        els.authResend.disabled = false;
      }
    });
  }
}

async function refreshGate() {
  hideAuthMessages();
  setAuthBusy(true);
  try {
    const profile = await refreshProfile();
    if (profile) {
      currentProfile = profile;
      syncGate(profile);
      if (isApprovedRole(profile.role)) toast('Painel liberado.', 'success');
      else showAuthNotice('Ainda aguardando aprovação.');
    } else {
      showAuthError('Não foi possível verificar sua aprovação. Tente novamente.');
    }
  } catch (error) {
    showAuthError('Não foi possível verificar sua aprovação. Tente novamente.');
  } finally {
    setAuthBusy(false);
  }
}

async function gateSignOut() {
  setAuthBusy(true);
  try {
    sync.ready = false;
    currentProfile = null;
    if (cloud) await cloud.signOut();
    syncGate(null);
    toast('Você saiu da conta.', 'success', 3500);
  } finally {
    setAuthBusy(false);
  }
}

if (els.authRefresh) els.authRefresh.addEventListener('click', refreshGate);
if (els.authRetry) els.authRetry.addEventListener('click', refreshGate);
if (els.authContinue) els.authContinue.addEventListener('click', () => {
  hideAuthMessages();
  refreshGate();
});
if (els.authSignOutGate) els.authSignOutGate.addEventListener('click', gateSignOut);
if (els.authSignOutError) els.authSignOutError.addEventListener('click', gateSignOut);

async function pollApproval() {
  if (!cloud || !cloud.isConfigured() || !cloud.isSignedIn()) return;
  if (currentProfile?.role !== 'pending') return;
  try {
    const profile = await refreshProfile();
    if (profile && profile.role !== 'pending') {
      currentProfile = profile;
      syncGate(profile);
      toast('Sua conta foi aprovada. Painel liberado.', 'success', 5200);
    }
  } catch (error) {
    /* tenta de novo no próximo ciclo */
  }
}

function boot() {
  els.footYear.textContent = String(new Date().getFullYear());
  updateClock();
  window.setInterval(updateClock, 15000);
  pruneTombstones();

  // Primeira tela: login/aguardando aprovação. O shell só aparece com cargo aprovado.
  if (els.appShell) els.appShell.hidden = true;
  if (els.authGate) els.authGate.hidden = false;

  if (cloud) {
    cloud.onStatus(() => {
      renderCloudUI();
      if (!cloud.isConfigured() || !cloud.isSignedIn()) {
        currentProfile = null;
        syncGate(null);
      }
    });

    if (cloud.isConfigured()) {
      // A primeira tela é sempre a entrada. Se já há sessão, o formulário
      // vem com o e-mail preenchido e o botão "Continuar como ..." para
      // liberar sem redigitar a senha; caso contrário, é preciso entrar.
      setAuthView('login');
    } else {
      setAuthView('config');
    }
  } else {
    setAuthView('config');
  }

  window.setInterval(pollApproval, 20000);

  window.addEventListener('online', () => {
    renderCloudUI();
    if (sync.ready) syncNow('manual');
  });

  window.addEventListener('offline', () => renderCloudUI());

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    updateClock();
    if (sync.ready) syncNow('manual');
  });
}

/* ---------- Registro de interações na interface ---------- */
// Clique em controles e troca de select/checkbox são eventos de interface.
// As ações de dados (ponto, conferente, calendário, exportação) também são
// registradas nos pontos específicos do código. Falhas de log não bloqueiam nada.
let lastUiLog = 0;

document.addEventListener(
  'click',
  (event) => {
    const target =
      event.target instanceof Element
        ? event.target.closest('button, a[href], [role="button"], .cal-day')
        : null;
    if (!target) return;
    if (target.closest('#authGate') || target.closest('#logsOverlay')) return;
    if (target.disabled || target.closest('[disabled]')) return;
    if (target.closest('input, textarea, select')) return;

    const label =
      target.dataset.logLabel ||
      target.dataset.action ||
      target.id ||
      (target.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80);
    if (!label) return;

    const now = Date.now();
    if (now - lastUiLog < 120) return;
    lastUiLog = now;

    audit('ui_click', {
      label,
      target: target.tagName.toLowerCase(),
      action: target.dataset.action || null,
      panel: target.closest('.overlay')?.id || null,
    }, 'interface');
  },
  true
);

document.addEventListener(
  'change',
  (event) => {
    const target = event.target;
    const isSelect = target instanceof HTMLSelectElement;
    const isToggle =
      target instanceof HTMLInputElement &&
      (target.type === 'checkbox' || target.type === 'radio');
    if (!isSelect && !isToggle) return;
    if (target.closest('#authGate') || target.closest('#logsOverlay')) return;
    if (target.dataset.memberRole) return;

    const label =
      target.dataset.logLabel ||
      target.id ||
      target.name ||
      (target.closest('label')?.textContent || '')
        .trim()
        .replace(/\s+/g, ' ')
        .slice(0, 80);
    if (!label) return;

    audit('ui_change', {
      label,
      name: target.name || target.id,
      value: target.value,
    }, 'interface');
  },
  true
);

boot();



