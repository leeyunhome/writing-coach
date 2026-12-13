// 처음 화면: 칸 연습과 필사 카드 중 하나를 고르고, 두 색 달력으로 어느 쪽을 쓴 날인지 봅니다.
// 연속 일수는 일부러 보여 주지 않습니다. 기록을 끊기 싫은 마음이 아니라 다시 열고 싶은 쪽을 보려는 화면입니다.
(function () {
  'use strict';

  const CARDS = {
    practice: {
      title: '칸 연습',
      desc: '본보기를 따라 칸에 쓰고 채점합니다.',
      href: (thumb) => 'practice.html' + (thumb && thumb.label ? '?text=' + encodeURIComponent(thumb.label) : ''),
    },
    pilsa: {
      title: '필사',
      desc: '글을 보며 줄 공책에 옮겨 씁니다.',
      href: () => 'pilsa.html',
    },
  };
  const NAMES = { practice: '칸 연습', pilsa: '필사' };

  const $ = (id) => document.getElementById(id);
  const view = { year: 0, month: 0 };   // 달력에 보이는 달(month는 0부터)

  /** 날마다 카드 순서를 바꿉니다. 같은 날에는 몇 번을 열어도 같은 순서입니다. */
  function todayOrder() {
    const now = new Date();
    const dayNumber = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);
    return dayNumber % 2 === 0 ? ['practice', 'pilsa'] : ['pilsa', 'practice'];
  }

  function shortDate(t) {
    return new Date(t).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });
  }

  function renderCards() {
    const box = $('cards');
    box.replaceChildren();
    todayOrder().forEach((screen, pos) => {
      const info = CARDS[screen];
      const thumb = Usage.loadThumb(screen);

      const card = document.createElement('a');
      card.className = 'card ' + screen;
      card.href = info.href(thumb);
      card.addEventListener('click', () => Usage.logChoice(screen, pos));

      const title = document.createElement('h2');
      title.textContent = info.title;
      const desc = document.createElement('p');
      desc.className = 'sub';
      desc.textContent = info.desc;

      const preview = document.createElement('div');
      preview.className = 'preview';
      if (thumb) {
        const img = document.createElement('img');
        img.src = thumb.img;
        img.alt = `마지막으로 쓴 ${info.title}`;
        preview.append(img);
      } else {
        preview.classList.add('empty');
        preview.textContent = '아직 쓴 것이 없습니다';
      }

      const meta = document.createElement('p');
      meta.className = 'meta';
      meta.textContent = thumb ? `이어서 쓰기 · ${shortDate(thumb.t)} · ${thumb.label}` : '처음 시작하기';

      card.append(title, desc, preview, meta);
      box.append(card);
    });
  }

  function renderCalendar() {
    const days = Usage.writtenDays();
    const { year, month } = view;
    $('calTitle').textContent = `${year}년 ${month + 1}월`;

    const cal = $('calendar');
    cal.replaceChildren();
    for (const name of ['일', '월', '화', '수', '목', '금', '토']) {
      const head = document.createElement('div');
      head.className = 'dow';
      head.setAttribute('role', 'columnheader');
      head.textContent = name;
      cal.append(head);
    }

    const firstDow = new Date(year, month, 1).getDay();
    const lastDate = new Date(year, month + 1, 0).getDate();
    const todayKey = Usage.dayKey(new Date());
    const count = { practice: 0, pilsa: 0, both: 0 };

    for (let i = 0; i < firstDow; i++) {
      const blank = document.createElement('div');
      blank.className = 'day blank';
      cal.append(blank);
    }
    for (let date = 1; date <= lastDate; date++) {
      const key = Usage.dayKey(new Date(year, month, date));
      const used = days.get(key) || new Set();
      const cell = document.createElement('div');
      cell.className = 'day';
      cell.setAttribute('role', 'gridcell');
      cell.textContent = String(date);
      const kinds = [];
      if (used.has('practice')) kinds.push('practice');
      if (used.has('pilsa')) kinds.push('pilsa');
      if (kinds.length === 2) {
        cell.classList.add('both');
        count.both++;
      } else if (kinds.length === 1) {
        cell.classList.add(kinds[0]);
      }
      kinds.forEach((k) => count[k]++);
      if (key === todayKey) cell.classList.add('today');
      cell.setAttribute('aria-label', `${month + 1}월 ${date}일: ${kinds.length ? kinds.map((k) => NAMES[k]).join(', ') : '쓰지 않음'}`);
      cal.append(cell);
    }

    $('monthCount').textContent = `이달 쓴 날: 칸 연습 ${count.practice}일 · 필사 ${count.pilsa}일 (둘 다 쓴 날 ${count.both}일 포함)`;
  }

  function renderTotals() {
    const days = Usage.writtenDays();
    const total = { practice: 0, pilsa: 0 };
    for (const used of days.values()) used.forEach((s) => total[s]++);

    const choices = Usage.loadChoices();
    const picked = { practice: 0, pilsa: 0 };
    let firstSlot = 0;
    for (const c of choices) {
      picked[c.screen]++;
      if (c.pos === 0) firstSlot++;
    }

    const lines = [
      `쓴 날(전체): 칸 연습 ${total.practice}일 · 필사 ${total.pilsa}일`,
      `처음 화면에서 고른 횟수: 칸 연습 ${picked.practice}회 · 필사 ${picked.pilsa}회`,
    ];
    const opens = Usage.openTotals();
    lines.push(`연 경로: 홈 화면 앱 ${opens.app}회 · 브라우저 탭 ${opens.tab}회`);
    if (choices.length) {
      lines.push(`앞자리(왼쪽·위) 카드를 고른 비율: ${Math.round((firstSlot / choices.length) * 100)}% (${choices.length}회 중 ${firstSlot}회)`);
    }
    const list = $('totals');
    list.replaceChildren(...lines.map((text) => {
      const item = document.createElement('li');
      item.textContent = text;
      return item;
    }));
  }

  function moveMonth(delta) {
    const d = new Date(view.year, view.month + delta, 1);
    view.year = d.getFullYear();
    view.month = d.getMonth();
    renderCalendar();
  }

  function render() {
    renderCards();
    renderCalendar();
    renderTotals();
  }

  function init() {
    const now = new Date();
    view.year = now.getFullYear();
    view.month = now.getMonth();
    $('prevMonth').addEventListener('click', () => moveMonth(-1));
    $('nextMonth').addEventListener('click', () => moveMonth(1));
    Theme.bindSelect($('theme'));
    render();

    // 뒤로 가기로 돌아오면 브라우저가 옛 화면을 그대로 보여 줄 수 있어, 새 기록으로 다시 그립니다.
    window.addEventListener('pageshow', (e) => { if (e.persisted) render(); });

    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch(() => {});
      });
    }
  }

  init();
})();
