// 사용 기록: 교정(칸 연습)과 필사 중 어느 쪽을 다시 여는지 비교하려고 기기 안에만 남깁니다.
// 서버로 보내지 않습니다. 세 화면(처음, 칸 연습, 필사)이 함께 씁니다. 전역 `Usage`로 노출합니다.
(function (global) {
  'use strict';

  const SCREENS = ['practice', 'pilsa'];
  const KEY = {
    days: 'usage.days',                    // { 'YYYY-MM-DD': ['practice', 'pilsa'] } 그날 실제로 쓴 화면
    choices: 'usage.choices',              // [{ t, screen, pos }] 처음 화면에서 고른 카드와 그 카드의 위치
    thumb: (screen) => 'usage.thumb.' + screen,   // { img, label, t } 마지막으로 쓴 것의 작은 그림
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

  function loadThumb(screen) {
    const thumb = read(KEY.thumb(screen));
    return thumb && typeof thumb.img === 'string' && thumb.img.startsWith('data:image/') ? thumb : null;
  }

  global.Usage = { SCREENS, dayKey, markWrote, writtenDays, logChoice, loadChoices, saveThumb, loadThumb };
})(window);
