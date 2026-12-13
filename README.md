# Pomodoro Study Tracker

A responsive study timer and task tracker built with plain HTML, CSS, and vanilla JavaScript. It runs directly in a browser and has no build step or package dependencies.

## Run it

Open `index.html` in a modern browser. For the most reliable local storage and audio behavior, serve this folder with any static web server.

## Features

- Focus, short break, and long break timers with editable session lengths (defaults: 25, 5, and 15 minutes).
- Start, pause/resume, reset, a progress ring, and an audio plus on-screen alert when a session ends.
- After each focus session, the timer switches to a short break; every fourth focus session switches to a long break.
- Add tasks with high, medium, or low priority; filter, complete, edit, and delete them.
- Select an active task to show it alongside the timer and record it with completed focus sessions.
- Daily completed focus session and focus minute statistics.
- Tasks, session history, timer lengths, active task, and theme persist in `localStorage`.
- Responsive layout and a persistent dark/light theme toggle.

## Data and privacy

All saved data stays in this browser's `localStorage`. Clearing site data removes the saved task and session history. Daily totals use the browser's local calendar date.

## Files

- `index.html` — page structure and controls
- `style.css` — responsive layout, theme, and visual styles
- `script.js` — timer, task interactions, stats, and local persistence
