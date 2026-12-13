(() => {
  'use strict';

  const STORAGE_KEY = 'pomodoro-study-tracker-v1';
  const DEFAULTS = { work: 25, short: 5, long: 15 };
  const CIRCUMFERENCE = 2 * Math.PI * 127;
  const $ = (selector) => document.querySelector(selector);

  const els = {
    today: $('#today-label'), streak: $('#streak-count'), statSessions: $('#stat-sessions'), statMinutes: $('#stat-minutes'),
    timerDisplay: $('#timer-display'), timerMode: $('#timer-mode-label'), timerTask: $('#timer-task'), timerFace: $('#timer-face'),
    ring: $('#ring-progress'), start: $('#start-button'), reset: $('#reset-button'), hint: $('#timer-hint'), cycle: $('#cycle-label'),
    tasks: $('#task-list'), empty: $('#empty-state'), taskTotal: $('#task-total'), remaining: $('#tasks-remaining'), allCount: $('#all-count'),
    openCount: $('#open-count'), doneCount: $('#done-count'), form: $('#task-form'), title: $('#task-title'), priority: $('#task-priority'),
    alert: $('#completion-alert'), alertMessage: $('#alert-message'), theme: $('#theme-toggle'),
  };

  function readState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      return {
        tasks: Array.isArray(saved.tasks) ? saved.tasks : [],
        sessions: Array.isArray(saved.sessions) ? saved.sessions : [],
        durations: { ...DEFAULTS, ...(saved.durations || {}) },
        theme: saved.theme === 'dark' ? 'dark' : 'light',
        activeTaskId: saved.activeTaskId || null,
      };
    } catch (error) {
      console.warn('Saved study data could not be read; starting fresh.', error);
      return { tasks: [], sessions: [], durations: { ...DEFAULTS }, theme: 'light', activeTaskId: null };
    }
  }
  const state = readState();
  let mode = 'work';
  let remainingMs = state.durations.work * 60000;
  let deadline = null;
  let ticker = null;
  let filter = 'all';
  let alertTimeout = null;

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ tasks: state.tasks, sessions: state.sessions, durations: state.durations, theme: state.theme, activeTaskId: state.activeTaskId }));
    } catch (error) { console.warn('Study data could not be saved.', error); }
  }
  function localDateKey(date = new Date()) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
  function todaySessions() { const key = localDateKey(); return state.sessions.filter((session) => session.date === key); }
  function activeTask() { return state.tasks.find((task) => task.id === state.activeTaskId && !task.completed) || null; }
  function formatTime(ms) {
    const seconds = Math.max(0, Math.ceil(ms / 1000));
    return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  }
  function renderTimer() {
    const totalMs = state.durations[mode] * 60000;
    const ratio = totalMs ? Math.max(0, Math.min(1, remainingMs / totalMs)) : 0;
    els.timerDisplay.textContent = formatTime(remainingMs);
    els.timerMode.textContent = mode === 'work' ? 'TIME TO FOCUS' : 'TIME TO RECHARGE';
    els.timerFace.dataset.mode = mode;
    els.ring.style.strokeDasharray = `${CIRCUMFERENCE}`;
    els.ring.style.strokeDashoffset = `${CIRCUMFERENCE * (1 - ratio)}`;
    const task = activeTask();
    els.timerTask.textContent = task ? task.title : (mode === 'work' ? 'Choose a task to get started' : 'A little rest goes a long way');
    els.timerTask.title = task ? task.title : '';
    els.start.querySelector('span').textContent = deadline ? 'Pause' : (remainingMs < totalMs ? 'Resume focus' : mode === 'work' ? 'Start focus' : 'Start break');
    els.start.querySelector('svg').innerHTML = deadline ? '<path d="M8 5h3v14H8zm5 0h3v14h-3z"/>' : '<path d="m8 5 11 7-11 7V5Z"/>';
    els.hint.textContent = deadline ? 'You’re doing great. Stay with it.' : mode === 'work' ? 'Stay present. Your next break is just around the corner.' : 'Take a breath. You’ve earned this pause.';
    document.title = `${formatTime(remainingMs)} · ${mode === 'work' ? 'Focus' : 'Break'} — pomodoro.study`;
  }
  function renderStats() {
    const sessions = todaySessions();
    els.streak.textContent = sessions.length;
    els.statSessions.textContent = sessions.length;
    els.statMinutes.textContent = sessions.reduce((sum, session) => sum + (Number(session.minutes) || 0), 0);
    els.cycle.textContent = `Session ${(sessions.length % 4) + 1} of 4`;
  }
  function createActionButton(label, className, icon, action, id) {
    const button = document.createElement('button');
    button.type = 'button'; button.className = `task-action ${className}`; button.setAttribute('aria-label', label); button.title = label;
    button.innerHTML = icon; button.addEventListener('click', () => action(id));
    return button;
  }
  function renderTasks() {
    const open = state.tasks.filter((task) => !task.completed).length;
    const done = state.tasks.length - open;
    els.taskTotal.textContent = state.tasks.length;
    els.allCount.textContent = state.tasks.length; els.openCount.textContent = open; els.doneCount.textContent = done;
    els.remaining.textContent = `${open} remaining`;
    const visible = state.tasks.filter((task) => filter === 'all' || (filter === 'open' ? !task.completed : task.completed));
    els.tasks.replaceChildren();
    els.empty.classList.toggle('visible', visible.length === 0);
    els.tasks.hidden = visible.length === 0;
    if (visible.length === 0) {
      const isFiltered = state.tasks.length > 0;
      els.empty.querySelector('strong').textContent = isFiltered ? 'No tasks in this view' : 'Nothing on your list yet';
      els.empty.querySelector('p').textContent = isFiltered ? 'Choose another filter to see your tasks.' : 'Add a task and give your focus somewhere to land.';
      $('#empty-add-button').hidden = isFiltered;
    }
    visible.forEach((task) => {
      const item = document.createElement('article');
      item.className = `task-item${task.completed ? ' completed' : ''}${state.activeTaskId === task.id && !task.completed ? ' is-active' : ''}`;
      const check = document.createElement('button'); check.type = 'button'; check.className = 'task-check'; check.setAttribute('aria-label', task.completed ? `Mark ${task.title} incomplete` : `Complete ${task.title}`);
      if (task.completed) check.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3 8 3 3 7-7"/></svg>';
      check.addEventListener('click', () => toggleTask(task.id));
      const main = document.createElement('div'); main.className = 'task-main';
      const title = document.createElement('div'); title.className = 'task-title'; title.textContent = task.title;
      const meta = document.createElement('div'); meta.className = 'task-meta';
      const priority = document.createElement('span'); priority.className = `priority ${['high', 'medium', 'low'].includes(task.priority) ? task.priority : 'medium'}`; priority.textContent = `${priority.className.split(' ')[1]} priority`;
      meta.append(priority);
      if (state.activeTaskId === task.id && !task.completed) { const active = document.createElement('span'); active.className = 'task-focus-label'; active.textContent = 'In focus'; meta.append(active); }
      main.append(title, meta);
      const actions = document.createElement('div'); actions.className = 'task-actions';
      actions.append(createActionButton(state.activeTaskId === task.id ? 'Unlink from timer' : 'Focus on this task', 'select-task', '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.5"/><circle cx="8" cy="8" r="2"/></svg>', selectTask, task.id));
      actions.append(createActionButton('Edit task', '', '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m10.5 3.5 2 2M3 13l3-.6 6.8-6.8a1.4 1.4 0 0 0-2-2L4 10.4 3 13Z"/></svg>', editTask, task.id));
      actions.append(createActionButton('Delete task', '', '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4.5h10M6 4.5V3h4v1.5m2 0-.5 8h-7l-.5-8m3 2v4m2-4v4"/></svg>', deleteTask, task.id));
      item.append(check, main, actions); els.tasks.append(item);
    });
    renderTimer();
  }
  function render() { renderStats(); renderTasks(); }
  function setMode(nextMode) {
    if (!['work', 'short', 'long'].includes(nextMode)) return;
    stopTicker(); mode = nextMode; remainingMs = state.durations[mode] * 60000;
    document.querySelectorAll('.mode-tab').forEach((tab) => { const selected = tab.dataset.mode === mode; tab.classList.toggle('active', selected); tab.setAttribute('aria-selected', String(selected)); });
    renderTimer();
  }
  function stopTicker() { if (ticker !== null) window.clearInterval(ticker); ticker = null; deadline = null; }
  function pauseTimer() { if (!deadline) return; remainingMs = Math.max(0, deadline - Date.now()); stopTicker(); renderTimer(); }
  function startTimer() {
    if (deadline) { pauseTimer(); return; }
    if (remainingMs <= 0) remainingMs = state.durations[mode] * 60000;
    deadline = Date.now() + remainingMs;
    ticker = window.setInterval(() => {
      remainingMs = Math.max(0, deadline - Date.now()); renderTimer();
      if (remainingMs <= 0) finishTimer();
    }, 250);
    renderTimer();
  }
  function resetTimer() { stopTicker(); remainingMs = state.durations[mode] * 60000; hideAlert(); renderTimer(); }
  function playChime() {
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      const context = new AudioContextClass();
      [660, 880, 1046].forEach((frequency, index) => {
        const oscillator = context.createOscillator(); const gain = context.createGain();
        oscillator.type = 'sine'; oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, context.currentTime + index * 0.19);
        gain.gain.exponentialRampToValueAtTime(0.16, context.currentTime + index * 0.19 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + index * 0.19 + 0.43);
        oscillator.connect(gain); gain.connect(context.destination); oscillator.start(context.currentTime + index * 0.19); oscillator.stop(context.currentTime + index * 0.19 + 0.45);
      });
      window.setTimeout(() => context.close().catch(() => {}), 1200);
    } catch (error) { console.info('Audio alert is unavailable in this browser.', error); }
  }
  function showAlert(message) {
    els.alertMessage.textContent = message; els.alert.hidden = false; document.body.classList.add('timer-finished');
    if (alertTimeout) window.clearTimeout(alertTimeout);
    alertTimeout = window.setTimeout(hideAlert, 8000);
  }
  function hideAlert() { els.alert.hidden = true; document.body.classList.remove('timer-finished'); if (alertTimeout) window.clearTimeout(alertTimeout); alertTimeout = null; }
  function finishTimer() {
    stopTicker(); remainingMs = 0; playChime();
    if (mode === 'work') {
      state.sessions.push({ id: makeId(), date: localDateKey(), minutes: state.durations.work, taskId: activeTask()?.id || null });
      persist(); renderStats(); showAlert('Focus session complete! Time for a well-earned break.');
      const sessionsToday = todaySessions().length;
      setMode(sessionsToday % 4 === 0 ? 'long' : 'short');
    } else {
      showAlert('Break complete! Ready for another focus session?'); setMode('work');
    }
    render();
  }
  function makeId() { return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`; }
  function addTask(title, priority) {
    const task = { id: makeId(), title: title.trim(), priority, completed: false, createdAt: Date.now() };
    if (!task.title) return;
    state.tasks.unshift(task); state.activeTaskId = task.id; persist(); render();
  }
  function toggleTask(id) {
    const task = state.tasks.find((entry) => entry.id === id); if (!task) return;
    task.completed = !task.completed;
    if (task.completed && state.activeTaskId === id) state.activeTaskId = null;
    persist(); render();
  }
  function selectTask(id) { state.activeTaskId = state.activeTaskId === id ? null : id; persist(); render(); }
  function editTask(id) {
    const task = state.tasks.find((entry) => entry.id === id); if (!task) return;
    const updated = window.prompt('Edit task', task.title);
    if (updated === null) return;
    if (!updated.trim()) { window.alert('A task needs a name.'); return; }
    task.title = updated.trim(); persist(); render();
  }
  function deleteTask(id) {
    const index = state.tasks.findIndex((entry) => entry.id === id); if (index < 0) return;
    state.tasks.splice(index, 1); if (state.activeTaskId === id) state.activeTaskId = null; persist(); render();
  }
  function initDurations() {
    [['work', '#work-duration'], ['short', '#short-duration'], ['long', '#long-duration']].forEach(([key, selector]) => {
      const input = $(selector); const stored = Number(state.durations[key]);
      state.durations[key] = Number.isFinite(stored) ? Math.min(Number(input.max), Math.max(1, Math.round(stored))) : DEFAULTS[key];
      input.value = state.durations[key];
      input.addEventListener('change', () => {
        const next = Math.min(Number(input.max), Math.max(1, Math.round(Number(input.value) || DEFAULTS[key])));
        state.durations[key] = next; input.value = next; persist();
        if (mode === key && !deadline) { remainingMs = next * 60000; renderTimer(); }
      });
    });
  }
  function initTheme() {
    document.body.classList.toggle('dark', state.theme === 'dark');
    els.theme.setAttribute('aria-label', state.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
    els.theme.addEventListener('click', () => {
      state.theme = state.theme === 'dark' ? 'light' : 'dark'; document.body.classList.toggle('dark', state.theme === 'dark');
      els.theme.setAttribute('aria-label', state.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'); persist();
    });
  }
  function init() {
    els.today.textContent = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date());
    initDurations(); initTheme();
    document.querySelectorAll('.mode-tab').forEach((tab) => tab.addEventListener('click', () => setMode(tab.dataset.mode)));
    els.start.addEventListener('click', startTimer); els.reset.addEventListener('click', resetTimer);
    $('#dismiss-alert').addEventListener('click', hideAlert);
    $('#add-task-button').addEventListener('click', () => { els.form.hidden = !els.form.hidden; if (!els.form.hidden) els.title.focus(); });
    $('#empty-add-button').addEventListener('click', () => { els.form.hidden = false; els.title.focus(); });
    els.form.addEventListener('submit', (event) => { event.preventDefault(); addTask(els.title.value, els.priority.value); els.form.reset(); els.form.hidden = true; });
    document.querySelectorAll('.filter-button').forEach((button) => button.addEventListener('click', () => {
      filter = button.dataset.filter; document.querySelectorAll('.filter-button').forEach((item) => item.classList.toggle('active', item === button)); renderTasks();
    }));
    window.addEventListener('storage', (event) => { if (event.key === STORAGE_KEY) window.location.reload(); });
    render(); persist();
  }
  init();
})();
