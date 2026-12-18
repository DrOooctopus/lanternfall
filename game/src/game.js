'use strict';
/* Lanternfall — an original three-lane card duel.
   You keep the harbour lanterns; the Storm Warden telegraphs its intent,
   and every turn is a small visible puzzle: block the lane, race the lane,
   or spend oil on a spell that changes the arithmetic. */
const $ = id => document.getElementById(id);
const LANES = [
  { name: 'Harbour', passive: 'Your creature here heals 1 at turn start.' },
  { name: 'Reef', passive: 'Attackers here take 1 reef damage back.' },
  { name: 'Lighthouse', passive: 'Creatures here deal +1 damage to the rival keeper.' },
];
const DIFF = {
  calm:    { label: 'Calm Tide', enemyHp: 24, youHp: 32, aiPower: 0, scoreMul: 1,   undo: 99, hint: 99 },
  storm:   { label: 'Storm',     enemyHp: 27, youHp: 30, aiPower: 1, scoreMul: 1.5, undo: 3,  hint: 3 },
  tempest: { label: 'Tempest',   enemyHp: 34, youHp: 28, aiPower: 2, scoreMul: 2,   undo: 1,  hint: 1 },
};
/* Card pool. kind: creature | spell. fx keys drive playSpell(). */
const POOL = [
  { id:'gull',    name:'Harbour Gull',    cost:1, kind:'creature', atk:2, hp:2, art:'🕊️', bg:'#bfe3ea', text:'Swift. Attacks the turn it lands.', swift:true, copies:3 },
  { id:'crab',    name:'Lantern Crab',    cost:2, kind:'creature', atk:2, hp:4, art:'🦀', bg:'#f6c9a0', text:'Guard: spells must target this lane first.', guard:true, copies:3 },
  { id:'eel',     name:'Reef Eel',        cost:2, kind:'creature', atk:3, hp:2, art:'🐍', bg:'#a8d8b9', text:'Venom: destroys any creature it wounds.', venom:true, copies:2 },
  { id:'turtle',  name:'Old Breakwater',  cost:3, kind:'creature', atk:2, hp:7, art:'🐢', bg:'#c9d6a8', text:'Guard. A wall with opinions.', guard:true, copies:2 },
  { id:'squid',   name:'Ink Squid',       cost:3, kind:'creature', atk:4, hp:3, art:'🦑', bg:'#d9c2e9', text:'On landing: draw a card.', draw:1, copies:2 },
  { id:'whale',   name:'Lantern Whale',   cost:5, kind:'creature', atk:6, hp:7, art:'🐋', bg:'#a9c6e8', text:'The harbour itself, arriving.', copies:1 },
  { id:'flare',   name:'Signal Flare',    cost:1, kind:'spell', art:'✨', bg:'#f9e29c', text:'Deal 3 damage to a lane creature, or 2 to the Warden if the lane is empty.', fx:'flare', copies:3 },
  { id:'mend',    name:'Trim the Wick',   cost:1, kind:'spell', art:'🪔', bg:'#f6d8a8', text:'Heal your keeper 4 and your creature in a lane 3.', fx:'mend', copies:2 },
  { id:'tide',    name:'Turning Tide',    cost:2, kind:'spell', art:'🌊', bg:'#a8d8ea', text:'Draw 2 cards and gain 1 oil this turn.', fx:'tide', copies:2 },
  { id:'glass',   name:'Storm Glass',     cost:2, kind:'spell', art:'🔮', bg:'#c2cfe9', text:'Give your creature in a lane +2 attack and a shield.', fx:'glass', copies:2 },
  { id:'oil',     name:'Spare Oil',       cost:0, kind:'spell', art:'🛢️', bg:'#e8dcc2', text:'Gain 2 oil this turn. Then it is gone.', fx:'oil', copies:2 },
];
const FOE_POOL = [
  { name:'Gale Imp', atk:2, hp:2, art:'🌪️', text:'It laughs in crosswinds.' },
  { name:'Wreck Rat', atk:3, hp:2, art:'🐀', text:'It chews ropes for sport.' },
  { name:'Fog Hound', atk:3, hp:4, art:'🐺', text:'You hear it before the lane does.' },
  { name:'Drowned Bell', atk:2, hp:6, art:'🔔', text:'Guard. It tolls under water.', guard:true },
  { name:'Storm Herald', atk:5, hp:5, art:'⛈️', text:'The Warden\'s favourite sentence.' },
  { name:'Leviathan Shade', atk:7, hp:8, art:'🐉', text:'The deep, standing up.' },
];
let S = null;            // whole game state, plain data so undo is a snapshot
let selected = -1;       // hand index
let laneCursor = 1;      // keyboard lane cursor
let soundOn = true;
let audio = null;
const params = new URLSearchParams(location.search);

function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
let rand = Math.random;
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function buildDeck() {
  const deck = [];
  for (const c of POOL) for (let i = 0; i < c.copies; i++) deck.push(c.id);
  return shuffle(deck); // 24 cards
}
function cardOf(id) { return POOL.find(c => c.id === id); }

function newGame(diffKey, seed) {
  rand = seed ? rng(seed) : Math.random;
  const d = DIFF[diffKey];
  S = {
    diff: diffKey, turn: 1, over: false, won: false,
    youHp: d.youHp, youMax: d.youHp, foeHp: d.enemyHp, foeMax: d.enemyHp,
    oil: 2, oilMax: 2, deck: buildDeck(), hand: [], discard: [],
    lanes: LANES.map(() => ({ mine: null, foe: null })),
    intent: null, score: 0, kills: 0, biggestHit: 0, undosLeft: d.undo, hintsLeft: d.hint,
    undosUsed: 0, hintsUsed: 0, fatigue: 0, log: 'The Warden shows its hand. Answer it.',
    history: [],
  };
  draw(5);
  planIntent();
  selected = -1;
  render();
}
function draw(n) {
  for (let i = 0; i < n; i++) {
    if (S.hand.length >= 7) { log('Hand full — a card drifts away.'); break; }
    if (!S.deck.length) {
      if (!S.discard.length) { S.fatigue++; S.youHp -= S.fatigue; log('Out of cards. The dark costs ' + S.fatigue + ' health.'); continue; }
      S.deck = shuffle(S.discard.splice(0)); log('You reshuffle the discard into a fresh deck.');
    }
    S.hand.push(S.deck.pop());
  }
}
function log(msg) { S.log = msg; }

/* The Warden telegraphs one move: summon into a lane, or a storm spell.
   Penny's rule: the opponent shows first, you solve the puzzle after. */
function planIntent() {
  const d = DIFF[S.diff];
  const empty = S.lanes.map((l, i) => l.foe ? -1 : i).filter(i => i >= 0);
  const tier = Math.min(FOE_POOL.length - 1, Math.floor((S.turn - 1) / 3) + d.aiPower);
  if (S.turn % 4 === 0) {
    S.intent = { type: 'storm', dmg: 2 + d.aiPower, text: 'Intent: Storm Surge — ' + (2 + d.aiPower) + ' damage to every creature of yours.' };
  } else if (empty.length) {
    // Aim at your weakest lane, or the lane where you threaten most.
    let lane = empty[0], best = -1e9;
    for (const i of empty) {
      const threat = S.lanes[i].mine ? S.lanes[i].mine.atk : 0;
      const score = threat * 2 - i + rand();
      if (score > best) { best = score; lane = i; }
    }
    const base = FOE_POOL[Math.max(0, tier - (rand() < 0.35 ? 1 : 0))];
    S.intent = { type: 'summon', lane, foe: { ...base }, text: 'Intent: ' + base.name + ' (' + base.atk + '/' + base.hp + ') lands in ' + LANES[lane].name + '.' };
  } else {
    S.intent = { type: 'bolt', dmg: 3 + d.aiPower, text: 'Intent: Warden\'s Bolt — ' + (3 + d.aiPower) + ' damage to your keeper.' };
  }
}

function snapshot() { S.history.push(JSON.stringify({ ...S, history: [] })); if (S.history.length > 30) S.history.shift(); }
function undo() {
  if (!S.history.length || S.undosLeft <= 0 || S.over) { log('Nothing to undo.'); render(); return; }
  const prev = JSON.parse(S.history.pop());
  const hist = S.history, used = S.undosUsed + 1, left = S.undosLeft - 1;
  S = prev; S.history = hist; S.undosUsed = used; S.undosLeft = left;
  selected = -1; log('Undone. The lantern flickers back. (Score will carry the mark.)');
  tone(320, 0.12, 'sine'); render();
}

function desperate() { return S.youHp <= 10 && !S.over; } // Baymax: last-light surge
function effectiveAtk(unit, lane) {
  let a = unit.atk;
  if (unit.mine && desperate()) a += 1;
  return a;
}

function playCard(handIdx, lane) {
  if (S.over) return;
  const id = S.hand[handIdx]; if (!id) return;
  const c = cardOf(id);
  if (c.cost > S.oil) { log('Not enough oil for ' + c.name + ' (needs ' + c.cost + ').'); render(); return; }
  if (c.kind === 'creature' && S.lanes[lane].mine) { log(LANES[lane].name + ' already holds ' + S.lanes[lane].mine.name + '. Pick an empty lane.'); render(); return; }
  snapshot();
  S.oil -= c.cost;
  S.hand.splice(handIdx, 1); S.discard.push(id);
  selected = -1;
  if (c.kind === 'creature') {
    S.lanes[lane].mine = { name: c.name, atk: c.atk, hp: c.hp, maxHp: c.hp, art: c.art, text: c.text, guard: !!c.guard, venom: !!c.venom, shield: false, mine: true, ready: !!c.swift, justPlayed: true };
    log(c.name + ' takes ' + LANES[lane].name + '.' + (c.swift ? ' It may attack at once — end the turn to strike.' : ''));
    if (c.draw) draw(c.draw);
    tone(520, 0.14, 'triangle');
  } else {
    playSpell(c, lane);
  }
  checkEnd(); render();
}
function playSpell(c, lane) {
  const L = S.lanes[lane];
  if (c.fx === 'flare') {
    if (L.foe) { hurtFoe(lane, 3, c.name); }
    else { damageFoeKeeper(2); log('Signal Flare arcs over an empty lane and singes the Warden for 2.'); }
    tone(880, 0.16, 'sawtooth');
  } else if (c.fx === 'mend') {
    S.youHp = Math.min(S.youMax, S.youHp + 4);
    if (L.mine) L.mine.hp = Math.min(L.mine.maxHp, L.mine.hp + 3);
    log('You trim the wick: keeper +4' + (L.mine ? ', ' + L.mine.name + ' +3.' : '.')); tone(660, 0.18, 'sine');
  } else if (c.fx === 'tide') {
    draw(2); S.oil += 1; log('Turning Tide: draw 2, gain 1 oil.'); tone(440, 0.2, 'sine');
  } else if (c.fx === 'glass') {
    if (L.mine) { L.mine.atk += 2; L.mine.shield = true; log('Storm Glass hardens ' + L.mine.name + ': +2 attack and a shield.'); }
    else { S.oil += c.cost; S.hand.push(c.id); S.discard.pop(); log('Storm Glass needs your creature in that lane. Card returned.'); S.history.pop(); }
    tone(740, 0.16, 'triangle');
  } else if (c.fx === 'oil') {
    S.oil += 2; log('Spare Oil: +2 oil this turn.'); tone(380, 0.12, 'triangle');
  }
}
function hurtFoe(lane, dmg, source) {
  const f = S.lanes[lane].foe; if (!f) return;
  if (f.shield) { f.shield = false; log(source + ' breaks the shield on ' + f.name + '.'); return; }
  f.hp -= dmg; S.score += dmg * 10; S.biggestHit = Math.max(S.biggestHit, dmg);
  if (f.hp <= 0) { S.lanes[lane].foe = null; S.kills++; S.score += 60; log(source + ' destroys ' + f.name + '. +60'); }
  else log(source + ' hits ' + f.name + ' for ' + dmg + ' (' + f.hp + ' left).');
}
function hurtMine(lane, dmg, source) {
  const m = S.lanes[lane].mine; if (!m) return;
  if (m.shield) { m.shield = false; log(source + ' breaks the shield on ' + m.name + '.'); return; }
  m.hp -= dmg;
  if (m.hp <= 0) { S.lanes[lane].mine = null; log(m.name + ' goes dark in ' + LANES[lane].name + '.'); }
}
function damageFoeKeeper(dmg) { S.foeHp -= dmg; S.score += dmg * 15; S.biggestHit = Math.max(S.biggestHit, dmg); }
function damageYou(dmg, source) { S.youHp -= dmg; log(source + ' hits your keeper for ' + dmg + '.'); tone(150, 0.22, 'sawtooth'); }

/* Combat: your ready creatures strike, then the Warden acts on its intent,
   then its creatures strike. Empty-lane hits on a keeper are halved
   (Baymax's anti-snowball rule), Lighthouse adds its +1 first. */
function strike(side) {
  for (let i = 0; i < 3; i++) {
    const L = S.lanes[i];
    const att = side === 'mine' ? L.mine : L.foe;
    const def = side === 'mine' ? L.foe : L.mine;
    if (!att || !att.ready) continue;
    let atk = effectiveAtk(att, i);
    if (def) {
      const before = def.hp;
      if (side === 'mine') hurtFoe(i, atk, att.name); else hurtMine(i, atk, att.name);
      if (att.venom && def.hp > 0 && def.hp < before) {
        if (side === 'mine') hurtFoe(i, 99, att.name + ' venom'); else hurtMine(i, 99, att.name + ' venom');
      }
      if (i === 1 && (side === 'mine' ? L.mine : L.foe)) { // Reef bites back
        if (side === 'mine') hurtMine(i, 1, 'The Reef'); else hurtFoe(i, 1, 'The Reef');
      }
    } else {
      let dmg = atk + (i === 2 ? 1 : 0);
      dmg = Math.max(1, Math.floor(dmg / 2));
      if (side === 'mine') { damageFoeKeeper(dmg); log(att.name + ' strikes the Warden through ' + LANES[i].name + ' for ' + dmg + ' (empty lane, halved).'); }
      else damageYou(dmg, att.name + ' through ' + LANES[i].name);
    }
    if (checkEnd()) return;
  }
}
function endTurn() {
  if (S.over) return;
  S.history = []; // undo never crosses a turn boundary or a random draw
  strike('mine');
  if (checkEnd()) { render(); return; }
  // Warden acts exactly as telegraphed.
  const it = S.intent;
  if (it.type === 'summon') {
    if (!S.lanes[it.lane].foe) {
      S.lanes[it.lane].foe = { ...it.foe, maxHp: it.foe.hp, shield: false, mine: false, ready: false };
      log(it.foe.name + ' lands in ' + LANES[it.lane].name + ' as foretold.');
    } else { damageYou(2, 'The crowded Warden'); }
  } else if (it.type === 'storm') {
    for (let i = 0; i < 3; i++) if (S.lanes[i].mine) hurtMine(i, it.dmg, 'Storm Surge');
    log('Storm Surge rakes every lane for ' + it.dmg + '.');
  } else if (it.type === 'bolt') {
    const guardLane = S.lanes.findIndex(l => l.mine && l.mine.guard);
    if (guardLane >= 0) hurtMine(guardLane, it.dmg, 'Warden\'s Bolt (guarded)');
    else damageYou(it.dmg, 'Warden\'s Bolt');
  }
  tone(200, 0.25, 'sawtooth');
  if (checkEnd()) { render(); return; }
  strike('foe');
  if (checkEnd()) { render(); return; }
  // Next turn: oil grows to a cap of 6, hand refills to at least 3.
  S.turn++;
  S.oilMax = Math.min(6, S.oilMax + 1);
  S.oil = S.oilMax;
  for (const L of S.lanes) {
    if (L.mine) { L.mine.ready = true; L.mine.justPlayed = false; }
    if (L.foe) L.foe.ready = true;
  }
  if (S.lanes[0].mine) S.lanes[0].mine.hp = Math.min(S.lanes[0].mine.maxHp, S.lanes[0].mine.hp + 1);
  draw(1);
  while (S.hand.length < 3) draw(1);
  planIntent();
  log('Turn ' + S.turn + '. ' + S.intent.text + (desperate() ? ' Last-light surge: your creatures hit +1.' : ''));
  render();
}
function finalScore() {
  let s = S.score;
  if (S.won) s += 500 + Math.max(0, 14 - S.turn) * 40 + S.youHp * 10;
  s = Math.round(s * DIFF[S.diff].scoreMul);
  if (S.undosUsed) s = Math.round(s * 0.85);
  s -= S.hintsUsed * 25;
  return Math.max(0, s);
}
function checkEnd() {
  if (S.over) return true;
  if (S.foeHp <= 0 || S.youHp <= 0) {
    S.over = true; S.won = S.foeHp <= 0 && S.youHp > 0;
    const score = finalScore();
    const key = 'lanternfall-best-' + S.diff;
    const prev = Number(localStorage.getItem(key) || 0);
    S.newBest = score > prev;
    if (S.newBest) localStorage.setItem(key, String(score));
    const wins = Number(localStorage.getItem('lanternfall-wins') || 0) + (S.won ? 1 : 0);
    localStorage.setItem('lanternfall-wins', String(wins));
    showEnd(score);
    tone(S.won ? 784 : 130, 0.5, 'triangle');
    return true;
  }
  return false;
}

/* Hint: explain the risk first, then one concrete play and why. */
function hint() {
  if (S.over) return;
  if (S.hintsLeft <= 0) { log('No hints left this duel. Trust the lanterns.'); render(); return; }
  S.hintsLeft--; S.hintsUsed++;
  const it = S.intent;
  let advice = '';
  if (it.type === 'summon' && !S.lanes[it.lane].mine) {
    const blocker = S.hand.map((id, i) => [cardOf(id), i]).find(([c]) => c.kind === 'creature' && c.cost <= S.oil);
    advice = blocker
      ? 'Play ' + blocker[0].name + ' into ' + LANES[it.lane].name + ' now, so ' + it.foe.name + ' lands facing a defender instead of striking you.'
      : 'No affordable creature: spend oil on damage or draw, and accept one halved hit.';
  } else if (it.type === 'storm') {
    advice = 'Storm Surge is coming: creatures with ' + it.dmg + ' or less health will fall. Heal, shield, or trade them for damage first.';
  } else {
    const lethal = S.hand.map(id => cardOf(id)).find(c => c.fx === 'flare' && c.cost <= S.oil);
    advice = lethal && S.foeHp <= 2 ? 'Signal Flare into an empty lane ends this now.'
      : 'Race it: put attack into your emptiest lane. Empty-lane hits are halved, so the Lighthouse lane pays best.';
  }
  log('Hint: ' + advice);
  tone(980, 0.12, 'sine'); render();
}

function tone(freq, dur, type) {
  if (!soundOn) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.12, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
    o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + dur);
  } catch (e) { /* sound is decoration */ }
}

function unitHtml(u, foe) {
  if (!u) return '<div class="slot">' + (foe ? 'storm gathering…' : 'empty lane — hits land halved') + '</div>';
  const atk = u.mine ? effectiveAtk(u) : u.atk;
  return '<div class="unit ' + (foe ? 'foe' : 'friend') + '"><div class="art">' + u.art + '</div>' +
    '<div class="uname">' + u.name + '</div><div class="utext">' + u.text + '</div>' +
    '<div class="badges"><span class="badge atk">⚔ ' + atk + '</span><span class="badge hp">♥ ' + u.hp + '/' + u.maxHp + '</span>' +
    (u.guard ? '<span class="badge guard">Guard</span>' : '') + (u.venom ? '<span class="badge guard">Venom</span>' : '') +
    (u.shield ? '<span class="badge guard">Shield</span>' : '') +
    (u.ready ? '<span class="badge">ready</span>' : '<span class="badge">resting</span>') + '</div></div>';
}
function render() {
  $('enemyBar').style.width = Math.max(0, S.foeHp / S.foeMax * 100) + '%';
  $('youBar').style.width = Math.max(0, S.youHp / S.youMax * 100) + '%';
  $('enemyStats').innerHTML = 'Health <b>' + Math.max(0, S.foeHp) + '/' + S.foeMax + '</b> · ' + DIFF[S.diff].label;
  $('youStats').innerHTML = 'Health <b>' + Math.max(0, S.youHp) + '/' + S.youMax + '</b>' + (desperate() ? ' · <b>last-light surge +1 attack</b>' : '');
  $('intent').textContent = S.over ? '' : '⚠ ' + S.intent.text;
  $('turnLabel').textContent = S.over ? (S.won ? 'Lanterns held' : 'Lanterns dark') : 'Turn ' + S.turn;
  $('oil').textContent = '●'.repeat(S.oil) + '○'.repeat(Math.max(0, S.oilMax - S.oil)) + ' ' + S.oil + '/' + S.oilMax + ' oil';
  $('scoreLabel').innerHTML = 'Score <b>' + S.score + '</b> · kills ' + S.kills;
  $('deckLabel').textContent = 'Deck ' + S.deck.length + ' · discard ' + S.discard.length + ' · hand ' + S.hand.length;
  $('log').textContent = S.log;
  $('undoBtn').textContent = 'Undo (U)' + (S.undosLeft > 90 ? '' : ' ×' + S.undosLeft);
  $('hintBtn').textContent = 'Hint (H)' + (S.hintsLeft > 90 ? '' : ' ×' + S.hintsLeft);
  $('undoBtn').disabled = !S.history.length || S.undosLeft <= 0 || S.over;
  $('endBtn').disabled = S.over;
  const best = localStorage.getItem('lanternfall-best-' + S.diff);
  $('bestLabel').textContent = 'Best on ' + DIFF[S.diff].label + ': ' + (best || '—') + ' · total wins ' + (localStorage.getItem('lanternfall-wins') || 0);
  $('lanes').innerHTML = S.lanes.map((L, i) =>
    '<div class="lane' + (selected >= 0 ? ' targetable' : '') + '" data-lane="' + i + '" ' +
    (i === laneCursor && selected >= 0 ? 'style="outline:2px solid #37c8b4;outline-offset:-6px"' : '') + '>' +
    '<h3>' + LANES[i].name + (S.intent && S.intent.type === 'summon' && S.intent.lane === i && !S.over ? ' ⚠' : '') + '</h3>' +
    unitHtml(L.foe, true) + '<div class="vs">— ' + LANES[i].passive + ' —</div>' + unitHtml(L.mine, false) + '</div>').join('');
  document.querySelectorAll('.lane').forEach(el => el.onclick = () => {
    laneCursor = Number(el.dataset.lane);
    if (selected >= 0) playCard(selected, laneCursor); else render();
  });
  $('hand').innerHTML = S.hand.map((id, i) => {
    const c = cardOf(id);
    return '<button class="card' + (i === selected ? ' selected' : '') + (c.cost > S.oil ? ' unaffordable' : '') + '" data-i="' + i + '" aria-label="' + c.name + '">' +
      '<span class="cost">' + c.cost + '</span><div class="cname">' + c.name + '</div>' +
      '<div class="cart" style="background:' + c.bg + '">' + c.art + '</div>' +
      '<div class="ctype">' + c.kind + '</div><div class="ctext">' + c.text + '</div>' +
      (c.kind === 'creature' ? '<div class="cstats"><span>⚔ ' + c.atk + '</span><span>♥ ' + c.hp + '</span></div>' : '') +
      '<span class="key">' + (i + 1) + '</span></button>';
  }).join('') || '<div style="color:#b9c4d6;font-style:italic">No cards in hand — end the turn to draw.</div>';
  document.querySelectorAll('.card').forEach(el => el.onclick = () => selectCard(Number(el.dataset.i)));
}
function selectCard(i) {
  if (S.over) return;
  const c = cardOf(S.hand[i]); if (!c) return;
  if (selected === i && c.kind === 'spell' && (c.fx === 'tide' || c.fx === 'oil')) { playCard(i, laneCursor); return; }
  selected = selected === i ? -1 : i;
  if (selected >= 0) log(c.name + ' selected. ' + (c.kind === 'creature' ? 'Choose an empty lane.' : c.fx === 'tide' || c.fx === 'oil' ? 'Click it again, or press Enter, to play.' : 'Choose a lane to aim it.'));
  tone(700, 0.06, 'sine'); render();
}
function showRules() {
  $('sheet').innerHTML = '<h2>How Lanternfall works</h2><ul>' +
    '<li><b>Goal.</b> Reduce the Storm Warden to 0 health before your keeper falls.</li>' +
    '<li><b>The Warden shows first.</b> Its intent is printed above the lanes and marked ⚠ on the threatened lane. Solve it, then end your turn.</li>' +
    '<li><b>Oil.</b> You start with 2, gain 1 each turn, capped at 6. Cards cost oil; unspent oil is lost.</li>' +
    '<li><b>Combat.</b> On End turn your ready creatures strike the creature opposite, or the Warden if that lane is empty. Empty-lane keeper hits are <b>halved</b> (minimum 1), so holding lanes matters. Then the Warden acts as telegraphed and its creatures strike back. New creatures rest a turn unless Swift.</li>' +
    '<li><b>Lanes differ.</b> Harbour heals your creature 1 each turn. Reef deals 1 back to attackers. Lighthouse adds +1 before halving on keeper hits.</li>' +
    '<li><b>Guard</b> draws the Warden\'s Bolt. <b>Venom</b> destroys any creature it wounds. <b>Shield</b> absorbs one hit.</li>' +
    '<li><b>Last light.</b> At 10 health or less your creatures gain +1 attack.</li>' +
    '<li><b>Deck.</b> 24 cards, hand limit 7, you always refill to at least 3. Reshuffle when empty; running truly dry costs growing fatigue.</li>' +
    '<li><b>Undo</b> rewinds plays within the current turn only, never across draws or turns, and marks your score −15%. <b>Hint</b> explains the risk and one concrete answer, −25 points.</li>' +
    '<li><b>Score.</b> Damage, kills, a fast win and remaining health, multiplied by difficulty. Best scores save on this device.</li>' +
    '<li><b>Keys.</b> 1–7 select, ←/→ lane, Enter play, E end turn, U undo, H hint, R rules, M sound.</li></ul>' +
    '<button onclick="document.getElementById(\'overlay\').classList.remove(\'open\')">Back to the duel</button>';
  $('overlay').classList.add('open');
}
function showEnd(score) {
  $('sheet').innerHTML = '<h2>' + (S.won ? '🪔 The lanterns hold.' : '🌑 The harbour goes dark.') + '</h2>' +
    '<p>' + (S.won ? 'The Warden unravels into weather. Ships find the harbour tonight because of you.' : 'The Warden keeps the coast. Shuffle, and answer its intent earlier.') + '</p><ul>' +
    '<li>Final score: <b>' + score + '</b>' + (S.newBest ? ' — <b>NEW BEST</b> on ' + DIFF[S.diff].label : '') + '</li>' +
    '<li>Turns: ' + S.turn + ' · creatures destroyed: ' + S.kills + ' · biggest single hit: ' + S.biggestHit + '</li>' +
    '<li>Your health left: ' + Math.max(0, S.youHp) + ' · undos used: ' + S.undosUsed + ' · hints used: ' + S.hintsUsed + '</li></ul>' +
    '<button id="againBtn">Play again</button> <button onclick="document.getElementById(\'overlay\').classList.remove(\'open\')">Admire the board</button>';
  $('overlay').classList.add('open');
  $('againBtn').onclick = () => { $('overlay').classList.remove('open'); newGame($('difficulty').value); };
}

$('newGame').onclick = () => { $('overlay').classList.remove('open'); newGame($('difficulty').value); };
$('difficulty').onchange = e => newGame(e.target.value);
$('rulesBtn').onclick = showRules;
$('undoBtn').onclick = undo;
$('hintBtn').onclick = hint;
$('endBtn').onclick = endTurn;
$('soundBtn').onclick = () => { soundOn = !soundOn; $('soundBtn').textContent = soundOn ? 'Sound on (M)' : 'Sound off (M)'; };
$('motionBtn').onclick = () => document.body.classList.toggle('reduced');
$('overlay').onclick = e => { if (e.target === $('overlay')) $('overlay').classList.remove('open'); };
document.addEventListener('keydown', e => {
  if (e.key >= '1' && e.key <= '7') selectCard(Number(e.key) - 1);
  else if (e.key === 'ArrowLeft') { laneCursor = (laneCursor + 2) % 3; render(); }
  else if (e.key === 'ArrowRight') { laneCursor = (laneCursor + 1) % 3; render(); }
  else if (e.key === 'Enter' && selected >= 0) playCard(selected, laneCursor);
  else if (e.key === 'e' || e.key === 'E') endTurn();
  else if (e.key === 'u' || e.key === 'U') undo();
  else if (e.key === 'h' || e.key === 'H') hint();
  else if (e.key === 'r' || e.key === 'R') showRules();
  else if (e.key === 'm' || e.key === 'M') $('soundBtn').click();
  else if (e.key === 'Escape') $('overlay').classList.remove('open');
});

/* Screenshot states: ?shot=1..4 builds a real mid-game board deterministically. */
function shotState(n) {
  newGame(n === 4 ? 'tempest' : 'storm', 20261218 + n);
  const put = (lane, id, ready) => { const c = cardOf(id); S.lanes[lane].mine = { name: c.name, atk: c.atk, hp: c.hp, maxHp: c.hp, art: c.art, text: c.text, guard: !!c.guard, venom: !!c.venom, shield: lane === 2, mine: true, ready }; };
  const foe = (lane, i, hp) => { const f = FOE_POOL[i]; S.lanes[lane].foe = { ...f, hp: hp || f.hp, maxHp: f.hp, shield: false, mine: false, ready: true }; };
  if (n === 1) { S.turn = 3; S.oil = S.oilMax = 4; put(0, 'crab', true); foe(1, 2, 3); put(2, 'gull', true); S.hand = ['eel', 'flare', 'turtle', 'tide', 'oil']; log('Turn 3. The Warden shows its hand — answer it.'); }
  if (n === 2) { S.turn = 6; S.oil = S.oilMax = 6; S.foeHp = 18; S.youHp = 21; S.score = 640; S.kills = 3; put(0, 'turtle', true); foe(0, 3, 4); put(1, 'eel', true); foe(1, 4, 5); put(2, 'squid', true); S.hand = ['whale', 'glass', 'flare', 'mend']; selected = 0; laneCursor = 2; log('Hint: race the Lighthouse lane — its empty-lane hit pays best.'); }
  if (n === 3) { S.turn = 9; S.oil = S.oilMax = 6; S.foeHp = 7; S.youHp = 9; S.score = 1180; S.kills = 6; put(0, 'crab', true); foe(0, 4, 2); put(1, 'whale', true); foe(2, 5, 6); put(2, 'gull', true); S.hand = ['flare', 'mend', 'oil']; log('Last-light surge: your creatures hit +1. Finish it.'); }
  if (n === 4) { S.turn = 5; S.oil = S.oilMax = 5; S.foeHp = 26; S.youHp = 24; put(1, 'crab', true); foe(1, 1); S.hand = ['gull', 'eel', 'glass', 'tide', 'flare']; setTimeout(showRules, 50); }
  planIntent(); render();
}
if (params.get('shot')) shotState(Number(params.get('shot')));
else newGame('storm');
