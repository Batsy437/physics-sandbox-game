// Gravity Yard UI: the toolbar, challenges panel and HUD are plain DOM over
// the canvas; this file wires them and keeps every label bilingual (CN/EN).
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
    lang: 'EN',
    tools: '工具',
    grab: '抓取',
    ball: '圆球',
    box: '方块',
    plank: '木板',
    wheel: '轮子',
    bomb: '炸弹',
    erase: '删除',
    presets: '一键搭建',
    tower: '高塔',
    bridge: '搭桥',
    domino: '多米诺',
    car: '小车',
    clear: '清空',
    challenges: '挑战',
    chTower: '推倒高塔',
    chTowerDesc: '让高塔倒下 4 块',
    chBridge: '搭桥过河',
    chBridgeDesc: '让一个球滚过河对岸',
    chDomino: '多米诺',
    chDominoDesc: '推倒 6 块多米诺',
    done: '完成！',
    gravity: '重力',
    moon: '月球',
    earth: '地球',
    jupiter: '木星',
    help: '鼠标拖动抓取 · 点击放置零件 · A / D 开小车 · 空格暂停 · R 重开 · 1–7 切换工具',
    paused: '已暂停',
    start: '点击任意处开始',
    titleLine: '搭起来，再推倒它',
    driveHint: '按住 A / D 开车',
  },
  en: {
    title: 'Gravity Yard',
    subtitle: 'Build it, then knock it down',
    score: 'Score',
    best: 'Best',
    parts: 'Parts',
    pause: 'Pause',
    resume: 'Resume',
    reset: 'Reset',
    sound: 'Sound',
    lang: '中文',
    tools: 'Tools',
    grab: 'Grab',
    ball: 'Ball',
    box: 'Box',
    plank: 'Plank',
    wheel: 'Wheel',
    bomb: 'Bomb',
    erase: 'Erase',
    presets: 'Build in one click',
    tower: 'Tower',
    bridge: 'Bridge',
    domino: 'Domino',
    car: 'Car',
    clear: 'Clear',
    challenges: 'Challenges',
    chTower: 'Topple the tower',
    chTowerDesc: 'Knock 4 tower blocks down',
    chBridge: 'Bridge the river',
    chBridgeDesc: 'Roll a ball across to the far bank',
    chDomino: 'Domino run',
    chDominoDesc: 'Topple 6 dominoes',
    done: 'Done!',
    gravity: 'Gravity',
    moon: 'Moon',
    earth: 'Earth',
    jupiter: 'Jupiter',
    help: 'Drag to grab · Click to place parts · A / D to drive · Space to pause · R to reset · 1–7 switch tools',
    paused: 'PAUSED',
    start: 'Click anywhere to start',
    titleLine: 'Build it, then knock it down',
    driveHint: 'Hold A / D to drive',
  },
};

export function createUI(callbacks) {
  const $ = (id) => document.getElementById(id);
  let lang = 'zh';
  try {
    lang = window.localStorage.getItem(LANG_KEY) || 'zh';
    if (lang !== 'zh' && lang !== 'en') lang = 'zh';
  } catch { /* storage off */ }

  function t(key) { return STRINGS[lang][key]; }

  function applyLang() {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    $('game-title').textContent = t('title');
    $('game-subtitle').textContent = t('subtitle');
    $('label-score').textContent = t('score');
    $('label-best').textContent = t('best');
    $('label-parts').textContent = t('parts');
    $('btn-pause').textContent = t('pause');
    $('btn-reset').textContent = t('reset');
    $('btn-sound').textContent = t('sound');
    $('btn-lang').textContent = t('lang');
    $('tools-title').textContent = t('tools');
    $('presets-title').textContent = t('presets');
    $('challenges-title').textContent = t('challenges');
    $('label-gravity').textContent = t('gravity');
    $('help-text').textContent = t('help');
    for (const el of document.querySelectorAll('[data-tool]')) {
      el.querySelector('.tool-name').textContent = t(el.dataset.tool);
    }
    for (const el of document.querySelectorAll('[data-preset]')) {
      el.querySelector('.tool-name').textContent = t(el.dataset.preset);
    }
    $('btn-clear').querySelector('.tool-name').textContent = t('clear');
    $('ch-tower-name').textContent = t('chTower');
    $('ch-tower-desc').textContent = t('chTowerDesc');
    $('ch-bridge-name').textContent = t('chBridge');
    $('ch-bridge-desc').textContent = t('chBridgeDesc');
    $('ch-domino-name').textContent = t('chDomino');
    $('ch-domino-desc').textContent = t('chDominoDesc');
    for (const el of document.querySelectorAll('[data-grav]')) {
      el.textContent = t(el.dataset.grav);
    }
    try { window.localStorage.setItem(LANG_KEY, lang); } catch { /* ignore */ }
  }

  function setTool(tool) {
    for (const el of document.querySelectorAll('[data-tool]')) {
      el.classList.toggle('active', el.dataset.tool === tool);
    }
  }

  function setGravity(name) {
    for (const el of document.querySelectorAll('[data-grav]')) {
      el.classList.toggle('active', el.dataset.grav === name);
    }
  }

  function setPaused(paused) {
    $('btn-pause').textContent = paused ? t('resume') : t('pause');
  }

  function setSound(enabled) {
    $('btn-sound').classList.toggle('off', !enabled);
  }

  function update(state, tool) {
    $('score').textContent = String(state.score);
    $('best').textContent = String(state.best);
    $('parts').textContent = String(state.partsPlaced);
    setTool(tool);
    for (const key of ['tower', 'bridge', 'domino']) {
      const c = state.challenges[key];
      $(`ch-${key}-fill`).style.width = `${Math.round(c.progress * 100)}%`;
      $(`ch-${key}-state`).textContent = c.done ? t('done') : `${Math.round(c.progress * 100)}%`;
      $(`ch-${key}`).classList.toggle('done', c.done);
    }
  }

  for (const el of document.querySelectorAll('[data-tool]')) {
    el.addEventListener('click', () => callbacks.onTool(el.dataset.tool));
  }
  for (const el of document.querySelectorAll('[data-preset]')) {
    el.addEventListener('click', () => callbacks.onPreset(el.dataset.preset));
  }
  for (const el of document.querySelectorAll('[data-grav]')) {
    el.addEventListener('click', () => callbacks.onGravity(el.dataset.grav));
  }
  $('btn-clear').addEventListener('click', callbacks.onClear);
  $('btn-pause').addEventListener('click', callbacks.onPause);
  $('btn-reset').addEventListener('click', callbacks.onReset);
  $('btn-sound').addEventListener('click', callbacks.onSound);
  $('btn-lang').addEventListener('click', () => {
    lang = lang === 'zh' ? 'en' : 'zh';
    applyLang();
    callbacks.onLang(lang);
  });

  applyLang();
  return {
    t, applyLang, update, setTool, setGravity, setPaused, setSound,
    get lang() { return lang; },
  };
}
