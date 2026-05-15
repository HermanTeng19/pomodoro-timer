// State machine
const MODES = { WORK: 'WORK', SHORT_BREAK: 'SHORT_BREAK', LONG_BREAK: 'LONG_BREAK' };
const STATES = { IDLE: 'IDLE', RUNNING: 'RUNNING', PAUSED: 'PAUSED' };

const modeLabels = { WORK: '专注', SHORT_BREAK: '短休', LONG_BREAK: '长休' };
const modeColors = { WORK: '#ff4633', SHORT_BREAK: '#2ee089', LONG_BREAK: '#4d8eff' };

let state = STATES.IDLE;
let mode = MODES.WORK;
let secondsRemaining = 25 * 60;
let totalSeconds = 25 * 60;
let timerInterval = null;
let sessionCount = 0;

// DOM elements
const timeText = document.getElementById('time-text');
const modeLabel = document.getElementById('mode-label');
const sessionCountEl = document.getElementById('session-count');
const btnStart = document.getElementById('btn-start');
const btnReset = document.getElementById('btn-reset');
const btnClose = document.getElementById('btn-close');
const ringProgress = document.querySelector('.ring-progress');
const ringGlow = document.querySelector('.ring-glow');
const modeDot = document.getElementById('mode-dot');
const appEl = document.getElementById('app');
const btnSettingsToggle = document.getElementById('btn-settings-toggle');
const settingsPanel = document.getElementById('settings');
const settingsChevron = document.getElementById('settings-chevron');
const inputWork = document.getElementById('input-work');
const inputShortBreak = document.getElementById('input-short-break');
const inputLongBreak = document.getElementById('input-long-break');
const inputOntop = document.getElementById('input-ontop');

const CIRCUMFERENCE = 2 * Math.PI * 86; // ~540.35

function getDuration(m) {
  if (m === MODES.WORK) return parseInt(inputWork.value) * 60;
  if (m === MODES.SHORT_BREAK) return parseInt(inputShortBreak.value) * 60;
  return parseInt(inputLongBreak.value) * 60;
}

function formatTime(s) {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return String(m).padStart(2, '0') + ':' + String(sec).padStart(2, '0');
}

function updateDisplay() {
  timeText.textContent = formatTime(secondsRemaining);
  const progress = 1 - secondsRemaining / totalSeconds;
  const offset = CIRCUMFERENCE * progress;
  const color = modeColors[mode];

  ringProgress.setAttribute('stroke-dashoffset', offset);
  ringProgress.setAttribute('stroke', color);
  ringGlow.setAttribute('stroke-dashoffset', offset);
  ringGlow.setAttribute('stroke', color);

  // Glow filter class
  ringGlow.classList.remove('filter-work', 'filter-short', 'filter-long');
  if (mode === MODES.WORK) ringGlow.classList.add('filter-work');
  else if (mode === MODES.SHORT_BREAK) ringGlow.classList.add('filter-short');
  else ringGlow.classList.add('filter-long');

  // Mode indicator
  modeLabel.textContent = modeLabels[mode];
  modeDot.style.background = color;

  // Running state
  if (state === STATES.RUNNING) {
    appEl.classList.add('running');
  } else {
    appEl.classList.remove('running');
  }

  const trayTitle = formatTime(secondsRemaining) + ' - ' + modeLabels[mode];
  try {
    if (window.electronAPI) {
      window.electronAPI.updateTray(trayTitle);
    }
  } catch (_) { /* ignore IPC errors */ }
}

function resetToMode(m) {
  mode = m;
  totalSeconds = getDuration(m);
  secondsRemaining = totalSeconds;
  state = STATES.IDLE;
  clearInterval(timerInterval);
  timerInterval = null;
  btnStart.textContent = '开始';
  appEl.classList.remove('running');
  updateDisplay();
}

function switchMode() {
  if (mode === MODES.WORK) {
    sessionCount++;
    sessionCountEl.textContent = sessionCount;
    if (sessionCount % 4 === 0) {
      resetToMode(MODES.LONG_BREAK);
    } else {
      resetToMode(MODES.SHORT_BREAK);
    }
  } else {
    resetToMode(MODES.WORK);
  }
}

function playSound() {
  try {
    const ctx = new AudioContext();
    const notes = [800, 1000, 1200];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.value = 0.15;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.15);
      osc.stop(ctx.currentTime + i * 0.15 + 0.12);
    });
    setTimeout(() => ctx.close(), 2000);
  } catch (_) { /* audio not available */ }
}

function notify(title, body) {
  try {
    if (window.electronAPI) {
      window.electronAPI.sendNotification(title, body);
    } else if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(title, { body });
    }
  } catch (_) { /* notification not available */ }
}

function tick() {
  try {
    if (secondsRemaining <= 0) {
      clearInterval(timerInterval);
      timerInterval = null;
      playSound();
      const label = modeLabels[mode];
      notify('时间到', label + '已完成，进入下一阶段');
      switchMode();
      return;
    }
    secondsRemaining--;
    updateDisplay();
  } catch (e) {
    console.error('Tick error:', e);
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

function startTimer() {
  if (state === STATES.RUNNING) {
    state = STATES.PAUSED;
    clearInterval(timerInterval);
    timerInterval = null;
    btnStart.textContent = '继续';
    appEl.classList.remove('running');
    return;
  }
  state = STATES.RUNNING;
  btnStart.textContent = '暂停';
  appEl.classList.add('running');
  timerInterval = setInterval(tick, 1000);
}

function resetTimer() {
  clearInterval(timerInterval);
  timerInterval = null;
  resetToMode(mode);
}

// Event listeners
btnStart.addEventListener('click', startTimer);
btnReset.addEventListener('click', resetTimer);

btnClose.addEventListener('click', () => {
  window.close();
});

inputWork.addEventListener('change', () => {
  if (mode === MODES.WORK && state === STATES.IDLE) {
    resetToMode(MODES.WORK);
  }
});

inputShortBreak.addEventListener('change', () => {
  if (mode === MODES.SHORT_BREAK && state === STATES.IDLE) {
    resetToMode(MODES.SHORT_BREAK);
  }
});

inputLongBreak.addEventListener('change', () => {
  if (mode === MODES.LONG_BREAK && state === STATES.IDLE) {
    resetToMode(MODES.LONG_BREAK);
  }
});

inputOntop.addEventListener('change', () => {
  try {
    if (window.electronAPI) {
      window.electronAPI.setAlwaysOnTop(inputOntop.checked);
    }
  } catch (_) { /* ignore */ }
});

// Settings toggle
let settingsOpen = true;
btnSettingsToggle.addEventListener('click', () => {
  settingsOpen = !settingsOpen;
  if (settingsOpen) {
    settingsPanel.style.display = '';
    btnSettingsToggle.classList.remove('open');
  } else {
    settingsPanel.style.display = 'none';
    btnSettingsToggle.classList.add('open');
  }
});

// Request notification permission on load
if ('Notification' in window && Notification.permission === 'default') {
  Notification.requestPermission();
}

// Initial render
updateDisplay();
