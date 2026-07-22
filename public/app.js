let state = null;
let timerInterval = null;
let mediaRecorder = null;
let recordedChunks = [];
let recordingStartTime = null;
let recTimerInterval = null;
let selectedPriority = 'STANDARD';
let modalCallback = null;
let cameraStream = null;

const BOOT_LINES = [
  '> INITIALIZING TEMPORAL RECURSION PROTOCOL...',
  '> LOADING CHRONOSYNAPTIC FRAMEWORK...',
  '> ESTABLISHING TEMPORAL ANCHOR... OK',
  '> CALIBRATING LOOP RESONANCE FIELD...',
  '> MEMORY PRESERVATION MODULE: ONLINE',
  '> TASK MANAGEMENT SUBSYSTEM: ONLINE',
  '> VIDEO LOG ARCHIVE: ONLINE',
  '> TEMPORAL STABILITY: 99.7%',
  '> WARNING: MAXIMUM 7 RECURSION CYCLES AUTHORIZED',
  '> CLASSIFICATION: TOP SECRET // TEMPORAL // NOFORN',
  '',
  '> PROTOCOL READY. AWAITING OPERATOR INPUT.',
  '> SYSTEM STATUS: OPERATIONAL',
  '',
  '> LAUNCHING INTERFACE...'
];

const API = {
  get: (url) => fetch(url).then(r => r.json()),
  post: (url, body) => fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  }).then(r => r.json()),
  put: (url) => fetch(url, { method: 'PUT' }).then(r => r.json()),
  delete: (url) => fetch(url, { method: 'DELETE' }).then(r => r.json())
};

// --- BOOT SEQUENCE ---
async function runBootSequence() {
  const bootText = document.getElementById('boot-text');
  const bootScreen = document.getElementById('boot-screen');
  const mainUI = document.getElementById('main-ui');

  for (let i = 0; i < BOOT_LINES.length; i++) {
    const line = BOOT_LINES[i];
    for (let j = 0; j < line.length; j++) {
      bootText.textContent += line[j];
      await sleep(12 + Math.random() * 20);
    }
    bootText.textContent += '\n';
    await sleep(80 + Math.random() * 120);
  }

  await sleep(500);

  triggerGlitch();
  bootScreen.style.transition = 'opacity 0.8s';
  bootScreen.style.opacity = '0';
  await sleep(800);
  bootScreen.classList.add('hidden');
  mainUI.classList.remove('hidden');

  await loadState();
  startTimer();
  initCamera();
}

// --- STATE MANAGEMENT ---
async function loadState() {
  state = await API.get('/api/state');
  updateUI();
  await loadLogs();
  await loadHistory();
}

function updateUI() {
  if (!state) return;

  document.getElementById('loop-number').textContent = state.loopNumber;
  document.getElementById('loop-max').textContent = state.maxLoops;
  const remaining = state.maxLoops - state.loopNumber;
  document.getElementById('loop-remaining').textContent = `${remaining} REMAINING`;

  document.getElementById('timer-loop-num').textContent = state.loopNumber;
  document.getElementById('timer-loop-of').textContent = state.maxLoops;

  const progress = Math.min(100, state.loopProgress || 0);
  document.getElementById('loop-progress-fill').style.width = `${progress}%`;

  updateTimerDisplay();

  if (state.isComplete) {
    showTermination();
    return;
  }

  const si = document.getElementById('status-indicator');
  const st = si.querySelector('.status-text');
  if (state.isPaused) {
    si.className = 'status-indicator warning';
    st.textContent = 'PAUSED';
    document.getElementById('btn-pause').textContent = 'RESUME';
    document.getElementById('timer-status').textContent = 'PAUSED';
  } else {
    si.className = 'status-indicator';
    st.textContent = 'OPERATIONAL';
    document.getElementById('btn-pause').textContent = 'PAUSE';
    document.getElementById('timer-status').textContent = 'RUNNING';
  }

  if (remaining === 0) {
    si.className = 'status-indicator danger';
    st.textContent = 'FINAL LOOP';
  }

  if (state.currentTask) {
    showActiveTask(state.currentTask);
  } else {
    showNoTask();
  }
}

function updateTimerDisplay() {
  if (!state) return;

  const remaining = Math.max(0, state.remaining);
  const hours = Math.floor(remaining / 3600000);
  const minutes = Math.floor((remaining % 3600000) / 60000);
  const seconds = Math.floor((remaining % 60000) / 1000);

  const hEl = document.getElementById('timer-hours');
  const mEl = document.getElementById('timer-minutes');
  const sEl = document.getElementById('timer-seconds');

  hEl.textContent = String(hours).padStart(2, '0');
  mEl.textContent = String(minutes).padStart(2, '0');
  sEl.textContent = String(seconds).padStart(2, '0');

  hEl.className = 'timer-value';
  mEl.className = 'timer-value';
  sEl.className = 'timer-value';

  if (remaining < 3600000) {
    hEl.classList.add('warning');
    mEl.classList.add('warning');
    sEl.classList.add('warning');
  }
  if (remaining < 600000) {
    hEl.classList.remove('warning');
    mEl.classList.remove('warning');
    sEl.classList.add('danger');
  }
  if (remaining < 60000) {
    mEl.classList.add('danger');
  }

  const elapsed = state.elapsed || 0;
  const eh = Math.floor(elapsed / 3600000);
  const em = Math.floor((elapsed % 3600000) / 60000);
  const es = Math.floor((elapsed % 60000) / 1000);
  document.getElementById('timer-elapsed').textContent =
    `${String(eh).padStart(2, '0')}:${String(em).padStart(2, '0')}:${String(es).padStart(2, '0')}`;
}

function startTimer() {
  if (timerInterval) clearInterval(timerInterval);
  timerInterval = setInterval(async () => {
    state = await API.get('/api/state');
    updateUI();
  }, 1000);
}

// --- CLOCK ---
function updateClock() {
  const now = new Date();
  document.getElementById('system-time').textContent =
    now.toLocaleTimeString('en-US', { hour12: false });
}
setInterval(updateClock, 1000);
updateClock();

// --- TASKS ---
function showNoTask() {
  document.getElementById('no-task').classList.remove('hidden');
  document.getElementById('active-task').classList.add('hidden');
  document.getElementById('btn-new-task').classList.remove('hidden');
  document.getElementById('task-form').classList.add('hidden');
  document.getElementById('task-status').textContent = 'NONE';
}

function showActiveTask(task) {
  document.getElementById('no-task').classList.add('hidden');
  document.getElementById('active-task').classList.remove('hidden');
  document.getElementById('btn-new-task').classList.add('hidden');
  document.getElementById('task-form').classList.add('hidden');
  document.getElementById('task-status').textContent = 'ACTIVE';

  const titleEl = document.getElementById('task-title');
  titleEl.textContent = task.title;

  const descEl = document.getElementById('task-desc');
  descEl.textContent = task.description || 'No additional intelligence.';

  const pEl = document.getElementById('task-priority');
  pEl.textContent = task.priority;
  pEl.className = `task-priority ${task.priority.toLowerCase()}`;
  pEl.setAttribute('data-priority', task.priority);

  const time = new Date(task.createdAt);
  document.getElementById('task-time').textContent = time.toLocaleTimeString('en-US', { hour12: false });
  document.getElementById('task-loop').textContent = task.loopNumber;
}

function toggleTaskForm() {
  const form = document.getElementById('task-form');
  const noTask = document.getElementById('no-task');
  const btn = document.getElementById('btn-new-task');

  if (form.classList.contains('hidden')) {
    form.classList.remove('hidden');
    noTask.classList.add('hidden');
    btn.classList.add('hidden');
  } else {
    form.classList.add('hidden');
    if (!state.currentTask) {
      noTask.classList.remove('hidden');
      btn.classList.remove('hidden');
    }
  }
}

function selectPriority(priority, btn) {
  selectedPriority = priority;
  document.querySelectorAll('.priority-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
}

async function submitTask() {
  const title = document.getElementById('input-task-title').value.trim();
  const desc = document.getElementById('input-task-desc').value.trim();

  if (!title) {
    shakeElement(document.getElementById('input-task-title'));
    return;
  }

  const result = await API.post('/api/task', {
    title,
    description: desc,
    priority: selectedPriority
  });

  if (result.error) {
    alert(result.error);
    return;
  }

  document.getElementById('input-task-title').value = '';
  document.getElementById('input-task-desc').value = '';
  selectedPriority = 'STANDARD';
  document.querySelectorAll('.priority-btn').forEach(b => b.classList.remove('active'));
  document.querySelector('.priority-btn[data-priority="STANDARD"]').classList.add('active');

  await loadState();
  triggerGlitch();
}

async function completeTask() {
  if (!state.currentTask) return;
  await API.put(`/api/task/${state.currentTask.id}/complete`);
  await loadState();
  triggerGlitch();
}

async function abandonTask() {
  if (!state.currentTask) return;
  showModal(
    'ABANDON TASK?',
    `Are you sure you want to abandon "<strong>${state.currentTask.title}</strong>"? This action cannot be undone.`,
    async () => {
      await API.delete(`/api/task/${state.currentTask.id}`);
      await loadState();
      triggerGlitch();
    }
  );
}

// --- LOOP CONTROL ---
async function togglePause() {
  if (state.isPaused) {
    await API.post('/api/loop/resume');
  } else {
    await API.post('/api/loop/pause');
  }
  await loadState();
}

async function advanceLoop() {
  const remaining = state.maxLoops - state.loopNumber;
  showModal(
    'FORCE ADVANCE LOOP?',
    `This will immediately end loop ${state.loopNumber} and advance to the next iteration. ${remaining} loops remaining after this action. ${state.currentTask ? '<br><br><strong>WARNING: Active task will be marked as EXPIRED.</strong>' : ''}`,
    async () => {
      const result = await API.post('/api/loop/advance');
      if (result.terminated) {
        showTermination();
        return;
      }
      showLoopFlash(state.loopNumber);
      await loadState();
      triggerGlitch();
    }
  );
}

function showLoopFlash(loopNum) {
  const flash = document.getElementById('loop-reset-flash');
  document.getElementById('flash-loop-num').textContent = loopNum;
  flash.classList.remove('hidden');
  flash.style.animation = 'none';
  flash.offsetHeight;
  flash.style.animation = '';

  setTimeout(() => {
    flash.classList.add('hidden');
  }, 2800);
}

async function resetProtocol() {
  showModal(
    'FULL PROTOCOL RESET?',
    'This will reset ALL loops, tasks, and video logs. The recursion counter will return to Loop 1 of 7. This is irreversible.',
    async () => {
      await API.post('/api/loop/reset');
      document.getElementById('termination-screen').classList.add('hidden');
      document.getElementById('main-ui').classList.remove('hidden');
      await loadState();
      showLoopFlash(1);
      triggerGlitch();
    }
  );
}

function showTermination() {
  document.getElementById('main-ui').classList.add('hidden');
  document.getElementById('termination-screen').classList.remove('hidden');
  triggerGlitch();
}

// --- VIDEO LOGS ---
async function initCamera() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    cameraStream = stream;
    document.getElementById('video-preview').srcObject = stream;
  } catch (e) {
    console.log('Camera not available:', e.message);
    const preview = document.getElementById('video-preview');
    preview.poster = '';
    preview.style.background = 'linear-gradient(135deg, #0a0e17, #1a1a2e)';
  }
}

function startRecording() {
  if (!cameraStream) {
    alert('Camera not available. Use the upload option instead.');
    return;
  }

  recordedChunks = [];
  mediaRecorder = new MediaRecorder(cameraStream, { mimeType: 'video/webm' });

  mediaRecorder.ondataavailable = (e) => {
    if (e.data.size > 0) recordedChunks.push(e.data);
  };

  mediaRecorder.onstop = async () => {
    const blob = new Blob(recordedChunks, { type: 'video/webm' });
    await uploadVideoBlob(blob);
  };

  mediaRecorder.start();
  recordingStartTime = Date.now();

  document.getElementById('btn-start-record').classList.add('hidden');
  document.getElementById('btn-stop-record').classList.remove('hidden');
  document.getElementById('record-indicator').classList.remove('hidden');

  recTimerInterval = setInterval(updateRecTimer, 1000);
}

function updateRecTimer() {
  const elapsed = Math.floor((Date.now() - recordingStartTime) / 1000);
  const m = Math.floor(elapsed / 60);
  const s = elapsed % 60;
  document.getElementById('rec-time').textContent =
    `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function stopRecording() {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop();
  }

  clearInterval(recTimerInterval);
  document.getElementById('btn-start-record').classList.remove('hidden');
  document.getElementById('btn-stop-record').classList.add('hidden');
  document.getElementById('record-indicator').classList.add('hidden');
}

async function uploadVideoBlob(blob) {
  const formData = new FormData();
  formData.append('video', blob, `loop-${state.loopNumber}-log.webm`);
  formData.append('note', document.getElementById('log-note').value || '');

  try {
    const res = await fetch('/api/logs', { method: 'POST', body: formData });
    const result = await res.json();
    if (result.success) {
      document.getElementById('log-note').value = '';
      await loadLogs();
      triggerGlitch();
    }
  } catch (e) {
    console.error('Upload failed:', e);
  }
}

function triggerUpload() {
  document.getElementById('file-input').click();
}

function triggerUpload() {
  document.getElementById('file-input').click();
}

async function handleFileUpload(event) {
  const file = event.target.files[0];
  if (!file) return;

  const formData = new FormData();
  formData.append('video', file);
  formData.append('note', document.getElementById('log-note').value || '');

  try {
    const res = await fetch('/api/logs', { method: 'POST', body: formData });
    const result = await res.json();
    if (result.success) {
      document.getElementById('log-note').value = '';
      await loadLogs();
      triggerGlitch();
    }
  } catch (e) {
    console.error('Upload failed:', e);
  }

  event.target.value = '';
}

async function loadLogs() {
  const logs = await API.get('/api/logs');
  const list = document.getElementById('logs-list');
  document.getElementById('log-count').textContent = `${logs.entries.length} ENTRIES`;

  if (logs.entries.length === 0) {
    list.innerHTML = '<div class="no-logs">No video logs submitted yet.</div>';
    return;
  }

  list.innerHTML = logs.entries.slice().reverse().map(entry => {
    const time = new Date(entry.createdAt).toLocaleString('en-US', {
      hour12: false, month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
    });
    const size = (entry.size / (1024 * 1024)).toFixed(1);
    return `
      <div class="log-entry">
        <div class="log-entry-loop">L${entry.loopNumber}</div>
        <div class="log-entry-info">
          ${entry.note ? `<div class="log-note-text">${escapeHtml(entry.note)}</div>` : ''}
          <div>${time} | ${size}MB | ${entry.originalName}</div>
        </div>
        <div class="log-entry-actions">
          <button class="btn btn-ghost" onclick="playLog('${entry.filename}')">PLAY</button>
          <button class="btn btn-danger" onclick="deleteLog('${entry.id}')">DEL</button>
        </div>
      </div>
    `;
  }).join('');
}

function playLog(filename) {
  const url = `/uploads/${filename}`;
  const win = window.open('', '_blank');
  win.document.write(`
    <!DOCTYPE html>
    <html><head><title>VIDEO LOG - PLAYBACK</title>
    <style>body{margin:0;background:#000;display:flex;align-items:center;justify-content:center;height:100vh;font-family:monospace;color:#00d4ff;}
    video{max-width:90vw;max-height:85vh;}</style></head>
    <body>
    <div style="text-align:center;">
    <div style="font-size:10px;letter-spacing:4px;margin-bottom:10px;">TEMPORAL RECURSION PROTOCOL // VIDEO LOG PLAYBACK</div>
    <video controls autoplay src="${url}" style="max-width:90vw;max-height:80vh;"></video>
    </div>
    </body></html>
  `);
}

async function deleteLog(id) {
  showModal('DELETE LOG?', 'This will permanently remove this video log entry.', async () => {
    await API.delete(`/api/logs/${id}`);
    await loadLogs();
    triggerGlitch();
  });
}

// --- TASK HISTORY ---
async function loadHistory() {
  const data = await API.get('/api/history');
  const list = document.getElementById('task-history-list');

  if (data.tasks.length === 0) {
    list.innerHTML = '<div class="no-logs">No completed tasks yet.</div>';
    return;
  }

  list.innerHTML = data.tasks.slice().reverse().map(task => {
    const statusClass = (task.status || 'expired').toLowerCase();
    return `
      <div class="task-history-entry ${statusClass}">
        <span class="task-history-loop">L${task.loopNumber}</span>
        <span>${escapeHtml(task.title)}</span>
        <span style="opacity:0.6">[${task.status}]</span>
      </div>
    `;
  }).join('');
}

// --- MODAL ---
function showModal(title, body, callback) {
  document.querySelector('.modal-header').textContent = title;
  document.getElementById('modal-body').innerHTML = body;
  document.getElementById('confirm-modal').classList.remove('hidden');
  modalCallback = callback;
}

function closeModal() {
  document.getElementById('confirm-modal').classList.add('hidden');
  modalCallback = null;
}

async function confirmModal() {
  if (modalCallback) await modalCallback();
  closeModal();
}

// --- EFFECTS ---
function triggerGlitch() {
  document.body.classList.add('glitch-active');
  setTimeout(() => document.body.classList.remove('glitch-active'), 200);
}

function shakeElement(el) {
  el.style.animation = 'none';
  el.offsetHeight;
  el.style.animation = 'shake 0.4s ease';
  el.style.borderColor = 'var(--danger)';
  setTimeout(() => { el.style.borderColor = ''; el.style.animation = ''; }, 600);
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// --- KEYBOARD SHORTCUTS ---
document.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

  switch(e.key.toLowerCase()) {
    case 'p': togglePause(); break;
    case 'n': if (document.getElementById('btn-new-task').offsetParent) toggleTaskForm(); break;
    case 'escape': closeModal(); break;
  }
});

// --- CSS SHAKE ANIMATION ---
const shakeStyle = document.createElement('style');
shakeStyle.textContent = `
@keyframes shake {
  0%, 100% { transform: translateX(0); }
  20% { transform: translateX(-5px); }
  40% { transform: translateX(5px); }
  60% { transform: translateX(-3px); }
  80% { transform: translateX(3px); }
}
`;
document.head.appendChild(shakeStyle);

// --- LAUNCH ---
document.addEventListener('DOMContentLoaded', runBootSequence);
