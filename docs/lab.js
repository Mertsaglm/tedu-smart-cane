'use strict';
const byId = id => document.getElementById(id);
let mode = 'recorded';
let recording = [];
let timer = null;
let port = null;
let reader = null;
let liveTask = null;
let lastFrameAt = 0;
const stateText = ['Not detected', 'Valid target', 'No target reported', 'Invalid / stale reading'];
const bandNames = ['Inactive', 'Far', 'Medium', 'Near'];
const periods = [0, 850, 520, 280];

function showFrame(frame) {
  const [ms, armed, band, upper, upperState, lower, lowerState, imu] = frame;
  const upperValid = upperState === 1 && upper > 0;
  const lowerValid = lowerState === 1 && lower > 0;
  const valid = [upperValid ? upper : Infinity, lowerValid ? lower : Infinity];
  const nearest = Math.min(...valid);
  byId('upper-value').textContent = upperValid ? upper + ' mm' : '—';
  byId('lower-value').textContent = lowerValid ? lower + ' mm' : '—';
  byId('upper-state').textContent = stateText[upperState] || 'Unavailable';
  byId('lower-state').textContent = stateText[lowerState] || 'Unavailable';
  byId('nearest').textContent = Number.isFinite(nearest) ? nearest + ' mm' : '—';
  byId('imu-value').textContent = imu === 1 ? 'Online' : '—';
  byId('imu-state').textContent = mode === 'simulation' ? 'Motion input not simulated' :
    imu === 1 ? 'Valid motion reading' : 'No valid IMU reading';
  const activeBand = armed && band >= 1 && band <= 3 ? band : 0;
  byId('armed-pill').textContent = armed ? 'Armed' : 'Disarmed';
  byId('band-name').textContent = bandNames[activeBand];
  byId('pulse-period').textContent = activeBand ? periods[activeBand] + ' ms' : '—';
  byId('band-description').textContent = activeBand ? 'Command interval for this distance band.' :
    armed ? 'No alert band selected.' : 'Alert output is disabled.';
  byId('alert-display').classList.toggle('active', activeBand > 0);
  document.querySelectorAll('[data-band]').forEach(el => el.classList.toggle('selected', Number(el.dataset.band) === activeBand));
}

function clearFrame(message) {
  showFrame([0, 0, 0, 0, -1, 0, -1, 0]);
  byId('imu-state').textContent = message;
  byId('armed-pill').textContent = 'Unknown';
  byId('band-description').textContent = message;
}

function stopPlayback() {
  clearInterval(timer);
  timer = null;
  byId('play').textContent = 'Play recording';
}

function showRecorded(index) {
  if (!recording[index]) return;
  byId('frame').value = index;
  byId('sample-index').value = (index + 1) + ' / ' + recording.length;
  byId('device-time').textContent = 'Device time ' + recording[index][0] + ' ms';
  showFrame(recording[index]);
}

function simulate() {
  const upper = Number(byId('upper-distance').value);
  const lower = Number(byId('lower-distance').value);
  const limit = Number(byId('range').value);
  const armed = Number(byId('armed').checked);
  const nearest = Math.min(upper, lower);
  const band = !armed || nearest > limit ? 0 : nearest <= Math.floor(limit / 3) ? 3 :
    nearest <= Math.floor(limit * 2 / 3) ? 2 : 1;
  byId('upper-out').value = upper + ' mm';
  byId('lower-out').value = lower + ' mm';
  showFrame([0, armed, band, upper, 1, lower, 1, 0]);
}

async function disconnect() {
  if (reader) await reader.cancel().catch(() => {});
  if (liveTask) await liveTask.catch(() => {});
}

async function chooseMode(next) {
  stopPlayback();
  if (mode === 'live' && next !== 'live') await disconnect();
  mode = next;
  document.querySelectorAll('[data-mode]').forEach(el => el.setAttribute('aria-pressed', String(el.dataset.mode === mode)));
  ['record', 'sim', 'live'].forEach((id, i) => byId(id + '-controls').hidden = mode !== ['recorded', 'simulation', 'live'][i]);
  const desc = {
    recorded: ['Recorded · 22 Dec', 'Replay genuine v0.3.1 telemetry from our USB bench test. Explore recorded distances and device states at 10 samples per second.'],
    simulation: ['Simulated inputs', 'Adjust two virtual targets and the alert range to explore the firmware’s three distance bands. The upper-sensor heatmap remains a recorded experiment.'],
    live: ['USB serial · local', 'Read normal ToF CSV frames directly from the connected ESP32. The browser reads telemetry locally and sends no control commands.']
  };
  byId('source-badge').textContent = desc[mode][0];
  byId('mode-description').textContent = desc[mode][1];
  if (mode === 'recorded') {
    if (recording.length) showRecorded(Number(byId('frame').value));
    else clearFrame('Recording unavailable');
  }
  if (mode === 'simulation') simulate();
  if (mode === 'live') clearFrame('Connect the prototype to receive telemetry.');
}

function parseFrame(line) {
  const c = line.trim().split(',');
  if (c.length !== 25 || c[1] !== 'T' || !/^\d+$/.test(c[0])) return null;
  const values = [0, 2, 3, 4, 5, 7, 8, 18].map(i => Number(c[i]));
  if (!values.every(Number.isInteger) || c.some(v => v === '')) return null;
  if (![0,1].includes(values[1]) || values[2] < 0 || values[2] > 3 ||
      values[3] < 0 || values[5] < 0 || values[4] < 0 || values[4] > 3 ||
      values[6] < 0 || values[6] > 3 || ![0,1].includes(values[7])) return null;
  return values;
}

async function readSerial() {
  try {
    await port.open({baudRate: 115200});
    byId('disconnect').disabled = false;
    byId('connection').textContent = 'Connected. Waiting for normal ToF CSV frames.';
    reader = port.readable.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    while (true) {
      const {value, done} = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, {stream: true});
      const lines = buffer.split('\n');
      buffer = lines.pop();
      if (buffer.length > 8192) buffer = '';
      for (const line of lines) {
        const frame = parseFrame(line);
        if (!frame || mode !== 'live') continue;
        lastFrameAt = Date.now();
        showFrame(frame);
        byId('connection').textContent = 'Receiving telemetry · device time ' + frame[0] + ' ms';
      }
    }
    byId('connection').textContent = 'USB serial disconnected.';
  } catch (error) {
    byId('connection').textContent = 'Serial connection ended: ' + error.message;
  } finally {
    if (reader) { reader.releaseLock(); reader = null; }
    try { await port.close(); } catch {}
    port = null;
    liveTask = null;
    byId('connect').disabled = !('serial' in navigator);
    byId('disconnect').disabled = true;
    if (mode === 'live') clearFrame('USB serial disconnected.');
  }
}

byId('connect').addEventListener('click', async () => {
  byId('connect').disabled = true;
  try {
    port = await navigator.serial.requestPort();
    if (mode !== 'live') { port = null; return; }
    lastFrameAt = 0;
    liveTask = readSerial();
    await liveTask;
  } catch (error) {
    byId('connection').textContent = 'Could not select a port: ' + error.message;
  } finally { byId('connect').disabled = !('serial' in navigator); }
});
byId('disconnect').addEventListener('click', disconnect);
if (!('serial' in navigator)) {
  byId('connect').disabled = true;
  byId('connection').textContent = 'Web Serial is unavailable in this browser. Use Chrome or Edge over HTTPS or localhost, or try recorded playback.';
}
setInterval(() => {
  if (mode === 'live' && lastFrameAt && Date.now() - lastFrameAt > 1500) {
    clearFrame('No recent ToF CSV frame.');
    byId('connection').textContent = 'No recent CSV data. Check the serial mode or connection.';
  }
}, 500);

document.querySelectorAll('[data-mode]').forEach(el => el.addEventListener('click', () => chooseMode(el.dataset.mode)));
['upper-distance', 'lower-distance', 'range', 'armed'].forEach(id => byId(id).addEventListener('input', simulate));
byId('frame').addEventListener('input', () => { stopPlayback(); showRecorded(Number(byId('frame').value)); });
byId('play').addEventListener('click', () => {
  if (timer) { stopPlayback(); return; }
  if (Number(byId('frame').value) === recording.length - 1) showRecorded(0);
  byId('play').textContent = 'Pause recording';
  timer = setInterval(() => {
    const index = Number(byId('frame').value) + 1;
    if (index >= recording.length) { stopPlayback(); return; }
    showRecorded(index);
  }, 100);
});
const zones = [1366,1426,1624,1653,273,588,595,601,263,593,602,610,227,594,605,612];
zones.forEach((value, index) => {
  const cell = document.createElement('div');
  cell.className = 'zone';
  cell.style.background = value < 350 ? '#ebbd90' : value < 800 ? '#dce9d9' : '#b2d1e2';
  const label = document.createElement('small');
  const row = Math.floor(index / 4);
  const zone = row * 4 + 3 - index % 4;
  label.textContent = 'Zone ' + String(zone).padStart(2, '0');
  cell.append(label, document.createTextNode(value + ' mm'));
  byId('heatmap').append(cell);
});
fetch('data/bench-recording.json').then(response => {
  if (!response.ok) throw new Error('Recording missing');
  return response.json();
}).then(data => {
  recording = data.rows;
  if (!recording.length) throw new Error('Empty recording');
  byId('frame').max = recording.length - 1;
  byId('frame').disabled = false;
  byId('play').disabled = false;
  if (mode === 'recorded') showRecorded(Math.max(0, recording.findIndex(row => row[4] === 1 && row[6] === 1)));
}).catch(() => {
  if (mode === 'recorded') {
    clearFrame('Recording could not be loaded.');
    byId('mode-description').textContent = 'Recording unavailable. Open the site through GitHub Pages or localhost.';
  }
});
