// ── Storage ──────────────────────────────────────────────────────────────────
const DB = {
  getRolls: () => JSON.parse(localStorage.getItem('rt_rolls') || '[]'),
  saveRolls: (r) => localStorage.setItem('rt_rolls', JSON.stringify(r)),
  getProfile: () => JSON.parse(localStorage.getItem('rt_profile') || '{"name":"","belt":"white"}'),
  saveProfile: (p) => localStorage.setItem('rt_profile', JSON.stringify(p)),
  getApiKey: () => localStorage.getItem('rt_api_key') || '',
  saveApiKey: (k) => localStorage.setItem('rt_api_key', k),
};

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

// ── Tabs ──────────────────────────────────────────────────────────────────────
function switchTab(name) {
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  document.getElementById('tab-' + name)?.classList.add('active');
  document.querySelector(`[data-tab="${name}"]`)?.classList.add('active');
  if (name === 'dashboard') renderDashboard();
  if (name === 'history') renderHistory();
  if (name === 'stats') renderStats();
  if (name === 'coach') checkCoachKey();
  if (name === 'settings') loadSettings();
}

document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

// ── Log Roll Form ─────────────────────────────────────────────────────────────
const positionChips = document.getElementById('position-chips');
const techniqueChipsEl = document.getElementById('technique-chips');
const techniqueInput = document.getElementById('technique-input');
let selectedPosition = '';
let selectedTechniques = [];

// Set today's date
document.getElementById('f-date').value = new Date().toISOString().slice(0, 10);

positionChips.addEventListener('click', e => {
  if (!e.target.matches('.chip')) return;
  positionChips.querySelectorAll('.chip').forEach(c => c.classList.remove('selected'));
  e.target.classList.add('selected');
  selectedPosition = e.target.dataset.val;
});

function addTechnique(val) {
  val = val.trim().toLowerCase();
  if (!val || selectedTechniques.includes(val)) return;
  selectedTechniques.push(val);
  renderTechniqueChips();
}

function renderTechniqueChips() {
  techniqueChipsEl.innerHTML = '';
  selectedTechniques.forEach(t => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip removable selected';
    chip.textContent = t;
    chip.addEventListener('click', () => {
      selectedTechniques = selectedTechniques.filter(x => x !== t);
      renderTechniqueChips();
    });
    techniqueChipsEl.appendChild(chip);
  });
}

document.getElementById('add-technique-btn').addEventListener('click', () => {
  addTechnique(techniqueInput.value);
  techniqueInput.value = '';
});

techniqueInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); addTechnique(techniqueInput.value); techniqueInput.value = ''; }
});

document.querySelectorAll('.quick-chip').forEach(btn => {
  btn.addEventListener('click', () => addTechnique(btn.dataset.val));
});

document.getElementById('clear-form-btn').addEventListener('click', resetForm);

function resetForm() {
  document.getElementById('roll-form').reset();
  document.getElementById('f-date').value = new Date().toISOString().slice(0, 10);
  positionChips.querySelectorAll('.chip').forEach(c => c.classList.remove('selected'));
  selectedPosition = '';
  selectedTechniques = [];
  renderTechniqueChips();
  document.getElementById('form-success').classList.add('hidden');
}

document.getElementById('roll-form').addEventListener('submit', e => {
  e.preventDefault();
  const roll = {
    id: uid(),
    date: document.getElementById('f-date').value,
    duration: parseInt(document.getElementById('f-duration').value) || null,
    partner: document.getElementById('f-partner').value.trim(),
    result: document.getElementById('f-result').value,
    belt: document.getElementById('f-belt').value,
    position: selectedPosition,
    techniques: [...selectedTechniques],
    notes: document.getElementById('f-notes').value.trim(),
  };
  const rolls = DB.getRolls();
  rolls.unshift(roll);
  DB.saveRolls(rolls);
  document.getElementById('form-success').classList.remove('hidden');
  setTimeout(() => document.getElementById('form-success').classList.add('hidden'), 2000);
  resetForm();
});

// ── Dashboard ─────────────────────────────────────────────────────────────────
function renderDashboard() {
  const rolls = DB.getRolls();
  const wins = rolls.filter(r => r.result === 'win').length;
  const totalTime = rolls.reduce((s, r) => s + (r.duration || 0), 0);
  const streak = calcStreak(rolls);

  document.getElementById('stat-total').textContent = rolls.length;
  document.getElementById('stat-wins').textContent = rolls.length ? Math.round(wins / rolls.length * 100) + '%' : '0%';
  document.getElementById('stat-time').textContent = totalTime >= 60 ? (totalTime / 60).toFixed(1) + 'h' : totalTime + 'm';
  document.getElementById('stat-streak').textContent = streak;

  const recentEl = document.getElementById('recent-rolls');
  recentEl.innerHTML = '';
  if (!rolls.length) {
    recentEl.innerHTML = '<div class="empty-state"><div class="empty-icon">🥋</div><p>No rolls yet. Log your first roll!</p></div>';
  } else {
    rolls.slice(0, 5).forEach(r => recentEl.appendChild(rollItem(r)));
  }

  // Top techniques
  const techMap = {};
  rolls.forEach(r => r.techniques.forEach(t => { techMap[t] = (techMap[t] || 0) + 1; }));
  const sorted = Object.entries(techMap).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const max = sorted[0]?.[1] || 1;
  const topEl = document.getElementById('top-techniques');
  topEl.innerHTML = '';
  if (!sorted.length) {
    topEl.innerHTML = '<p class="hint">No techniques logged yet.</p>';
  } else {
    sorted.forEach(([name, count]) => {
      topEl.innerHTML += `
        <div class="technique-row">
          <span class="technique-name">${cap(name)}</span>
          <div class="technique-bar-bg"><div class="technique-bar" style="width:${count/max*100}%"></div></div>
          <span class="technique-count">${count}</span>
        </div>`;
    });
  }
}

function calcStreak(rolls) {
  if (!rolls.length) return 0;
  const dates = [...new Set(rolls.map(r => r.date))].sort().reverse();
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  if (dates[0] !== today && dates[0] !== yesterday) return 0;
  let streak = 1;
  for (let i = 1; i < dates.length; i++) {
    const diff = (new Date(dates[i - 1]) - new Date(dates[i])) / 86400000;
    if (diff === 1) streak++;
    else break;
  }
  return streak;
}

// ── History ───────────────────────────────────────────────────────────────────
function renderHistory() {
  const search = document.getElementById('history-search').value.toLowerCase();
  const resultFilter = document.getElementById('history-result-filter').value;
  const sort = document.getElementById('history-sort').value;

  let rolls = DB.getRolls();
  if (search) rolls = rolls.filter(r =>
    (r.partner || '').toLowerCase().includes(search) ||
    (r.notes || '').toLowerCase().includes(search) ||
    r.techniques.some(t => t.includes(search))
  );
  if (resultFilter) rolls = rolls.filter(r => r.result === resultFilter);
  rolls = sort === 'oldest' ? rolls.slice().reverse() : rolls;

  const el = document.getElementById('history-list');
  el.innerHTML = '';
  if (!rolls.length) {
    el.innerHTML = '<div class="empty-state"><div class="empty-icon">📋</div><p>No rolls found.</p></div>';
    return;
  }
  rolls.forEach(r => el.appendChild(rollItem(r)));
}

['history-search', 'history-result-filter', 'history-sort'].forEach(id => {
  document.getElementById(id).addEventListener('input', renderHistory);
});

// ── Roll Item (shared) ────────────────────────────────────────────────────────
function rollItem(roll) {
  const div = document.createElement('div');
  div.className = 'roll-item';
  const badgeClass = { win: 'badge-win', loss: 'badge-loss', draw: 'badge-draw' }[roll.result];
  div.innerHTML = `
    <span class="roll-result-badge ${badgeClass}">${roll.result}</span>
    <div class="roll-info">
      <div class="roll-partner">${roll.partner || 'Open Roll'}</div>
      <div class="roll-meta">${formatDate(roll.date)}${roll.duration ? ' · ' + roll.duration + ' min' : ''}${roll.position ? ' · from ' + cap(roll.position) : ''}</div>
      ${roll.techniques.length ? `<div class="roll-techniques">${roll.techniques.map(cap).join(', ')}</div>` : ''}
    </div>
    <span class="roll-date">${roll.date}</span>
  `;
  div.addEventListener('click', () => openEditModal(roll.id));
  return div;
}

// ── Edit Modal ────────────────────────────────────────────────────────────────
let editingId = null;
let editTechniques = [];

function openEditModal(id) {
  const rolls = DB.getRolls();
  const roll = rolls.find(r => r.id === id);
  if (!roll) return;
  editingId = id;
  editTechniques = [...roll.techniques];

  const form = document.getElementById('edit-form');
  form.innerHTML = `
    <div class="form-row">
      <div class="form-group"><label>Date</label><input type="date" id="ef-date" value="${roll.date}" /></div>
      <div class="form-group"><label>Duration (min)</label><input type="number" id="ef-duration" value="${roll.duration || ''}" min="1" max="120" /></div>
    </div>
    <div class="form-group"><label>Partner</label><input type="text" id="ef-partner" value="${roll.partner || ''}" /></div>
    <div class="form-row">
      <div class="form-group"><label>Result</label>
        <select id="ef-result">
          <option value="win"${roll.result==='win'?' selected':''}>Win</option>
          <option value="loss"${roll.result==='loss'?' selected':''}>Loss</option>
          <option value="draw"${roll.result==='draw'?' selected':''}>Draw</option>
        </select>
      </div>
    </div>
    <div class="form-group"><label>Notes</label><textarea id="ef-notes" rows="3">${roll.notes || ''}</textarea></div>
    <div class="form-group"><label>Techniques</label>
      <div class="technique-input-row">
        <input type="text" id="ef-tech-input" placeholder="Add technique..." />
        <button type="button" class="btn btn-secondary" id="ef-add-tech">Add</button>
      </div>
      <div class="chip-group mt-sm" id="ef-tech-chips"></div>
    </div>
  `;
  renderEditTechChips();
  document.getElementById('ef-add-tech').addEventListener('click', () => {
    const v = document.getElementById('ef-tech-input').value.trim().toLowerCase();
    if (v && !editTechniques.includes(v)) { editTechniques.push(v); renderEditTechChips(); }
    document.getElementById('ef-tech-input').value = '';
  });
  document.getElementById('edit-modal').classList.remove('hidden');
}

function renderEditTechChips() {
  const el = document.getElementById('ef-tech-chips');
  if (!el) return;
  el.innerHTML = '';
  editTechniques.forEach(t => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip removable selected';
    chip.textContent = t;
    chip.addEventListener('click', () => { editTechniques = editTechniques.filter(x => x !== t); renderEditTechChips(); });
    el.appendChild(chip);
  });
}

document.getElementById('cancel-edit-btn').addEventListener('click', () => {
  document.getElementById('edit-modal').classList.add('hidden');
});

document.getElementById('save-edit-btn').addEventListener('click', () => {
  const rolls = DB.getRolls();
  const idx = rolls.findIndex(r => r.id === editingId);
  if (idx === -1) return;
  rolls[idx] = {
    ...rolls[idx],
    date: document.getElementById('ef-date').value,
    duration: parseInt(document.getElementById('ef-duration').value) || null,
    partner: document.getElementById('ef-partner').value.trim(),
    result: document.getElementById('ef-result').value,
    notes: document.getElementById('ef-notes').value.trim(),
    techniques: [...editTechniques],
  };
  DB.saveRolls(rolls);
  document.getElementById('edit-modal').classList.add('hidden');
  renderHistory();
  renderDashboard();
});

document.getElementById('delete-roll-btn').addEventListener('click', () => {
  if (!confirm('Delete this roll?')) return;
  const rolls = DB.getRolls().filter(r => r.id !== editingId);
  DB.saveRolls(rolls);
  document.getElementById('edit-modal').classList.add('hidden');
  renderHistory();
  renderDashboard();
});

document.getElementById('edit-modal').addEventListener('click', e => {
  if (e.target === document.getElementById('edit-modal')) document.getElementById('edit-modal').classList.add('hidden');
});

// ── Stats ─────────────────────────────────────────────────────────────────────
let chartInstances = {};

function renderStats() {
  const rolls = DB.getRolls();

  // Destroy old charts
  Object.values(chartInstances).forEach(c => c.destroy());
  chartInstances = {};

  if (!rolls.length) return;

  // Results over time (last 12 weeks)
  const weekMap = {};
  rolls.forEach(r => {
    const d = new Date(r.date);
    const week = getWeekKey(d);
    if (!weekMap[week]) weekMap[week] = { win: 0, loss: 0, draw: 0 };
    weekMap[week][r.result]++;
  });
  const weekKeys = Object.keys(weekMap).sort().slice(-12);
  chartInstances.results = new Chart(document.getElementById('chart-results'), {
    type: 'bar',
    data: {
      labels: weekKeys,
      datasets: [
        { label: 'Wins', data: weekKeys.map(k => weekMap[k].win), backgroundColor: 'rgba(34,197,94,0.7)' },
        { label: 'Losses', data: weekKeys.map(k => weekMap[k].loss), backgroundColor: 'rgba(239,68,68,0.7)' },
        { label: 'Draws', data: weekKeys.map(k => weekMap[k].draw), backgroundColor: 'rgba(160,174,192,0.4)' },
      ],
    },
    options: chartOpts('bar'),
  });

  // Technique frequency (top 10)
  const techMap = {};
  rolls.forEach(r => r.techniques.forEach(t => { techMap[t] = (techMap[t] || 0) + 1; }));
  const sorted = Object.entries(techMap).sort((a, b) => b[1] - a[1]).slice(0, 10);
  chartInstances.techniques = new Chart(document.getElementById('chart-techniques'), {
    type: 'bar',
    data: {
      labels: sorted.map(([t]) => cap(t)),
      datasets: [{ label: 'Uses', data: sorted.map(([, c]) => c), backgroundColor: 'rgba(79,110,247,0.7)' }],
    },
    options: { ...chartOpts('bar'), indexAxis: 'y' },
  });

  // Mat time per week
  const timeMap = {};
  rolls.forEach(r => {
    if (!r.duration) return;
    const week = getWeekKey(new Date(r.date));
    timeMap[week] = (timeMap[week] || 0) + r.duration;
  });
  const timeKeys = Object.keys(timeMap).sort().slice(-12);
  chartInstances.time = new Chart(document.getElementById('chart-time'), {
    type: 'line',
    data: {
      labels: timeKeys,
      datasets: [{ label: 'Minutes', data: timeKeys.map(k => timeMap[k]), borderColor: '#4f6ef7', backgroundColor: 'rgba(79,110,247,0.1)', fill: true, tension: 0.3 }],
    },
    options: chartOpts('line'),
  });

  // Pie
  const wins = rolls.filter(r => r.result === 'win').length;
  const losses = rolls.filter(r => r.result === 'loss').length;
  const draws = rolls.filter(r => r.result === 'draw').length;
  chartInstances.pie = new Chart(document.getElementById('chart-pie'), {
    type: 'doughnut',
    data: {
      labels: ['Wins', 'Losses', 'Draws'],
      datasets: [{ data: [wins, losses, draws], backgroundColor: ['rgba(34,197,94,0.8)', 'rgba(239,68,68,0.8)', 'rgba(160,174,192,0.5)'] }],
    },
    options: { plugins: { legend: { labels: { color: '#e8eaf0' } } } },
  });
}

function chartOpts(type) {
  const base = {
    plugins: { legend: { labels: { color: '#e8eaf0', font: { size: 11 } } } },
    scales: {
      x: { ticks: { color: '#8892b0', font: { size: 10 } }, grid: { color: 'rgba(46,51,80,0.6)' } },
      y: { ticks: { color: '#8892b0', font: { size: 10 } }, grid: { color: 'rgba(46,51,80,0.6)' } },
    },
    responsive: true,
    maintainAspectRatio: true,
  };
  return base;
}

function getWeekKey(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(d.setDate(diff));
  return monday.toISOString().slice(0, 10);
}

// ── AI Coach ──────────────────────────────────────────────────────────────────
const chatMessages = document.getElementById('chat-messages');
const chatInput = document.getElementById('chat-input');
let chatHistory = [];

function checkCoachKey() {
  const key = DB.getApiKey();
  const banner = document.getElementById('coach-no-key');
  if (!key) banner.classList.remove('hidden');
  else banner.classList.add('hidden');
}

document.getElementById('chat-send').addEventListener('click', sendChat);
chatInput.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendChat(); }
});

document.querySelectorAll('[data-prompt]').forEach(btn => {
  btn.addEventListener('click', () => { chatInput.value = btn.dataset.prompt; sendChat(); });
});

function appendMsg(role, text) {
  const div = document.createElement('div');
  div.className = `chat-msg ${role}`;
  div.textContent = text;
  chatMessages.appendChild(div);
  chatMessages.scrollTop = chatMessages.scrollHeight;
  return div;
}

async function sendChat() {
  const key = DB.getApiKey();
  if (!key) { checkCoachKey(); return; }
  const text = chatInput.value.trim();
  if (!text) return;
  chatInput.value = '';

  appendMsg('user', text);
  chatHistory.push({ role: 'user', content: text });

  const thinking = appendMsg('assistant thinking', 'Thinking...');

  // Build system prompt with roll data context
  const rolls = DB.getRolls();
  const profile = DB.getProfile();
  const stats = buildStatsContext(rolls);
  const systemPrompt = `You are an expert BJJ (Brazilian Jiu-Jitsu) coach and trainer. You are helping ${profile.name || 'a student'} who is a ${profile.belt} belt.

Here is their training data:
${stats}

Provide actionable, specific BJJ coaching advice. Be concise but thorough. Reference their actual data when relevant.`;

  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
        'anthropic-dangerous-direct-browser-calls': 'true',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 1024,
        system: systemPrompt,
        messages: chatHistory,
      }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      thinking.textContent = `Error: ${err.error?.message || res.statusText}`;
      thinking.className = 'chat-msg assistant';
      return;
    }

    const data = await res.json();
    const reply = data.content[0].text;
    thinking.textContent = reply;
    thinking.className = 'chat-msg assistant';
    chatHistory.push({ role: 'assistant', content: reply });
  } catch (err) {
    thinking.textContent = `Network error: ${err.message}`;
    thinking.className = 'chat-msg assistant';
  }
}

function buildStatsContext(rolls) {
  if (!rolls.length) return 'No rolls logged yet.';
  const wins = rolls.filter(r => r.result === 'win').length;
  const losses = rolls.filter(r => r.result === 'loss').length;
  const draws = rolls.filter(r => r.result === 'draw').length;
  const totalTime = rolls.reduce((s, r) => s + (r.duration || 0), 0);

  const techMap = {};
  rolls.forEach(r => r.techniques.forEach(t => { techMap[t] = (techMap[t] || 0) + 1; }));
  const topTech = Object.entries(techMap).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([t, c]) => `${t} (${c}x)`).join(', ');

  const recentNotes = rolls.slice(0, 5).filter(r => r.notes).map(r => `- ${r.date}: "${r.notes}"`).join('\n');

  return `Total rolls: ${rolls.length}
Record: ${wins}W / ${losses}L / ${draws}D (${Math.round(wins/rolls.length*100)}% win rate)
Total mat time: ${totalTime} minutes
Top techniques: ${topTech || 'none logged'}
Recent notes:
${recentNotes || 'none'}`;
}

// ── Settings ──────────────────────────────────────────────────────────────────
function loadSettings() {
  const key = DB.getApiKey();
  const profile = DB.getProfile();
  document.getElementById('api-key-input').value = key ? '••••••••••••' : '';
  document.getElementById('api-key-status').textContent = key ? 'API key is set.' : 'No API key set.';
  document.getElementById('settings-name').value = profile.name || '';
  document.getElementById('settings-belt').value = profile.belt || 'white';
}

document.getElementById('save-api-key').addEventListener('click', () => {
  const val = document.getElementById('api-key-input').value.trim();
  if (val && !val.startsWith('•')) {
    DB.saveApiKey(val);
    document.getElementById('api-key-status').textContent = 'API key saved.';
  }
});

document.getElementById('save-profile').addEventListener('click', () => {
  DB.saveProfile({
    name: document.getElementById('settings-name').value.trim(),
    belt: document.getElementById('settings-belt').value,
  });
  alert('Profile saved!');
});

document.getElementById('export-btn').addEventListener('click', () => {
  const data = { rolls: DB.getRolls(), profile: DB.getProfile() };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'rolltrack-export.json';
  a.click();
});

document.getElementById('import-btn').addEventListener('click', () => {
  document.getElementById('import-file').click();
});

document.getElementById('import-file').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    try {
      const data = JSON.parse(ev.target.result);
      if (data.rolls) DB.saveRolls(data.rolls);
      if (data.profile) DB.saveProfile(data.profile);
      alert(`Imported ${data.rolls?.length || 0} rolls.`);
      renderDashboard();
    } catch { alert('Invalid file.'); }
  };
  reader.readAsText(file);
  e.target.value = '';
});

document.getElementById('clear-data-btn').addEventListener('click', () => {
  if (!confirm('Delete ALL rolls? This cannot be undone.')) return;
  DB.saveRolls([]);
  alert('All data cleared.');
  renderDashboard();
});

// ── Helpers ───────────────────────────────────────────────────────────────────
function cap(str) {
  return str ? str.charAt(0).toUpperCase() + str.slice(1) : '';
}

function formatDate(iso) {
  return new Date(iso + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// ── Init ──────────────────────────────────────────────────────────────────────
renderDashboard();
