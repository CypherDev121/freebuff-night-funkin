/* FreeBuff Night Funkin' - jeu de rythme open source (MIT).
   Securite : aucune balise HTML injectee (textContent uniquement), aucune eval,
   pseudo nettoye avant sauvegarde, aucune ressource externe. */
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const cv = $('cv');
  const ctx = cv.getContext('2d', { alpha: false });
  const W = 1280, H = 720, PI2 = Math.PI * 2;
  const FONT = '"Arial Black", "Segoe UI", Impact, sans-serif';

  const RECEP_Y = 118, OP_X = 96, PL_X = 816, LANE_GAP = 92, ARROW_SCALE = 1;
  const HIT_WIN = 0.18, SICK_WIN = 0.045, GOOD_WIN = 0.095, MISS_WIN = 0.18;

  /* ---------------- Securite : nettoyage des entrees ---------------- */
  const cleanName = (raw) => {
    let s = String(raw == null ? '' : raw).replace(/[\u0000-\u001f\u007f<>"'`&\\/]/g, '');
    s = s.replace(/\s+/g, ' ').trim().slice(0, 16);
    return s || 'JOUEUR';
  };
  const store = {
    get(k, d) {
      try { const v = localStorage.getItem('fnf_' + k); return v === null ? d : v; } catch (e) { return d; }
    },
    set(k, v) {
      try { localStorage.setItem('fnf_' + k, String(v)); } catch (e) { /* stockage indisponible */ }
    },
  };

  /* ---------------- Chansons et partitions ---------------- */
  // 16 pas par mesure (croches doubles), 0-3 = couloir gauche/bas/haut/droite, '.' = silence.
  const PAT = {
    r: '................',
    a: '0...1...2...3...',
    b: '0.0.1.1.2.2.3.3.',
    c: '1...1...0...0...',
    d: '2.3.2.3.1.0.1.0.',
    e: '3...2...1...0...',
    f: '0..1..2..3..2..1',
    g: '1.0.2.3.1.0.2.3.',
    h: '0.1.0.2.0.3.0.2.',
    i: '3.2.1.0.3.2.1.0.',
    j: '0..0..1..1..2..2',
    k: '0.1.2.3..3.2.1.0.',
    l: '2...3...0...1...',
    m: '0...2...1...3...',
    n: '3..2..1..0..0..1',
  };

  const SONGS = [
    {
      id: 'warmup', title: 'Warm Up', bpm: 112, key: 110,
      sections: [
        { side: 0, pat: ['a', 'a', 'b', 'a'] }, { side: 1, pat: ['a', 'a', 'b', 'a'] },
        { side: 0, pat: ['c', 'c', 'd', 'c'] }, { side: 1, pat: ['c', 'c', 'd', 'c'] },
        { side: 0, pat: ['e', 'e', 'f', 'e'] }, { side: 1, pat: ['e', 'e', 'f', 'e'] },
        { side: 0, pat: ['r', 'a'] }, { side: 1, pat: ['r', 'k'] },
      ],
    },
    {
      id: 'neon', title: 'Neon Rush', bpm: 140, key: 123.47,
      sections: [
        { side: 0, pat: ['a', 'b', 'h', 'a'] }, { side: 1, pat: ['a', 'b', 'h', 'a'] },
        { side: 0, pat: ['c', 'd', 'g', 'c'] }, { side: 1, pat: ['c', 'd', 'g', 'c'] },
        { side: 0, pat: ['e', 'i', 'f', 'e'] }, { side: 1, pat: ['e', 'i', 'f', 'e'] },
        { side: 0, pat: ['j', 'j', 'b', 'b'] }, { side: 1, pat: ['k', 'k', 'd', 'd'] },
        { side: 0, pat: ['r', 'a'] }, { side: 1, pat: ['r', 'g'] },
      ],
    },
    {
      id: 'frenzy', title: 'FreeBuff Frenzy', bpm: 168, key: 146.83,
      sections: [
        { side: 0, pat: ['b', 'b', 'h', 'h'] }, { side: 1, pat: ['b', 'b', 'h', 'h'] },
        { side: 0, pat: ['d', 'd', 'g', 'g'] }, { side: 1, pat: ['d', 'd', 'g', 'g'] },
        { side: 0, pat: ['i', 'f', 'k', 'c'] }, { side: 1, pat: ['i', 'f', 'k', 'c'] },
        { side: 0, pat: ['j', 'j', 'e', 'e'] }, { side: 1, pat: ['k', 'k', 'f', 'f'] },
        { side: 0, pat: ['b', 'd', 'h', 'g'] }, { side: 1, pat: ['b', 'd', 'h', 'g'] },
        { side: 0, pat: ['r', 'a'] }, { side: 1, pat: ['r', 'k'] },
      ],
    },
  ];

  function buildChart(song) {
    const beat = 60 / song.bpm;
    const notes = [];
    let bar = 0;
    for (const sec of song.sections) {
      for (let p = 0; p < sec.pat.length; p++) {
        const pat = PAT[sec.pat[p]] || PAT.r;
        const lim = Math.min(16, pat.length);
        for (let i = 0; i < lim; i++) {
          const c = pat.charCodeAt(i) - 48;
          if (c >= 0 && c <= 3) notes.push({ t: (bar * 4 + i * 0.25 + 8) * beat, lane: c, side: sec.side });
        }
        bar++;
      }
    }
    notes.sort((x, y) => x.t - y.t);
    const endTime = (bar * 4 + 8) * beat;
    return { notes, bars: bar, endTime, total: endTime + 1.8 };
  }

  /* ---------------- Synthese audio (mixage direct en Float32Array) ---------------- */
  const SR = 32000;
  let DRUMS = null;
  function makeDrums() {
    const mk = (sec) => new Float32Array(Math.ceil(sec * SR));
    const k = mk(0.26);
    let ph = 0;
    for (let i = 0; i < k.length; i++) {
      const t = i / SR;
      const f = 44 + 111 * Math.exp(-t / 0.028);
      ph += (2 * Math.PI * f) / SR;
      k[i] = Math.sin(ph) * Math.exp(-t / 0.075) * 0.95 + (t < 0.006 ? (Math.random() * 2 - 1) * 0.25 : 0);
    }
    const sn = mk(0.17);
    for (let i = 0; i < sn.length; i++) {
      const t = i / SR;
      sn[i] = ((Math.random() * 2 - 1) * 0.75 + Math.sin(2 * Math.PI * 185 * t) * 0.5) * Math.exp(-t / 0.045) * 0.55;
    }
    const hs = mk(0.05), ho = mk(0.16);
    let prev = 0;
    for (let i = 0; i < ho.length; i++) {
      const t = i / SR, n = Math.random() * 2 - 1, hp = n - prev;
      prev = n;
      if (i < hs.length) hs[i] = hp * Math.exp(-t / 0.01) * 0.22;
      ho[i] = hp * Math.exp(-t / 0.045) * 0.2;
    }
    return { k, sn, hs, ho };
  }
  function mixInto(L, s, start, gain) {
    if (start < 0) start = 0;
    const end = Math.min(L.length, start + s.length);
    for (let i = 0, j = start; j < end; i++, j++) L[j] += s[i] * gain;
  }

  function renderSong(song, chart) {
    if (!DRUMS) DRUMS = makeDrums();
    const N = Math.ceil(chart.total * SR);
    const L = new Float32Array(N);
    const beat = 60 / song.bpm, bars = chart.bars;
    const scale = [0, 3, 7, 10];
    const roots = [0, 0, 7, 5, 0, 0, 3, 10];

    // Batterie
    for (let b = 0; b < bars + 2; b++) {
      const t0 = b * 4 * beat;
      for (let q = 0; q < 4; q++) {
        const tb = t0 + q * beat;
        if (q === 0 || q === 2) mixInto(L, DRUMS.k, Math.round(tb * SR), 0.9);
        if (q === 2 && song.bpm > 130) mixInto(L, DRUMS.k, Math.round((tb + beat * 0.75) * SR), 0.8);
        if (q === 1 || q === 3) mixInto(L, DRUMS.sn, Math.round(tb * SR), 0.9);
        mixInto(L, DRUMS.hs, Math.round(tb * SR), 1);
        mixInto(L, DRUMS.hs, Math.round((tb + beat * 0.5) * SR), 0.85);
        if (b % 4 === 3 && q === 3) mixInto(L, DRUMS.ho, Math.round((tb + beat * 0.75) * SR), 1);
      }
    }

    // Basse
    for (let b = 0; b < bars + 2; b++) {
      const bf = song.key * Math.pow(2, roots[b % 8] / 12);
      for (let e = 0; e < 8; e++) {
        const oct = e === 3 || e === 6 ? 12 : 0;
        const f = bf * Math.pow(2, oct / 12);
        const len = beat * 0.44;
        const s0 = Math.round((b * 4 + e * 0.5) * beat * SR);
        const n = Math.round(len * SR);
        const w = 2 * Math.PI * f / SR;
        let p = 0;
        for (let i = 0; i < n; i++) {
          const t = i / SR;
          const env = Math.min(1, t / 0.008) * Math.exp(-t / (len * 0.65));
          p += w;
          const s = Math.sin(p) + 0.5 * Math.sin(2 * p) + 0.28 * Math.sin(3 * p) + 0.16 * Math.sin(4 * p);
          const j = s0 + i;
          if (j >= 0 && j < N) L[j] += s * env * 0.2;
        }
      }
    }

    // Nappe d'accords
    for (let b = 0; b < bars + 2; b++) {
      const bf = song.key * Math.pow(2, roots[b % 8] / 12) * 4;
      const len = beat * 3.8;
      const s0 = Math.round(b * 4 * beat * SR);
      const n = Math.round(len * SR);
      for (let m = 0; m < 4; m++) {
        const w = 2 * Math.PI * bf * Math.pow(2, scale[m] / 12) / SR;
        let p = 0;
        for (let i = 0; i < n; i++) {
          const t = i / SR;
          const env = Math.min(1, t / 0.06) * Math.min(1, (len - t) / 0.12) * 0.045;
          p += w;
          const j = s0 + i;
          if (j >= 0 && j < N) L[j] += Math.sin(p) * env;
        }
      }
    }

    // Voix (une note par fleche de la partition)
    const vlen = Math.max(0.1, beat * 0.34);
    const vn = Math.round(vlen * SR);
    for (let k = 0; k < chart.notes.length; k++) {
      const nt = chart.notes[k];
      const side = nt.side === 1;
      const f = (side ? 440 : 220) * Math.pow(2, scale[nt.lane] / 12);
      const s0 = Math.round(nt.t * SR);
      const gain = side ? 0.19 : 0.16;
      let p = 0;
      for (let i = 0; i < vn; i++) {
        const t = i / SR;
        const slide = 0.93 + 0.07 * Math.min(1, t / 0.025);
        p += (2 * Math.PI * f * slide) / SR;
        let s;
        if (side) s = (Math.sin(p) + Math.sin(3 * p) / 3 + Math.sin(5 * p) / 5 + Math.sin(7 * p) / 7) * 0.62;
        else s = (Math.sin(p) + Math.sin(2 * p) / 2 + Math.sin(3 * p) / 3 + Math.sin(4 * p) / 4 + Math.sin(5 * p) / 5) * 0.6;
        const env = Math.min(1, t / 0.01) * Math.exp(-3 * t / vlen);
        const j = s0 + i;
        if (j >= 0 && j < N) L[j] += s * env * gain;
      }
    }

    // Master : saturation douce et stereo
    const buf = ac.createBuffer(2, N, SR);
    const outL = buf.getChannelData(0), outR = buf.getChannelData(1);
    for (let i = 0; i < N; i++) {
      const x = Math.tanh(L[i] * 1.15) * 0.85;
      outL[i] = x; outR[i] = x;
    }
    return buf;
  }

  /* ---------------- Etat du jeu ---------------- */
  const G = {
    state: 'menu', busy: false, sel: 'warmup', playerName: 'JOUEUR',
    song: null, chart: null, notes: [], audioBuf: null, endTime: 1,
    songTime: 0, pausedAt: 0, speed: 1,
    score: 0, combo: 0, maxCombo: 0, health: 1, shake: 0,
    counts: { sick: 0, good: 0, bad: 0, miss: 0 },
    activeIdx: 0, judgeTxt: '', judgeCol: '#fff', judgeAt: -10,
    pressed: [false, false, false, false], hitAt: [-10, -10, -10, -10],
    player: { singLane: -1, singAt: -10 }, opp: { singLane: -1, singAt: -10 },
  };

  let ac = null, audioBuf = null, src = null, startAt = 0;
  let uiScore = -1, uiAcc = '', uiProg = -1;

  function ensureCtx() {
    if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
  }
  function startAudio(offset) {
    stopAudio();
    src = ac.createBufferSource();
    src.buffer = audioBuf;
    src.connect(ac.destination);
    src.start(0, offset);
    startAt = ac.currentTime - offset;
  }
  function stopAudio() {
    if (src) { try { src.stop(); } catch (e) { /* deja arrete */ } try { src.disconnect(); } catch (e) { /* rien */ } src = null; }
  }
  function sfx(freq) {
    if (!ac) return;
    const t = ac.currentTime;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'triangle'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.09, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.08);
  }

  function accuracy() {
    const c = G.counts; const tot = c.sick + c.good + c.bad + c.miss;
    return tot ? (c.sick + c.good * 2 / 3 + c.bad / 3) / tot : 1;
  }

  function resetStats() {
    G.score = 0; G.combo = 0; G.maxCombo = 0; G.health = 1; G.shake = 0;
    G.counts = { sick: 0, good: 0, bad: 0, miss: 0 };
    G.activeIdx = 0; G.judgeTxt = ''; G.judgeCol = '#fff'; G.judgeAt = -10;
    G.player.singLane = -1; G.player.singAt = -10; G.opp.singLane = -1; G.opp.singAt = -10;
    G.hitAt = [-10, -10, -10, -10]; G.pressed = [false, false, false, false];
    uiScore = -1; uiAcc = ''; uiProg = -1;
  }

  function miss() {
    G.combo = 0;
    G.health -= 0.075;
    G.counts.miss++;
    G.judgeTxt = 'MISS'; G.judgeCol = '#ff3b3b'; G.judgeAt = G.songTime;
    G.shake = 0.3;
    if (G.health <= 0) { G.health = 0; finish(true); }
  }

  function press(lane) {
    if (G.state !== 'playing') return;
    G.pressed[lane] = true;
    const notes = G.notes, st = G.songTime;
    let best = null, bestD = HIT_WIN;
    for (let i = G.activeIdx; i < notes.length; i++) {
      const n = notes[i];
      if (n.t > st + HIT_WIN) break;
      if (n.side !== 1 || n.lane !== lane || n.hit || n.missed) continue;
      const d = Math.abs(n.t - st);
      if (d < bestD) { bestD = d; best = n; }
    }
    if (!best) return;
    best.hit = true;
    G.player.singLane = lane; G.player.singAt = st; G.hitAt[lane] = st;
    let base, txt, col;
    if (bestD <= SICK_WIN) {
      base = 350; G.counts.sick++; G.health += 0.026; G.combo++; txt = 'SICK!!'; col = '#00e5ff';
    } else if (bestD <= GOOD_WIN) {
      base = 200; G.counts.good++; G.health += 0.016; G.combo++; txt = 'GOOD'; col = '#3ddc4c';
    } else {
      base = 100; G.counts.bad++; G.health -= 0.015; G.combo = 0; txt = 'BAD'; col = '#ffd21e';
    }
    if (G.health > 2) G.health = 2;
    G.score += Math.round(base * (1 + Math.min(G.combo, 50) * 0.012));
    if (G.combo > G.maxCombo) G.maxCombo = G.combo;
    G.judgeTxt = txt; G.judgeCol = col; G.judgeAt = st;
    sfx(bestD <= SICK_WIN ? 880 : bestD <= GOOD_WIN ? 660 : 440);
  }

  /* ---------------- Ecrans et navigation ---------------- */
  const SCREENS = ['menu', 'sub', 'pause', 'results', 'loading'];
  function show(id) {
    for (let i = 0; i < SCREENS.length; i++) {
      const el = $(SCREENS[i]);
      if (SCREENS[i] === id) el.classList.remove('hide'); else el.classList.add('hide');
    }
  }
  function refreshBests() {
    for (let i = 0; i < SONGS.length; i++) {
      const s = SONGS[i];
      const el = document.querySelector('[data-best="' + s.id + '"]');
      if (!el) continue;
      const best = parseInt(store.get('best_' + s.id, '0'), 10) || 0;
      el.textContent = 'Meilleur : ' + (best > 0 ? String(best) : '—');
    }
  }
  function toMenu() {
    stopAudio();
    G.state = 'menu'; G.song = null; G.notes = []; G.activeIdx = 0; subKind = '';
    $('hud').classList.add('hide');
    $('touch').classList.add('hide');
    refreshBests();
    refreshPlaySub();
    show('menu');
  }

  /* ---------------- Menu principal (style FNF) ---------------- */
  const ACTIONS = ['play', 'songs', 'options', 'credits'];
  let menuIdx = 0;
  let subKind = '';
  function selectMenu(idx) {
    if (idx < 0) idx = ACTIONS.length - 1;
    if (idx >= ACTIONS.length) idx = 0;
    menuIdx = idx;
    const items = $('menuList').querySelectorAll('.m-item');
    for (let i = 0; i < items.length; i++) items[i].classList.toggle('sel', i === idx);
  }
  function activate(act) {
    if (act === 'play') { start(G.sel); return; }
    openSub(act);
  }
  function openSub(kind) {
    if (kind !== 'songs' && kind !== 'options' && kind !== 'credits') return;
    subKind = kind;
    $('subTitle').textContent = kind === 'songs' ? 'CHANSONS' : kind === 'options' ? 'OPTIONS' : 'CRÉDITS';
    $('songList').classList.toggle('hide', kind !== 'songs');
    $('subOptions').classList.toggle('hide', kind !== 'options');
    $('subCredits').classList.toggle('hide', kind !== 'credits');
    show('sub');
  }
  function closeSub() {
    subKind = '';
    show('menu');
  }
  function refreshPlaySub() {
    let song = SONGS[0];
    for (let i = 0; i < SONGS.length; i++) if (SONGS[i].id === G.sel) song = SONGS[i];
    $('playSub').textContent = song.title.toUpperCase() + ' · ' + song.bpm + ' BPM';
  }
  function pause() {
    if (G.state !== 'playing') return;
    G.state = 'paused';
    G.pausedAt = G.songTime;
    stopAudio();
    show('pause');
  }
  function resume() {
    if (G.state !== 'paused') return;
    ensureCtx();
    startAudio(G.pausedAt);
    G.state = 'playing';
    show('');
  }

  function finish(failed) {
    if (G.state !== 'playing') return;
    stopAudio();
    G.state = 'results';
    const acc = accuracy();
    const rank = failed ? 'F' : acc >= 0.96 ? 'S' : acc >= 0.9 ? 'A' : acc >= 0.8 ? 'B' : acc >= 0.65 ? 'C' : 'D';
    $('resTitle').textContent = failed ? 'GAME OVER' : 'SONG CLEARED !';
    const rk = $('resRank');
    rk.textContent = rank;
    rk.dataset.rank = rank;
    $('resName').textContent = 'JOUEUR : ' + G.playerName;
    $('resScore').textContent = String(G.score);
    $('resCombo').textContent = G.maxCombo + 'x';
    $('resAcc').textContent = Math.round(acc * 100) + '%';
    $('resSick').textContent = String(G.counts.sick);
    $('resGood').textContent = String(G.counts.good);
    $('resBad').textContent = String(G.counts.bad);
    $('resMiss').textContent = String(G.counts.miss);
    if (!failed && G.song) {
      const key = 'best_' + G.song.id;
      const prev = parseInt(store.get(key, '0'), 10) || 0;
      if (G.score > prev) store.set(key, G.score);
    }
    $('touch').classList.add('hide');
    show('results');
  }

  async function start(songId) {
    if (G.busy) return;
    let song = SONGS[0];
    for (let i = 0; i < SONGS.length; i++) if (SONGS[i].id === songId) song = SONGS[i];
    G.busy = true;
    try {
      ensureCtx();
      if (ac.state !== 'running') {
        const ok = await Promise.race([ac.resume().then(() => true), new Promise((r) => setTimeout(() => r(false), 500))]);
        if (!ok && ac.state !== 'running') { toMenu(); return; }
      }
      const nameInput = $('nameInput');
      G.playerName = cleanName(nameInput.value);
      nameInput.value = G.playerName;
      store.set('name', G.playerName);
      stopAudio();
      $('hud').classList.add('hide');
      $('touch').classList.add('hide');
      show('loading');
      $('loadTxt').textContent = 'CHARGEMENT DE ' + song.title.toUpperCase() + '...';
      if (!G.chart || G.chart.songId !== song.id) {
        await new Promise((r) => setTimeout(r, 20));
        const chart = buildChart(song);
        chart.songId = song.id;
        const buf = renderSong(song, chart);
        G.chart = chart;
        audioBuf = buf;
      }
      G.song = song;
      G.notes = G.chart.notes.map((n) => ({ t: n.t, lane: n.lane, side: n.side, hit: false, missed: false }));
      G.endTime = G.chart.endTime;
      G.sel = song.id;
      G.songTime = 0;
      resetStats();
      startAudio(0);
      G.state = 'playing';
      $('hudTitle').textContent = song.title.toUpperCase() + ' · ' + song.bpm + ' BPM';
      show('');
      $('hud').classList.remove('hide');
      $('touch').classList.remove('hide');
    } catch (err) {
      $('loadTxt').textContent = 'ERREUR DE CHARGEMENT. RETOUR AU MENU...';
      setTimeout(toMenu, 1200);
    } finally {
      G.busy = false;
    }
  }

  /* ---------------- Mise a jour ---------------- */
  function update(dt) {
    if (G.state === 'playing') {
      G.songTime = ac.currentTime - startAt;
      const notes = G.notes, st = G.songTime;
      while (G.state === 'playing' && G.activeIdx < notes.length && notes[G.activeIdx].t < st - 0.25) {
        const n = notes[G.activeIdx++];
        if (n.side === 1 && !n.hit && !n.missed) { n.missed = true; miss(); }
        else if (n.side === 0 && !n.hit) { n.hit = true; G.opp.singAt = st; G.opp.singLane = n.lane; }
      }
      for (let i = G.activeIdx; G.state === 'playing' && i < notes.length; i++) {
        const n = notes[i];
        if (n.t > st + 0.3) break;
        if (n.hit || n.missed) continue;
        if (n.side === 0) {
          if (n.t <= st) { n.hit = true; G.opp.singAt = st; G.opp.singLane = n.lane; }
        } else if (st - n.t > MISS_WIN) {
          n.missed = true;
          miss();
        }
      }
      if (G.state === 'playing' && st >= G.endTime) finish(false);
      if (G.state === 'playing') syncHud();
    } else if (G.state === 'menu') {
      G.songTime += dt;
      if (G.songTime > 1000) G.songTime = 0;
    }
    if (G.shake > 0) G.shake = Math.max(0, G.shake - dt);
  }

  function syncHud() {
    if (G.score !== uiScore) { uiScore = G.score; $('hudScore').textContent = String(G.score); }
    const a = Math.round(accuracy() * 100) + '%';
    if (a !== uiAcc) { uiAcc = a; $('hudAcc').textContent = a; }
    const p = Math.max(0, Math.min(100, Math.round((G.songTime / G.endTime) * 100)));
    if (p !== uiProg) { uiProg = p; $('hudProg').style.width = p + '%'; }
  }

  /* ---------------- Dessin ---------------- */
  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function fillStroke(fill, lw) {
    ctx.fillStyle = fill; ctx.fill();
    ctx.lineWidth = lw || 8; ctx.strokeStyle = '#0d0d12'; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
  }

  function drawBg() {
    ctx.fillStyle = '#2a1b33'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(130, 60, 150, 0.10)'; ctx.beginPath(); ctx.arc(600, 220, 420, 0, PI2); ctx.fill();
    // briques
    ctx.strokeStyle = 'rgba(0,0,0,0.30)'; ctx.lineWidth = 5;
    for (let y = -8; y < 566; y += 68) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(1090, y); ctx.stroke(); }
    for (let r = 0; r < 9; r++) {
      const y0 = r * 68 - 8, y1 = y0 + 68;
      const off = (r % 2) ? 80 : 0;
      for (let x = off; x < 1090; x += 160) { ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke(); }
    }
    // rideau
    ctx.fillStyle = '#6f1735';
    ctx.beginPath(); ctx.moveTo(1140, 0); ctx.quadraticCurveTo(1080, 280, 1100, 565); ctx.lineTo(W, 565); ctx.lineTo(W, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#4a0d23'; ctx.lineWidth = 10;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(1180 + i * 34, 0); ctx.quadraticCurveTo(1140 + i * 34, 280, 1150 + i * 34, 565); ctx.stroke(); }
    // parquet
    ctx.fillStyle = '#8a5a2f'; ctx.fillRect(0, 560, W, H - 560);
    ctx.fillStyle = '#9c6a3a'; ctx.fillRect(0, 560, W, 14);
    ctx.strokeStyle = 'rgba(70, 38, 12, 0.55)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(0, 574); ctx.lineTo(W, 574); ctx.stroke();
    for (let i = -2; i < 14; i++) { ctx.beginPath(); ctx.moveTo(i * 110, 574); ctx.lineTo(i * 150 - 120, H); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(0, 650); ctx.lineTo(W, 650); ctx.stroke();
  }

  function drawSpeaker() {
    rr(96, 424, 164, 220, 16); fillStroke('#23232c', 8);
    ctx.fillStyle = '#3a3a46'; ctx.beginPath(); ctx.ellipse(178, 492, 56, 46, 0, 0, PI2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#15151b'; ctx.beginPath(); ctx.ellipse(178, 492, 30, 24, 0, 0, PI2); ctx.fill();
    ctx.fillStyle = '#3a3a46'; ctx.beginPath(); ctx.ellipse(178, 590, 56, 42, 0, 0, PI2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#15151b'; ctx.beginPath(); ctx.ellipse(178, 590, 30, 22, 0, 0, PI2); ctx.fill();
    rr(276, 300, 384, 344, 18); fillStroke('#2b2b35', 9);
    ctx.strokeStyle = '#1b1b22'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(292, 322); ctx.lineTo(644, 322); ctx.stroke();
    for (const cy of [415, 540]) {
      ctx.fillStyle = '#3d3d4a'; ctx.beginPath(); ctx.ellipse(468, cy, 138, 100, 0, 0, PI2); ctx.fill(); ctx.lineWidth = 9; ctx.strokeStyle = '#0d0d12'; ctx.stroke();
      ctx.fillStyle = '#1a1a21'; ctx.beginPath(); ctx.ellipse(468, cy, 98, 70, 0, 0, PI2); ctx.fill(); ctx.lineWidth = 7; ctx.stroke();
      ctx.fillStyle = '#0c0c11'; ctx.beginPath(); ctx.ellipse(468, cy, 46, 33, 0, 0, PI2); ctx.fill();
    }
    ctx.fillStyle = '#ff3b3b'; ctx.beginPath(); ctx.arc(628, 330, 8, 0, PI2); ctx.fill();
  }

  function drawOpp(px, py, sc, lane, age, bob) {
    const sing = age >= 0 && age < 0.24;
    const k = sing ? Math.sin(Math.min(1, age / 0.24) * Math.PI) : 0;
    ctx.save();
    ctx.translate(px, py + bob * 0.7);
    ctx.scale(sc, sc);
    ctx.translate(0, 52);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // cheveux longs derriere
    ctx.beginPath();
    ctx.moveTo(-96, -250); ctx.quadraticCurveTo(-150, -120, -124, 10);
    ctx.lineTo(86, 10); ctx.quadraticCurveTo(140, -120, 92, -250); ctx.closePath();
    fillStroke('#b5231f', 9);
    // jambe pliee + chaussure
    rr(-128, -104, 118, 46, 22); fillStroke('#f2c49b', 9);
    rr(-150, -74, 66, 46, 20); fillStroke('#e03131', 9);
    // robe
    ctx.beginPath(); ctx.moveTo(-78, -224); ctx.lineTo(76, -224); ctx.lineTo(104, -52); ctx.lineTo(-104, -52); ctx.closePath();
    fillStroke('#e03131', 9);
    ctx.fillStyle = '#fff'; rr(-100, -72, 200, 16, 8); ctx.fill();
    // bras
    ctx.strokeStyle = '#0d0d12'; ctx.lineWidth = 38; ctx.beginPath(); ctx.moveTo(-70, -206); ctx.lineTo(-98, -150); ctx.stroke();
    ctx.strokeStyle = '#f2c49b'; ctx.lineWidth = 24; ctx.beginPath(); ctx.moveTo(-70, -206); ctx.lineTo(-98, -150); ctx.stroke();
    ctx.strokeStyle = '#0d0d12'; ctx.lineWidth = 38; ctx.beginPath(); ctx.moveTo(70, -206); ctx.lineTo(98, -150); ctx.stroke();
    ctx.strokeStyle = '#f2c49b'; ctx.lineWidth = 24; ctx.beginPath(); ctx.moveTo(70, -206); ctx.lineTo(98, -150); ctx.stroke();
    // tete
    rr(-62, -330, 118, 106, 46); fillStroke('#f2c49b', 9);
    // meches laterales
    rr(-88, -300, 26, 120, 13); fillStroke('#b5231f', 8);
    rr(56, -300, 26, 120, 13); fillStroke('#b5231f', 8);
    // frange
    ctx.beginPath();
    ctx.moveTo(-66, -286); ctx.quadraticCurveTo(-78, -352, 0, -356); ctx.quadraticCurveTo(78, -352, 64, -282);
    ctx.quadraticCurveTo(44, -306, 18, -296); ctx.quadraticCurveTo(-10, -312, -30, -292); ctx.quadraticCurveTo(-50, -306, -66, -286);
    ctx.closePath(); fillStroke('#d42a22', 8);
    // yeux
    ctx.fillStyle = '#0d0d12';
    ctx.beginPath(); ctx.ellipse(-22, -278, 10, 15, 0, 0, PI2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(24, -278, 10, 15, 0, 0, PI2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-25, -283, 3.5, 0, PI2); ctx.arc(21, -283, 3.5, 0, PI2); ctx.fill();
    // bouche
    if (sing) { ctx.fillStyle = '#3a0d14'; ctx.beginPath(); ctx.ellipse(2, -244, 15, 8 + 12 * k, 0, 0, PI2); ctx.fill(); }
    else { ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.ellipse(2, -244, 10, 6, 0, 0, PI2); ctx.fill(); }
    ctx.restore();
  }

  function drawPlayer(px, py, sc, lane, age, bob) {
    const sing = age >= 0 && age < 0.22;
    const k = sing ? Math.sin(Math.min(1, age / 0.22) * Math.PI) : 0;
    ctx.save();
    ctx.translate(px, py + bob);
    ctx.scale(sc, sc);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // ombre
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(0, 0, 130, 22, 0, 0, PI2); ctx.fill();
    const tilt = lane === 0 ? -0.05 * k : lane === 3 ? 0.05 * k : 0;
    ctx.rotate(tilt);
    // chaussures
    rr(-96, -34, 92, 34, 16); fillStroke('#e03131');
    rr(6, -34, 92, 34, 16); fillStroke('#e03131');
    ctx.fillStyle = '#f2f2f2'; rr(-96, -9, 92, 11, 5); ctx.fill(); rr(6, -9, 92, 11, 5); ctx.fill();
    // jambes
    rr(-78, -150, 62, 124, 22); fillStroke('#2f5fd0');
    rr(18, -150, 62, 124, 22); fillStroke('#2f5fd0');
    // torse
    rr(-88, -276, 176, 140, 36); fillStroke('#f4f4f4', 9);
    // logo fleche rouge
    ctx.strokeStyle = '#e03131'; ctx.lineWidth = 14; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-6, -244); ctx.lineTo(26, -214); ctx.lineTo(-6, -184); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(26, -244); ctx.lineTo(58, -214); ctx.lineTo(26, -184); ctx.stroke();
    // bras gauche
    ctx.strokeStyle = '#0d0d12'; ctx.lineWidth = 40; ctx.beginPath(); ctx.moveTo(-72, -252); ctx.lineTo(-104, -186); ctx.stroke();
    ctx.strokeStyle = '#f2c49b'; ctx.lineWidth = 26; ctx.beginPath(); ctx.moveTo(-72, -252); ctx.lineTo(-104, -186); ctx.stroke();
    // bras droit + micro
    const ax = 94, ay = -282 - k * 26;
    ctx.strokeStyle = '#0d0d12'; ctx.lineWidth = 40; ctx.beginPath(); ctx.moveTo(72, -252); ctx.lineTo(ax, ay + 16); ctx.stroke();
    ctx.strokeStyle = '#f2c49b'; ctx.lineWidth = 26; ctx.beginPath(); ctx.moveTo(72, -252); ctx.lineTo(ax, ay + 16); ctx.stroke();
    ctx.beginPath(); ctx.arc(ax + 6, ay - 6, 30, 0, PI2); fillStroke('#33343d', 8);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 5;
    for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(ax - 12 + i * 9, ay - 20); ctx.lineTo(ax + 2 + i * 9, ay + 6); ctx.stroke(); }
    // tete
    rr(-64, -398, 128, 118, 48); fillStroke('#f2c49b', 9);
    // meches bleues
    ctx.beginPath();
    ctx.moveTo(-52, -392); ctx.lineTo(-112, -384); ctx.lineTo(-64, -360); ctx.lineTo(-118, -330); ctx.lineTo(-60, -330); ctx.closePath();
    fillStroke('#19c3e6', 8);
    // yeux
    ctx.fillStyle = '#0d0d12';
    ctx.beginPath(); ctx.ellipse(-22, -344, 11, 17, 0, 0, PI2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(26, -344, 11, 17, 0, 0, PI2); ctx.fill();
    // bouche
    if (sing) { ctx.fillStyle = '#3a0d14'; ctx.beginPath(); ctx.ellipse(6, -308, 20, 10 + 14 * k, 0, 0, PI2); ctx.fill(); }
    else { ctx.strokeStyle = '#0d0d12'; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(4, -316, 22, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke(); }
    // casquette
    ctx.beginPath(); ctx.moveTo(-74, -380); ctx.quadraticCurveTo(0, -478, 74, -380); ctx.closePath(); fillStroke('#e03131', 9);
    ctx.beginPath(); ctx.ellipse(96, -378, 66, 20, 0.06, 0, PI2); fillStroke('#2f5fd0', 8);
    ctx.restore();
  }

  function laneRot(l) { return l === 0 ? -Math.PI / 2 : l === 1 ? Math.PI : l === 2 ? 0 : Math.PI / 2; }

  function arrow(x, y, lane, s, fill, stroke, glow, glowCol, alpha) {
    ctx.save();
    if (alpha !== undefined) ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(laneRot(lane));
    ctx.scale(s, s);
    ctx.beginPath();
    ctx.moveTo(0, -30); ctx.lineTo(31, 2); ctx.lineTo(13, 2); ctx.lineTo(13, 31);
    ctx.lineTo(-13, 31); ctx.lineTo(-13, 2); ctx.lineTo(-31, 2); ctx.closePath();
    if (glow > 0) { ctx.shadowColor = glowCol; ctx.shadowBlur = 34 * glow; }
    ctx.fillStyle = fill; ctx.fill();
    ctx.shadowBlur = 0;
    if (stroke) { ctx.lineWidth = 7; ctx.strokeStyle = stroke; ctx.lineJoin = 'round'; ctx.stroke(); }
    ctx.restore();
  }

  function drawStage() {
    const st = G.songTime;
    for (let side = 0; side < 2; side++) {
      const x0 = side ? PL_X : OP_X;
      const col = side ? '#00e5ff' : '#ff4fd8';
      for (let l = 0; l < 4; l++) {
        const x = x0 + l * LANE_GAP;
        const active = side
          ? (G.pressed[l] || (st - G.hitAt[l] < 0.12))
          : (st - G.opp.singAt < 0.18 && G.opp.singLane === l);
        arrow(x, RECEP_Y, l, ARROW_SCALE, active ? col : '#828792', '#0d0d12', active ? 1 : 0, col, 1);
      }
    }
    if (G.state !== 'playing' && G.state !== 'paused') return;
    const travel = 1.35 / G.speed;
    const pps = (RECEP_Y + 90) / travel;
    const notes = G.notes;
    const horizon = st + travel + 0.1;
    for (let i = G.activeIdx; i < notes.length; i++) {
      const n = notes[i];
      if (n.t > horizon) break;
      if (n.hit || n.missed) continue;
      const y = RECEP_Y - (n.t - st) * pps;
      if (y < -80) continue;
      arrow((n.side ? PL_X : OP_X) + n.lane * LANE_GAP, y, n.lane, ARROW_SCALE, n.side ? '#00e5ff' : '#ff4fd8', '#0d0d12', 0, '', 1);
    }
  }

  function drawFaceIcon(cx, cy, isPlayer) {
    ctx.save(); ctx.translate(cx, cy);
    ctx.beginPath(); ctx.arc(0, 0, 28, 0, PI2); ctx.fillStyle = '#f2c49b'; ctx.fill();
    ctx.lineWidth = 6; ctx.strokeStyle = '#0d0d12'; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -4, 28, Math.PI, PI2); ctx.closePath(); ctx.fillStyle = isPlayer ? '#e03131' : '#b5231f'; ctx.fill(); ctx.stroke();
    if (isPlayer) { ctx.beginPath(); ctx.ellipse(18, -4, 18, 7, 0, 0, PI2); ctx.fillStyle = '#2f5fd0'; ctx.fill(); ctx.stroke(); }
    ctx.fillStyle = '#0d0d12';
    ctx.beginPath(); ctx.arc(-9, 4, 3.5, 0, PI2); ctx.arc(9, 4, 3.5, 0, PI2); ctx.fill();
    ctx.restore();
  }

  function drawHealth() {
    const x = 340, y = 672, w = 600, h = 28;
    ctx.fillStyle = '#0d0d12'; rr(x - 8, y - 8, w + 16, h + 16, 16); ctx.fill();
    ctx.strokeStyle = '#f2f2f2'; ctx.lineWidth = 4; rr(x - 8, y - 8, w + 16, h + 16, 16); ctx.stroke();
    const f = Math.max(0, Math.min(1, G.health / 2));
    ctx.fillStyle = f > 0.55 ? '#3ddc4c' : f > 0.28 ? '#ffd21e' : '#ff3b3b';
    if (f > 0) { rr(x, y, Math.max(h, f * w), h, 10); ctx.fill(); }
    drawFaceIcon(x - 38, y + h / 2, true);
    drawFaceIcon(x + w + 38, y + h / 2, false);
  }

  function drawTexts() {
    if (G.state !== 'playing' && G.state !== 'paused') return;
    const st = G.songTime;
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (G.combo > 1) {
      ctx.font = '900 64px ' + FONT;
      ctx.lineWidth = 10; ctx.strokeStyle = '#0d0d12'; ctx.fillStyle = '#ffffff';
      const txt = G.combo + 'x';
      ctx.strokeText(txt, 1000, 236); ctx.fillText(txt, 1000, 236);
    }
    const jAge = st - G.judgeAt;
    if (jAge >= 0 && jAge < 0.5 && G.judgeTxt) {
      ctx.globalAlpha = 1 - jAge / 0.5;
      ctx.font = '900 46px ' + FONT;
      ctx.lineWidth = 9; ctx.strokeStyle = '#0d0d12'; ctx.fillStyle = G.judgeCol;
      ctx.strokeText(G.judgeTxt, 1000, 300); ctx.fillText(G.judgeTxt, 1000, 300);
    }
    ctx.restore();
  }

  function draw() {
    const bpm = G.song ? G.song.bpm : 112;
    const beatPos = G.songTime * bpm / 60;
    const bob = Math.abs(Math.sin(beatPos * Math.PI)) * -12;
    ctx.save();
    if (G.shake > 0) {
      const s = G.shake * 18;
      ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }
    drawBg();
    drawSpeaker();
    drawOpp(500, 306, 0.62, G.opp.singLane, G.songTime - G.opp.singAt, bob);
    drawPlayer(884, 696, 0.95, G.player.singLane, G.songTime - G.player.singAt, bob);
    drawStage();
    drawHealth();
    drawTexts();
    ctx.restore();
  }

  let lastFrame = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - lastFrame) / 1000;
    lastFrame = now;
    if (dt > 0.1) dt = 0.1;
    if (dt < 0) dt = 0;
    update(dt);
    draw();
  }

  /* ---------------- Evenements ---------------- */
  const KEYMAP = new Map([
    ['ArrowLeft', 0], ['ArrowDown', 1], ['ArrowUp', 2], ['ArrowRight', 3],
    ['KeyA', 0], ['KeyS', 1], ['KeyW', 2], ['KeyD', 3],
  ]);

  function bind() {
    $('songList').addEventListener('click', (e) => {
      const b = e.target && e.target.closest ? e.target.closest('.song') : null;
      if (!b) return;
      const id = b.dataset.song;
      let ok = false;
      for (let i = 0; i < SONGS.length; i++) if (SONGS[i].id === id) ok = true;
      if (!ok) return;
      G.sel = id;
      const cards = $('songList').querySelectorAll('.song');
      for (let i = 0; i < cards.length; i++) cards[i].classList.toggle('sel', cards[i] === b);
      refreshPlaySub();
    });
    $('speed').addEventListener('input', () => {
      const v = parseFloat($('speed').value);
      G.speed = isFinite(v) ? Math.max(0.8, Math.min(1.6, v)) : 1;
      $('speedVal').textContent = G.speed.toFixed(2).replace(/0$/, '').replace(/\.0$/, '') + 'x';
      store.set('speed', G.speed);
    });
    const items = $('menuList').querySelectorAll('.m-item');
    for (let i = 0; i < items.length; i++) {
      const b = items[i];
      b.addEventListener('mouseenter', () => selectMenu(i));
      b.addEventListener('click', () => { selectMenu(i); activate(b.dataset.act); });
    }
    $('btnBack').addEventListener('click', closeSub);
    $('btnResume').addEventListener('click', resume);
    $('btnRestart').addEventListener('click', () => start(G.song ? G.song.id : G.sel));
    $('btnQuit').addEventListener('click', toMenu);
    $('btnAgain').addEventListener('click', () => start(G.song ? G.song.id : G.sel));
    $('btnMenu').addEventListener('click', toMenu);
    $('btnPause').addEventListener('click', pause);

    const tbtns = document.querySelectorAll('.tbtn');
    for (let i = 0; i < tbtns.length; i++) {
      const b = tbtns[i];
      const lane = parseInt(b.dataset.lane, 10) | 0;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); press(lane); b.classList.add('on'); });
      const up = () => { G.pressed[lane] = false; b.classList.remove('on'); };
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('pointerleave', up);
    }

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape') {
        if (G.state === 'playing') pause();
        else if (G.state === 'paused') resume();
        else if (G.state === 'menu' && subKind) closeSub();
        return;
      }
      if (G.state === 'menu') {
        if (!subKind) {
          if (e.code === 'ArrowUp' || e.code === 'ArrowDown') {
            e.preventDefault();
            selectMenu(menuIdx + (e.code === 'ArrowDown' ? 1 : -1));
          } else if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') {
            e.preventDefault();
            activate(ACTIONS[menuIdx]);
          }
        }
        return;
      }
      const lane = KEYMAP.get(e.code);
      if (lane === undefined) return;
      e.preventDefault();
      if (!e.repeat) press(lane);
    });
    window.addEventListener('keyup', (e) => {
      const lane = KEYMAP.get(e.code);
      if (lane !== undefined) G.pressed[lane] = false;
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && G.state === 'playing') pause();
    });
  }

  function init() {
    const savedName = cleanName(store.get('name', ''));
    if (store.get('name', '') !== '') $('nameInput').value = savedName;
    G.playerName = savedName;
    const sv = parseFloat(store.get('speed', '1'));
    G.speed = isFinite(sv) ? Math.max(0.8, Math.min(1.6, sv)) : 1;
    $('speed').value = String(G.speed);
    $('speedVal').textContent = G.speed.toFixed(2).replace(/0$/, '').replace(/\.0$/, '') + 'x';
    bind();
    refreshBests();
    refreshPlaySub();
    selectMenu(0);
    show('menu');
    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
