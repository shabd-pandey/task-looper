const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, path.join(__dirname, 'uploads')),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `loop-${Date.now()}-${uuidv4().slice(0, 8)}${ext}`);
  }
});
const upload = multer({ storage, limits: { fileSize: 100 * 1024 * 1024 } });

const DATA_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const STATE_FILE = path.join(DATA_DIR, 'state.json');
const TASKS_FILE = path.join(DATA_DIR, 'tasks.json');
const LOGS_FILE = path.join(DATA_DIR, 'logs.json');

function loadJSON(file, fallback) {
  try {
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) { /* corrupted = reset */ }
  return fallback;
}

function saveJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

function getDefaultState() {
  return {
    loopNumber: 1,
    maxLoops: 7,
    loopStartTime: Date.now(),
    loopDuration: 24 * 60 * 60 * 1000,
    resetTime: null,
    isPaused: false,
    pausedAt: null,
    totalElapsedPaused: 0,
    isComplete: false,
    createdAt: Date.now()
  };
}

function getDefaultTasks() {
  return { current: null, history: [] };
}

function getDefaultLogs() {
  return { entries: [] };
}

let state = loadJSON(STATE_FILE, getDefaultState());
let tasks = loadJSON(TASKS_FILE, getDefaultTasks());
let logs = loadJSON(LOGS_FILE, getDefaultLogs());

function persist() {
  saveJSON(STATE_FILE, state);
  saveJSON(TASKS_FILE, tasks);
  saveJSON(LOGS_FILE, logs);
}

function getElapsed() {
  if (state.isPaused) {
    return state.pausedAt - state.loopStartTime - state.totalElapsedPaused;
  }
  return Date.now() - state.loopStartTime - state.totalElapsedPaused;
}

function getRemaining() {
  return Math.max(0, state.loopDuration - getElapsed());
}

// --- API Routes ---

app.get('/api/state', (req, res) => {
  res.json({
    ...state,
    elapsed: getElapsed(),
    remaining: getRemaining(),
    currentTask: tasks.current,
    loopProgress: (getElapsed() / state.loopDuration) * 100
  });
});

app.post('/api/task', (req, res) => {
  if (state.isComplete) return res.status(400).json({ error: 'ALL LOOPS EXHAUSTED' });
  if (tasks.current) return res.status(400).json({ error: 'TASK ALREADY ACTIVE. COMPLETE OR ABANDON FIRST.' });

  const { title, description, priority } = req.body;
  if (!title) return res.status(400).json({ error: 'TITLE REQUIRED' });

  tasks.current = {
    id: uuidv4(),
    title,
    description: description || '',
    priority: priority || 'STANDARD',
    createdAt: Date.now(),
    loopNumber: state.loopNumber
  };
  persist();
  res.json({ success: true, task: tasks.current });
});

app.put('/api/task/:id/complete', (req, res) => {
  if (!tasks.current || tasks.current.id !== req.params.id) {
    return res.status(404).json({ error: 'NO ACTIVE TASK WITH THAT ID' });
  }
  tasks.current.completedAt = Date.now();
  tasks.current.status = 'COMPLETED';
  tasks.history.push(tasks.current);
  tasks.current = null;
  persist();
  res.json({ success: true });
});

app.delete('/api/task/:id', (req, res) => {
  if (!tasks.current || tasks.current.id !== req.params.id) {
    return res.status(404).json({ error: 'NO ACTIVE TASK WITH THAT ID' });
  }
  tasks.current.abandonedAt = Date.now();
  tasks.current.status = 'ABANDONED';
  tasks.history.push(tasks.current);
  tasks.current = null;
  persist();
  res.json({ success: true });
});

app.get('/api/logs', (req, res) => {
  res.json(logs);
});

app.post('/api/logs', upload.single('video'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'NO VIDEO FILE' });

  const entry = {
    id: uuidv4(),
    loopNumber: state.loopNumber,
    filename: req.file.filename,
    originalName: req.file.originalname,
    size: req.file.size,
    note: req.body.note || '',
    createdAt: Date.now()
  };

  logs.entries.push(entry);
  persist();
  res.json({ success: true, entry });
});

app.delete('/api/logs/:id', (req, res) => {
  const idx = logs.entries.findIndex(e => e.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'LOG NOT FOUND' });

  const entry = logs.entries[idx];
  const filePath = path.join(__dirname, 'uploads', entry.filename);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  logs.entries.splice(idx, 1);
  persist();
  res.json({ success: true });
});

app.post('/api/loop/advance', (req, res) => {
  if (state.loopNumber >= state.maxLoops) {
    state.isComplete = true;
    persist();
    return res.json({ success: true, message: 'FINAL LOOP COMPLETED. PROTOCOL TERMINATED.', terminated: true });
  }

  if (tasks.current) {
    tasks.current.status = 'EXPIRED';
    tasks.current.expiredAt = Date.now();
    tasks.history.push(tasks.current);
    tasks.current = null;
  }

  state.loopNumber += 1;
  state.loopStartTime = Date.now();
  state.totalElapsedPaused = 0;
  state.isPaused = false;
  state.pausedAt = null;
  state.resetTime = Date.now();
  persist();
  res.json({ success: true, state });
});

app.post('/api/loop/reset', (req, res) => {
  state = getDefaultState();
  tasks = getDefaultTasks();
  logs = getDefaultLogs();
  persist();
  res.json({ success: true, state });
});

app.post('/api/loop/pause', (req, res) => {
  if (state.isPaused) return res.status(400).json({ error: 'ALREADY PAUSED' });
  state.isPaused = true;
  state.pausedAt = Date.now();
  persist();
  res.json({ success: true });
});

app.post('/api/loop/resume', (req, res) => {
  if (!state.isPaused) return res.status(400).json({ error: 'NOT PAUSED' });
  state.totalElapsedPaused += Date.now() - state.pausedAt;
  state.isPaused = false;
  state.pausedAt = null;
  persist();
  res.json({ success: true });
});

app.get('/api/history', (req, res) => {
  res.json({ tasks: tasks.history, logs: logs.entries });
});

app.listen(PORT, () => {
  console.log(`\n  ╔══════════════════════════════════════════╗`);
  console.log(`  ║   TEMPORAL RECURSION PROTOCOL v1.0       ║`);
  console.log(`  ║   LOOP MANAGEMENT SYSTEM ACTIVE          ║`);
  console.log(`  ║   STATUS: OPERATIONAL                    ║`);
  console.log(`  ║   PORT: ${PORT}                            ║`);
  console.log(`  ╚══════════════════════════════════════════╝\n`);
});
