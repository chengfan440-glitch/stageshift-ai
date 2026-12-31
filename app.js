// StageShift AI front end. All agent logic lives in ./agent/* and is exercised
// by the same code paths the automated tests use — nothing on this page is
// scripted or hard-coded agent output.
import { trainFromData } from './agent/classifier.js';
import { createState, resetState } from './agent/state.js';
import { runIncident, applyPlan, currentScheduleStatus } from './agent/agent.js';

const $ = (id) => document.getElementById(id);
let scenario, classifier, state, pendingPlan = null;

function roomName(id) { return state.rooms.find((r) => r.id === id)?.name || id; }
function eventById(id) { return state.events.find((e) => e.id === id); }

function renderRooms() {
  $('rooms').innerHTML = state.rooms.map((room) => {
    const ev = state.events.find((e) => state.assignment[e.id] === room.id);
    const faults = state.faults.filter((f) => f.roomId === room.id);
    const status = currentScheduleStatus(state);
    return `<article class="room"><h3>${room.name}</h3>
      <p class="meta">Capacity ${room.capacity} · Equipment: ${room.equipment.join(', ') || 'none'}</p>
      <p class="meta"><strong>${ev ? ev.name : '—'}</strong> · ${ev ? ev.attendees : 0} attendees${ev && ev.requires.length ? ` · needs ${ev.requires.join(', ')}` : ''}</p>
      ${faults.length ? `<p class="fault">⚠ ${faults.map((f) => f.equipment + ' down').join(', ')}</p>` : '<p class="ok">✓ Equipment OK</p>'}
      <p class="meta">${status.ok ? 'All constraints satisfied' : status.violations.length + ' constraint violation(s) — replanning needed'}</p>
    </article>`;
  }).join('');
}

function addActivity(html, cls = '') {
  const li = document.createElement('li');
  if (cls) li.className = cls;
  li.innerHTML = html;
  $('activity').appendChild(li);
  const list = $('activity');
  list.scrollTop = list.scrollHeight;
}

function renderHistory() {
  $('history').innerHTML = state.history.length
    ? state.history.map((h) => `<li><strong>${h.type}</strong> — ${new Date(h.at).toLocaleTimeString()}${h.roomId ? ` · ${roomName(h.roomId)}` : ''}${h.equipment ? ` · ${h.equipment}` : ''}${h.text ? ` · “${h.text}”` : ''}</li>`).join('')
    : '<li>No events yet.</li>';
}

function showResult(text, ok) {
  $('result-card').hidden = false;
  $('result-text').textContent = text;
  $('result-text').style.color = ok === false ? 'var(--bad)' : 'var(--text)';
}

async function runAgent() {
  const roomId = $('room-select').value;
  const text = $('incident-text').value;
  $('agent-status').textContent = 'Agent thinking…';
  const result = runIncident(state, classifier, roomId, text);
  for (const t of result.trace) {
    if (t.step === 'classify') addActivity(`01 · Classified as <b>${t.label}</b> (margin ${t.margin}, evidence: ${t.evidence.join(', ') || 'none'})`);
    if (t.step === 'state_updated') addActivity(`02 · World state updated: ${t.fault}`);
    if (t.step === 'search') addActivity(`03 · Searched ${t.examined} candidate assignments, ${t.rejected} rejected by the verifier`);
    if (t.step === 'candidate_rejected') addActivity(`✕ Candidate with ${t.moves} move(s) rejected: ${t.reasons.join(' ')}`, 'rej');
    if (t.step === 'verified') addActivity(`✓ Plan verified: ${t.moves} move(s), all constraints satisfied`, 'ok');
    if (t.step === 'no_solution') addActivity('✕ No feasible schedule exists — refusing to invent one', 'bad');
    if (t.step === 'clarify') addActivity('? Report was unclear — asking for clarification, schedule unchanged', 'rej');
    if (t.step === 'duplicate') addActivity('↻ Fault already recorded — no duplicate change', 'rej');
  }
  $('proposal-card').hidden = true; pendingPlan = null;
  if (result.status === 'plan_ready') {
    pendingPlan = result.plan;
    $('proposal-card').hidden = false;
    $('proposal').innerHTML = result.changes.map((c) => `<div class="move">${c.eventName}: <b>${roomName(c.from)} → ${roomName(c.to)}</b></div>`).join('') ||
      '<p>No moves needed.</p>';
    $('verify-line').textContent = `✓ All constraints satisfied — verified by the independent verifier (examined ${result.plan.examined} candidates).`;
    showResult(result.message, true);
  } else {
    showResult(result.message, result.status === 'no_solution' ? false : true);
  }
  $('agent-status').textContent = 'Agent Ready';
  renderRooms(); renderHistory();
}

async function init() {
  scenario = await (await fetch('./data/scenario.json')).json();
  const training = await (await fetch('./data/training.json')).json();
  classifier = trainFromData(training);
  state = createState(scenario);
  $('room-select').innerHTML = state.rooms.map((r) => `<option value="${r.id}">${r.name}</option>`).join('');
  $('run-btn').addEventListener('click', runAgent);
  $('apply-btn').addEventListener('click', () => {
    if (pendingPlan && applyPlan(state, pendingPlan)) {
      addActivity('✓ Schedule applied', 'ok');
      $('proposal-card').hidden = true; pendingPlan = null;
      showResult('Schedule applied. All constraints satisfied.', true);
      renderRooms(); renderHistory();
    }
  });
  $('reset-btn').addEventListener('click', () => {
    resetState(state, scenario); pendingPlan = null;
    $('activity').innerHTML = '<li>Agent reset. Waiting for an incident report.</li>';
    $('proposal-card').hidden = true; $('result-card').hidden = true;
    $('incident-text').value = '';
    renderRooms(); renderHistory();
  });
  document.querySelectorAll('.chip').forEach((chip) => chip.addEventListener('click', () => {
    $('incident-text').value = chip.dataset.text;
    if (chip.dataset.text.includes('projector')) $('room-select').value = 'hall-a';
    if (chip.dataset.text.includes('microphone')) $('room-select').value = 'hall-b';
  }));
  renderRooms(); renderHistory();
  // Demo driver (real agent calls only): ?demo=projector runs the Hall A
  // projector incident; ?demo=projector2 then also reports Hall B's projector.
  const demo = new URLSearchParams(location.search).get('demo');
  if (demo === 'projector' || demo === 'projector2' || demo === 'projector-propose') {
    $('room-select').value = 'hall-a';
    $('incident-text').value = 'The projector stopped working and the slides are no longer visible';
    await runAgent();
    if (demo === 'projector' || demo === 'projector2') document.querySelector('#apply-btn')?.click();
    if (demo === 'projector2') {
      $('room-select').value = 'hall-b';
      $('incident-text').value = 'The projector in Hall B has also stopped working, the screen is black';
      await runAgent();
    }
  }
}

init();
