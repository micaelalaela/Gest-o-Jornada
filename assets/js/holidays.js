/* ============================================================
   Gestão de Jornada — feriados brasileiros
   ------------------------------------------------------------
   Tabela fixa de feriados nacionais (mais 09/07, feriado
   estadual em São Paulo) calculados a partir da Páscoa.
   Sem dependências e sem rede.
   ============================================================ */

(function () {
  'use strict';

  function pad(value) {
    return String(value).padStart(2, '0');
  }

  function keyFromDate(date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  function parseKey(key) {
    const [year, month, day] = String(key).split('-').map(Number);
    return new Date(year, (month || 1) - 1, day || 1);
  }

  // Algoritmo de Meeus/Jones/Butcher (Gregoriano).
  function easterSunday(year) {
    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31);
    const day = ((h + l - 7 * m + 114) % 31) + 1;
    return { month, day };
  }

  function addDays(date, amount) {
    return new Date(date.getTime() + amount * 24 * 60 * 60 * 1000);
  }

  function keyFromUTC(date) {
    return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
  }

  function buildHolidays(year) {
    const map = new Map();
    const add = (month, day, name) => {
      map.set(`${year}-${pad(month)}-${pad(day)}`, name);
    };
    const addFromEaster = (offset, name) => {
      const easter = easterSunday(year);
      const base = new Date(Date.UTC(year, easter.month - 1, easter.day));
      map.set(keyFromUTC(addDays(base, offset)), name);
    };

    add(1, 1, 'Confraternização Universal');
    addFromEaster(-48, 'Carnaval');
    addFromEaster(-47, 'Carnaval');
    add(4, 21, 'Tiradentes');
    add(5, 1, 'Dia do Trabalho');
    addFromEaster(60, 'Corpus Christi');
    addFromEaster(-2, 'Sexta-feira Santa');
    add(7, 9, 'Estadual de São Paulo');
    add(9, 7, 'Independência do Brasil');
    add(10, 12, 'Nossa Senhora Aparecida');
    add(11, 2, 'Finados');
    add(11, 15, 'Proclamação da República');
    add(11, 20, 'Dia da Consciência Negra');
    add(12, 25, 'Natal');

    return map;
  }

  function holidaysFor(year) {
    return buildHolidays(Number(year) || new Date().getFullYear());
  }

  function isHolidayKey(key) {
    if (typeof key !== 'string') return false;
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
    if (!match) return false;
    return holidaysFor(Number(match[1])).has(key);
  }

  function holidayName(key) {
    if (!isHolidayKey(key)) return null;
    return holidaysFor(Number(key.slice(0, 4))).get(key) || 'Feriado';
  }

  function holidaysInMonth(year, month) {
    const days = new Date(Number(year), Number(month) + 1, 0).getDate();
    const list = [];
    for (let day = 1; day <= days; day += 1) {
      const key = `${year}-${pad(month + 1)}-${pad(day)}`;
      const name = holidayName(key);
      if (name) list.push({ key, day, name });
    }
    return list;
  }

  window.BR_HOLIDAYS = {
    holidaysFor,
    isHolidayKey,
    holidayName,
    holidaysInMonth,
  };
})();