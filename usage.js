// 사용 기록: 교정(칸 연습)과 필사 중 어느 쪽을 다시 여는지 비교하려고 기기 안에만 남깁니다.
// 서버로 보내지 않습니다. 세 화면(처음, 칸 연습, 필사)이 함께 씁니다. 전역 `Usage`로 노출합니다.
(function (global) {
  'use strict';

  const SCREENS = ['practice', 'pilsa'];
  const KEY = {
    days: 'usage.days',                    // { 'YYYY-MM-DD': ['practice', 'pilsa'] } 그날 실제로 쓴 화면
    choices: 'usage.choices',              // [{ t, screen, pos }] 처음 화면에서 고른 카드와 그 카드의 위치
    thumb: (screen) => 'usage.thumb.' + screen,   // { img, label, t } 마지막으로 쓴 것의 작은 그림
    opens: 'usage.opens',                  // { 'YYYY-MM-DD': { app: n, tab: n } } 화면을 연 횟수와 연 경로
  };
  const MAX_CHOICES = 1000;
  const THUMB_WIDTH = 360;

  function read(key) {
    try {
      return JSON.parse(localStorage.getItem(key));
    } catch {
      return null;
    }
  }

  function write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;   // 저장 공간이 찼거나 사생활 보호 모드: 기록 없이 계속합니다
    }
  }

  function dayKey(date) {
    const two = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
  }

  function loadDays() {
    const days = read(KEY.days);
    return days && typeof days === 'object' && !Array.isArray(days) ? days : {};
  }

  const marked = new Set();

  /** 이 화면에서 오늘 글씨를 썼다고 남깁니다. 한 번 연 화면에서는 첫 획 때 한 번만 저장합니다. */
  function markWrote(screen) {
    const d = dayKey(new Date());
    if (marked.has(screen + d)) return;
    marked.add(screen + d);
    const days = loadDays();
    const list = Array.isArray(days[d]) ? days[d] : [];
    if (list.includes(screen)) return;
    days[d] = [...list, screen];
    write(KEY.days, days);
  }

  /**
   * 날짜별로 쓴 화면. 이 기록을 만들기 전의 기록(칸 연습 채점 기록, 필사한 날)도 합쳐 보여 줍니다.
   * 돌려주는 값: Map('YYYY-MM-DD' → Set(['practice', 'pilsa']))
   */
  function writtenDays() {
    const result = new Map();
    const add = (d, screen) => {
      if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
      if (!result.has(d)) result.set(d, new Set());
      result.get(d).add(screen);
    };
    for (const [d, list] of Object.entries(loadDays())) {
      if (Array.isArray(list)) list.filter((s) => SCREENS.includes(s)).forEach((s) => add(d, s));
    }
    const history = read('writingCoach.history');
    if (Array.isArray(history)) {
      for (const h of history) if (h && h.t) add(dayKey(new Date(h.t)), 'practice');
    }
    const pilsaDays = read('pilsa.days');
    if (Array.isArray(pilsaDays)) {
      for (const day of pilsaDays) if (day) add(day.d, 'pilsa');
    }
    return result;
  }

  /** 처음 화면에서 카드를 고른 일. pos는 그 카드가 놓인 자리(0 = 왼쪽·위, 1 = 오른쪽·아래)입니다. */
  function logChoice(screen, pos) {
    const choices = loadChoices();
    choices.push({ t: Date.now(), screen, pos });
    write(KEY.choices, choices.slice(-MAX_CHOICES));
  }

  function loadChoices() {
    const choices = read(KEY.choices);
    return Array.isArray(choices) ? choices.filter((c) => c && SCREENS.includes(c.screen)) : [];
  }

  /**
   * 마지막으로 쓴 것을 작은 그림으로 남깁니다. source는 캔버스, crop은 그 캔버스 안의 영역(px, 기기 픽셀)입니다.
   * 종이색을 깔아 테마가 바뀌어도 알아볼 수 있게 합니다.
   */
  function saveThumb(screen, source, crop, label, paperColor) {
    if (!source || crop.w <= 0 || crop.h <= 0) return;
    const scale = Math.min(1, THUMB_WIDTH / crop.w);
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(crop.w * scale));
    out.height = Math.max(1, Math.round(crop.h * scale));
    const ctx = out.getContext('2d');
    ctx.fillStyle = paperColor || '#ffffff';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(source, crop.x, crop.y, crop.w, crop.h, 0, 0, out.width, out.height);
    let img = '';
    try {
      img = out.toDataURL('image/png');
    } catch {
      return;
    }
    write(KEY.thumb(screen), { img, label, t: Date.now() });
  }

  /** 그림에 담긴 글(label)을 다 지웠을 때 그림도 없앱니다. 다른 글의 그림이면 그대로 둡니다. */
  function clearThumb(screen, label) {
    const thumb = loadThumb(screen);
    if (!thumb || thumb.label !== label) return;
    try {
      localStorage.removeItem(KEY.thumb(screen));
    } catch {
      // 지우지 못해도 쓰는 데는 지장이 없습니다.
    }
  }

  function loadThumb(screen) {
    const thumb = read(KEY.thumb(screen));
    return thumb && typeof thumb.img === 'string' && thumb.img.startsWith('data:image/') ? thumb : null;
  }

  // ---------- 연 경로: 홈 화면 앱인지 브라우저 탭인지 ----------
  // iPad에서는 홈 화면 앱과 Safari 탭이 저장 공간을 따로 써서, 섞어 쓰면 기록이 둘로 갈라집니다.

  function isHomeScreenApp() {
    return global.matchMedia('(display-mode: standalone)').matches || global.navigator.standalone === true;
  }

  function recordOpen() {
    const mode = isHomeScreenApp() ? 'app' : 'tab';
    const d = dayKey(new Date());
    const opens = read(KEY.opens);
    const all = opens && typeof opens === 'object' && !Array.isArray(opens) ? opens : {};
    const today = all[d] && typeof all[d] === 'object' ? all[d] : {};
    today[mode] = (today[mode] || 0) + 1;
    all[d] = today;
    write(KEY.opens, all);
  }

  function openTotals() {
    const opens = read(KEY.opens);
    const total = { app: 0, tab: 0 };
    if (opens && typeof opens === 'object') {
      for (const day of Object.values(opens)) {
        if (day && typeof day === 'object') {
          total.app += Number(day.app) || 0;
          total.tab += Number(day.tab) || 0;
        }
      }
    }
    return total;
  }

  /** 태블릿·휴대폰의 브라우저 탭에서 열렸으면 맨 위에 한 줄로 알립니다. 막지는 않습니다. */
  function showTabNotice() {
    if (isHomeScreenApp() || !global.matchMedia('(pointer: coarse)').matches) return;
    const note = document.createElement('p');
    note.className = 'sub notice tabnotice';
    note.setAttribute('role', 'status');
    note.textContent = '브라우저 탭에서 열려 있습니다. 기록이 홈 화면 앱과 따로 저장되니, 홈 화면에 추가한 아이콘으로 열어 주세요.';
    const header = document.querySelector('header');
    if (header) header.after(note);
    else document.body.prepend(note);
  }

  /** 브라우저가 저장 공간이 부족할 때 이 앱의 기록을 지우지 않게 부탁합니다(허락 여부는 브라우저가 정함). */
  function askPersist() {
    if (global.navigator.storage && global.navigator.storage.persist) {
      global.navigator.storage.persist().catch(() => {});
    }
  }

  recordOpen();
  showTabNotice();
  askPersist();

  global.Usage = { SCREENS, dayKey, markWrote, writtenDays, logChoice, loadChoices, saveThumb, clearThumb, loadThumb, isHomeScreenApp, openTotals };
})(window);
