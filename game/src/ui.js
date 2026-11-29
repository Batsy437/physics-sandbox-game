// The DOM shell around the canvas: toolbar, presets, gravity switch,
// challenge panel and the HUD. All visible text comes from the STRINGS table
// below, so the language toggle swaps the whole interface at once.

import { LANG_KEY } from './config.js';

const STRINGS = {
  zh: {
    title: '重力工坊',
    subtitle: 'Gravity Yard · 搭起来，再推倒它',
    score: '分数',
    best: '最佳',
    parts: '零件',
    pause: '暂停',
    resume: '继续',
    reset: '重开',
    sound: '音效',
    tools: '工具',
    presets: '一键搭建',
    gravity: '重力',
    challenges: '挑战',
    grab: '抓取',
    ball: '圆球',
    box: '方块',
    plank: '木板',
    wheel: '轮子',
    bomb: '炸弹',
    erase: '删除',
    tower: '高塔',
    bridge: '搭桥',
    domino: '多米诺',
    car: '小车',
    clear: '清空',
    moon: '月球',
    earth: '地球',
    jupiter: '木星',
    towerName: '推倒高塔',
    towerDesc: '让高塔倒下 4 块',
    bridgeName: '搭桥过河',
    bridgeDesc: '让一个球滚过河对岸',
    dominoName: '多米诺',
    dominoDesc: '推倒 6 块多米诺',
    help: '鼠标拖动抓取 · 点击放置零件 · A / D 开小车 · 空格暂停 · R 重开 · 1–7 切换工具',
    start: '点击或按回车开始',
    paused: '已暂停',
    titleLine: '搭起来，再推倒它',
    done: '完成！',
    cleared: '已清空',
    ready: '开始搭建吧',
  },
  en: {
    title: 'Gravity Yard',
    subtitle: 'Build it up. Knock it down.',
    score: 'Score',
    best: 'Best',
    parts: 'Parts',
    pause: 'Pause',
    resume: 'Resume',
    reset: 'Reset',
    sound: 'Sound',
    tools: 'Tools',
    presets: 'Build',
    gravity: 'Gravity',
    challenges: 'Challenges',
    grab: 'Grab',
    ball: 'Ball',
    box: 'Box',
    plank: 'Plank',
    wheel: 'Wheel',
    bomb: 'Bomb',
    erase: 'Erase',
    tower: 'Tower',
    bridge: 'Bridge',
    domino: 'Domino',
    car: 'Car',
    clear: 'Clear',
    moon: 'Moon',
    earth: 'Earth',
    jupiter: 'Jupiter',
    towerName: 'Topple the tower',
    towerDesc: 'Knock 4 tower blocks down',
    bridgeName: 'Bridge the river',
    bridgeDesc: 'Roll a ball across to the far bank',
    dominoName: 'Domino run',
    dominoDesc: 'Tip 6 dominoes over',
    help: 'Drag to grab · Click to place parts · A / D drive the car · Space pauses · R resets · 1–7 switch tools',
    start: 'Click or press Enter to play',
    paused: 'Paused',
    titleLine: 'Build it up. Knock it down.',
    done: 'Done!',
    cleared: 'Cleared',
    ready: 'Start building',
  },
};

function readLang() {
  try {
    return window.localStorage.getItem(LANG_KEY) || 'zh';
  } catch {
    return 'zh';
  }
}

export function makeUI(handlers) {
  let lang = readLang();
  const $ = (id) => document.getElementById(id);
  const t = (key) => STRINGS[lang][key] ?? STRINGS.en[key] ?? key;

  function applyLang() {
    $('game-title').textContent = t('title');
    $('game-subtitle').textContent = t('subtitle');
    $('label-score').textContent = t('score');
    $('label-best').textContent = t('best');
    $('label-parts').textContent = t('parts');
    $('btn-pause').textContent = t('pause');
    $('btn-reset').textContent = t('reset');
    $('btn-sound').textContent = t('sound');
    $('btn-lang').textContent = lang === 'zh' ? 'EN' : '中文';
    $('tools-title').textContent = t('tools');
    $('presets-title').textContent = t('presets');
    $('label-gravity').textContent = t('gravity');
    $('challenges-title').textContent = t('challenges');
    $('help-text').textContent = t('help');
    for (const el of document.querySelectorAll('[data-tool]')) {
      const name = el.querySelector('.tool-name');
      if (name) name.textContent = t(el.dataset.tool);
    }
    for (const el of document.querySelectorAll('[data-preset]')) {
      const name = el.querySelector('.tool-name');
      if (name) name.textContent = t(el.dataset.preset);
    }
    const clearName = $('btn-clear')?.querySelector('.tool-name');
    if (clearName) clearName.textContent = t('clear');
    for (const el of document.querySelectorAll('[data-grav]')) {
      el.textContent = t(el.dataset.grav);
    }
    $('ch-tower-name').textContent = t('towerName');
    $('ch-tower-desc').textContent = t('towerDesc');
    $('ch-bridge-name').textContent = t('bridgeName');
    $('ch-bridge-desc').textContent = t('bridgeDesc');
    $('ch-domino-name').textContent = t('dominoName');
    $('ch-domino-desc').textContent = t('dominoDesc');
    try {
      window.localStorage.setItem(LANG_KEY, lang);
    } catch { /* storage off */ }
  }

  for (const el of document.querySelectorAll('[data-tool]')) {
    el.addEventListener('click', () => handlers.onTool(el.dataset.tool));
  }
  for (const el of document.querySelectorAll('[data-preset]')) {
    el.addEventListener('click', () => handlers.onPreset(el.dataset.preset));
  }
  for (const el of document.querySelectorAll('[data-grav]')) {
    el.addEventListener('click', () => handlers.onGravity(el.dataset.grav));
  }
  $('btn-clear').addEventListener('click', handlers.onClear);
  $('btn-pause').addEventListener('click', handlers.onPause);
  $('btn-reset').addEventListener('click', handlers.onReset);
  $('btn-sound').addEventListener('click', handlers.onSound);
  $('btn-lang').addEventListener('click', () => {
    lang = lang === 'zh' ? 'en' : 'zh';
    applyLang();
    handlers.onLang(lang);
  });

  applyLang();

  return {
    t,
    get lang() { return lang; },
    applyLang,
    setTool(name) {
      for (const el of document.querySelectorAll('[data-tool]')) {
        el.classList.toggle('active', el.dataset.tool === name);
      }
    },
    setGravity(name) {
      for (const el of document.querySelectorAll('[data-grav]')) {
        el.classList.toggle('active', el.dataset.grav === name);
      }
    },
    setPaused(paused) {
      $('btn-pause').textContent = paused ? t('resume') : t('pause');
    },
    setSound(on) {
      $('btn-sound').classList.toggle('off', !on);
    },
    update(state) {
      $('score').textContent = String(state.score);
      $('best').textContent = String(Math.max(state.best, state.score));
      $('parts').textContent = String(state.parts);
      for (const key of ['tower', 'bridge', 'domino']) {
        const c = state.challenges[key];
        const fill = $(`ch-${key}-fill`);
        const st = $(`ch-${key}-state`);
        const box = $(`ch-${key}`);
        if (fill) fill.style.width = `${Math.round(c.prog * 100)}%`;
        if (st) st.textContent = c.done ? t('done') : `${Math.round(c.prog * 100)}%`;
        if (box) box.classList.toggle('done', c.done);
      }
    },
  };
}
