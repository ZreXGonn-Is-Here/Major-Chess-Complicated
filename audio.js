
/* Major Chess Audio — procedural, offline-capable Web Audio */
(() => {
  const KEY = 'majorChessAudio';
  const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } })();
  let ctx = null, master = null, musicGain = null, sfxGain = null, started = false, musicTimer = null, noteIndex = 0;
  let musicOn = saved.music !== false, sfxOn = saved.sfx !== false;
  const $ = (tag, text) => { const el = document.createElement(tag); if (text) el.textContent = text; return el; };
  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC(); master = ctx.createGain(); musicGain = ctx.createGain(); sfxGain = ctx.createGain();
    master.gain.value = 0.72; musicGain.gain.value = musicOn ? 0.22 : 0; sfxGain.gain.value = sfxOn ? 0.8 : 0;
    musicGain.connect(master); sfxGain.connect(master); master.connect(ctx.destination);
  }
  function tone(freq, start, duration, type, gain, dest, endFreq) {
    const osc = ctx.createOscillator(), amp = ctx.createGain();
    osc.type = type || 'sine'; osc.frequency.setValueAtTime(freq, start);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), start + duration);
    amp.gain.setValueAtTime(0.0001, start); amp.gain.exponentialRampToValueAtTime(gain, start + 0.025);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(amp); amp.connect(dest); osc.start(start); osc.stop(start + duration + 0.03);
  }
  const chord = [[110,164.81,220],[98,146.83,196],[82.41,123.47,164.81],[92.5,138.59,185]];
  function musicStep() {
    if (!ctx || !musicOn) return;
    const now = ctx.currentTime, notes = chord[noteIndex++ % chord.length];
    notes.forEach((f,i) => tone(f, now + i*0.035, 3.6, 'sine', 0.055, musicGain, f*0.997));
    tone(notes[2]*2, now + 0.4, 1.8, 'triangle', 0.018, musicGain, notes[2]*1.5);
  }
  function startMusic() { if (!ctx || started || !musicOn) return; started = true; musicStep(); musicTimer = setInterval(musicStep, 3400); }
  function save() { try { localStorage.setItem(KEY, JSON.stringify({music:musicOn,sfx:sfxOn})); } catch {} }
  function updateButton() { if (!button) return; button.textContent = `♫ ${musicOn ? 'MUSIC ON' : 'MUSIC OFF'} · ${sfxOn ? 'SFX ON' : 'SFX OFF'}`; button.setAttribute('aria-label','Toggle Major Chess music and sound effects'); }
  function clickSound(kind='move') {
    init(); if (!ctx || !sfxOn) return;
    const t = ctx.currentTime;
    if (kind === 'capture') { tone(185,t,0.16,'triangle',0.24,sfxGain,72); tone(92,t+0.025,0.12,'sine',0.18,sfxGain,48); }
    else if (kind === 'check') { tone(660,t,0.22,'sine',0.18,sfxGain,440); tone(880,t+0.12,0.24,'sine',0.15,sfxGain,660); }
    else if (kind === 'mate') { [523,659,784,1046].forEach((f,i)=>tone(f,t+i*0.13,0.42,'sine',0.15,sfxGain,f*0.99)); }
    else { tone(260,t,0.09,'triangle',0.19,sfxGain,155); tone(520,t+0.012,0.055,'sine',0.06,sfxGain,300); }
  }
  const button = $('button'); button.type='button'; button.id='majorChessAudioToggle'; button.style.cssText='position:fixed;right:14px;bottom:14px;z-index:9999;background:rgba(8,20,17,.92);color:#e8c77e;border:1px solid #a98545;border-radius:999px;padding:10px 14px;font:600 11px/1.2 system-ui;letter-spacing:.06em;box-shadow:0 4px 18px #0008;cursor:pointer';
  document.addEventListener('DOMContentLoaded', () => { document.body.appendChild(button); updateButton(); });
  button.addEventListener('click', () => { init(); musicOn=!musicOn; sfxOn=!sfxOn; if (musicGain) musicGain.gain.setTargetAtTime(musicOn?0.22:0,ctx.currentTime,0.2); if (sfxGain) sfxGain.gain.setTargetAtTime(sfxOn?0.8:0,ctx.currentTime,0.03); if (musicOn) { if (musicTimer) clearInterval(musicTimer); started=false; startMusic(); } else { if (musicTimer) clearInterval(musicTimer); started=false; } save(); updateButton(); });
  document.addEventListener('pointerdown', () => { init(); if (ctx && musicOn) startMusic(); }, {once:true});
  window.MajorChessAudio = { move: () => clickSound('move'), capture: () => clickSound('capture'), check: () => clickSound('check'), mate: () => clickSound('mate') };
})();

