// Ashen Banner — everything the player sees: battlefield tiles, unit tokens
// with class silhouettes, the turn-order ribbon, forecast panel and overlays.
import { CLASSES, COLS, ROWS, TERRAIN } from './maps-and-units.js';
import { activeUnit, terrainAt, unitAt } from './combat-rules.js';

const $ = (id) => document.getElementById(id);
export const els = {
  board: $('board'), ribbon: $('ribbon-list'), round: $('round-label'),
  battleName: $('battle-name'), objective: $('objective'),
  unitCard: $('unit-card'), forecast: $('forecast'), actions: $('actions'),
  log: $('log'), banner: $('banner'), floaters: $('floaters'),
  overlay: $('overlay'), sr: $('sr-status'),
};

export function buildBoard(onTile) {
  els.board.style.gridTemplateColumns = `repeat(${COLS}, var(--tile))`;
  els.board.innerHTML = '';
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const tile = document.createElement('div');
      tile.className = 'tile';
      tile.dataset.x = x;
      tile.dataset.y = y;
      tile.setAttribute('role', 'button');
      tile.addEventListener('click', () => onTile(x, y, 'click'));
      tile.addEventListener('mouseenter', () => onTile(x, y, 'hover'));
      els.board.appendChild(tile);
    }
  }
}

const tileEl = (x, y) => els.board.children[y * COLS + x];

function statusIcons(unit) {
  let icons = '';
  if (unit.shield > 0) icons += '🛡';
  if (unit.burning > 0) icons += '🔥';
  if (unit.marked > 0) icons += '◎';
  return icons;
}

/**
 * Repaint the whole stage from state + view hints:
 * view = { moveTiles, attackTiles, abilityTiles, healTiles, path, cursor,
 *          targetedId, aoeCentre, inspected }
 */
export function renderBattle(state, view) {
  els.battleName.textContent = state.spec.name;
  const foesLeft = state.units.filter((u) => u.alive && u.side === 'hollow').length;
  els.objective.innerHTML =
    `🎯 <b>Objective:</b> ${state.spec.objective} &nbsp;·&nbsp; Hollow remaining: <b>${foesLeft}</b>`;
  els.round.textContent = `ROUND ${state.round}`;
  renderRibbon(state);
  renderTiles(state, view);
  renderUnitCard(state, view.inspected ?? activeUnit(state));
  renderForecast(view.forecast);
  renderActions(view);
}

function renderRibbon(state) {
  const active = activeUnit(state);
  const order = [];
  const seen = new Set();
  for (const id of state.queue) {
    const unit = state.units.find((u) => u.id === id);
    if (unit && unit.alive && !seen.has(id)) { order.push(unit); seen.add(id); }
  }
  const waiting = state.units.filter((u) => u.alive && !seen.has(u.id))
    .sort((a, b) => b.spd - a.spd);
  els.ribbon.innerHTML = [...order, ...waiting].map((unit) => {
    const cls = ['ribbon-chip', unit.side,
      unit.id === state.activeId ? 'active' : '',
      seen.has(unit.id) ? '' : 'done'].join(' ');
    const shortName = unit.name.replace(/^(Ser|Old|Sister|Hollow|Cinder|Pale|Grave|Ash) /, '');
    return `<li class="${cls}" title="${unit.name} — ${CLASSES[unit.cls].title}">
      <span class="chip-glyph">${CLASSES[unit.cls].glyph}</span>${shortName}
      <span class="chip-hp">${unit.hp}♥</span></li>`;
  }).join('');
  if (active) els.sr.textContent = `${active.name}'s activation. Round ${state.round}.`;
}

function renderTiles(state, view) {
  const key = (x, y) => `${x},${y}`;
  const pathKeys = new Set((view.path ?? []).map((p) => key(p.x, p.y)));
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const el = tileEl(x, y);
      const terrain = TERRAIN[state.spec.rows[y][x]];
      const classes = ['tile', terrain.css];
      if (view.moveTiles?.has(key(x, y))) classes.push('move-range');
      if (view.attackTiles?.has(key(x, y))) classes.push('attack-range');
      if (view.abilityTiles?.has(key(x, y))) classes.push('ability-range');
      if (view.healTiles?.has(key(x, y))) classes.push('heal-range');
      if (pathKeys.has(key(x, y))) classes.push('path-dot');
      if (view.cursor && view.cursor.x === x && view.cursor.y === y) classes.push('cursor');
      if (view.aoeCentre
          && Math.abs(x - view.aoeCentre.x) <= 1
          && Math.abs(y - view.aoeCentre.y) <= 1) classes.push('aoe-preview');
      const unit = unitAt(state, x, y);
      if (unit && unit.id === view.targetedId) classes.push('targeted');
      el.className = classes.join(' ');
      el.title = `${terrain.name}${terrain.def ? ` · +${terrain.def} defence` : ''}`
        + `${terrain.cover ? ` · ${terrain.cover}% cover vs ranged` : ''}`
        + `${terrain.cost === Infinity ? ' · impassable' : terrain.cost > 1 ? ` · ${terrain.cost} move` : ''}`;
      let html = `<span class="terrain-icon">${terrain.icon}</span>`;
      if (terrain.tag) html += `<span class="terrain-tag">${terrain.tag}</span>`;
      if (unit) {
        const spent = unit.hasMoved && unit.hasActed;
        const hpPct = Math.max(0, Math.round((unit.hp / unit.maxHp) * 100));
        html += `<div class="unit ${unit.side} ${CLASSES[unit.cls].silhouette}
            ${unit.id === state.activeId ? 'active' : ''} ${spent ? 'spent' : ''}"
            data-unit="${unit.id}" title="${unit.name} — ${CLASSES[unit.cls].title}">
          ${CLASSES[unit.cls].glyph}
          <span class="status-icons">${statusIcons(unit)}</span>
          <span class="hp-num">${unit.hp}</span>
          ${spent ? '<span class="acted-mark">✓</span>' : ''}
          <span class="hpbar"><i class="${hpPct <= 35 ? 'low' : ''}" style="width:${hpPct}%"></i></span>
        </div>`;
      }
      el.innerHTML = html;
    }
  }
}

function renderUnitCard(state, unit) {
  if (!unit) { els.unitCard.innerHTML = '<h2>No unit</h2>'; return; }
  const cls = CLASSES[unit.cls];
  const ground = terrainAt(state, unit.x, unit.y);
  const hpPct = Math.max(0, Math.round((unit.hp / unit.maxHp) * 100));
  const status = [
    unit.shield > 0 ? `🛡 shield ${unit.shield}` : '',
    unit.burning > 0 ? `🔥 burning ${unit.burning}` : '',
    unit.marked > 0 ? `◎ marked ${unit.marked}` : '',
  ].filter(Boolean).join(' · ');
  els.unitCard.innerHTML = `
    <div class="uc-head">
      <div class="uc-glyph ${unit.side} ${cls.silhouette}">${cls.glyph}</div>
      <div><h2>${unit.name}</h2>
      <div class="uc-sub">${cls.title} · ${unit.side === 'dawn' ? 'Dawn Wardens' : 'Hollow Court'}
        · on ${ground.name.toLowerCase()}</div></div>
    </div>
    <div class="stat-grid">
      <div><b>${unit.hp}/${unit.maxHp}</b><span>Health</span></div>
      <div><b>${unit.atk}</b><span>Attack</span></div>
      <div><b>${unit.def + ground.def}</b><span>Defence</span></div>
      <div><b>${unit.move}</b><span>Move</span></div>
      <div><b>${unit.range[0]}–${unit.range[1]}</b><span>Range</span></div>
      <div><b>${unit.hit}%</b><span>Accuracy</span></div>
      <div><b>${unit.spd}</b><span>Speed</span></div>
      <div><b>${unit.hasMoved ? '✓' : '—'} / ${unit.hasActed ? '✓' : '—'}</b><span>Moved / Acted</span></div>
    </div>
    <div class="uc-hp"><i class="${hpPct <= 35 ? 'low' : ''}" style="width:${hpPct}%"></i></div>
    ${cls.ability ? `<div class="uc-note"><b>${cls.ability.icon} ${cls.ability.name}</b>
      ${unit.cooldown > 0 ? `(ready in ${unit.cooldown})` : '(ready)'} — ${cls.ability.text}</div>` : ''}
    ${status ? `<div class="uc-note">${status}</div>` : ''}`;
}

/** forecast = null | {title, rows:[[label, value, cls]], empty} */
function renderForecast(forecast) {
  if (!forecast) {
    els.forecast.innerHTML = `<h2>Forecast</h2>
      <div class="fc-empty">Hover an enemy in range to preview the shot:
      hit chance, damage, crit and the counterattack — before you commit.</div>`;
    return;
  }
  els.forecast.innerHTML = `<h2>Forecast</h2>
    <div class="fc-title">${forecast.title}</div>
    <div class="fc-rows">${forecast.rows.map(([label, value, cls]) =>
      `<div><span>${label}</span><b class="${cls ?? ''}">${value}</b></div>`).join('')}
    </div>`;
}

function renderActions(view) {
  els.actions.innerHTML = (view.actions ?? []).map((action, i) => `
    <button type="button" class="action-btn ${action.armed ? 'armed' : ''}"
      data-action="${action.id}" ${action.disabled ? 'disabled' : ''}>
      <b>${i + 1}. ${action.icon} ${action.name}</b><span>${action.hint}</span>
    </button>`).join('');
}

export function logLine(text, kind = '') {
  const li = document.createElement('li');
  li.className = kind;
  li.textContent = text;
  els.log.prepend(li);
  while (els.log.children.length > 40) els.log.lastChild.remove();
}

export function clearLog() { els.log.innerHTML = ''; }

export function showBanner(text) {
  els.banner.textContent = text;
  els.banner.classList.remove('show');
  void els.banner.offsetWidth; // restart the animation
  els.banner.classList.add('show');
}

/** Floating combat text over a tile, in board pixel coordinates. */
export function floatText(x, y, text, kind) {
  const tile = tileEl(x, y);
  const boardRect = els.board.getBoundingClientRect();
  const rect = tile.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = `floater ${kind}`;
  el.textContent = text;
  el.style.left = `${rect.left - boardRect.left + rect.width / 2}px`;
  el.style.top = `${rect.top - boardRect.top + 6}px`;
  els.floaters.appendChild(el);
  setTimeout(() => el.remove(), 1300);
}

export function flashTile(x, y, kind) {
  const el = tileEl(x, y);
  el.classList.add(kind === 'hit' ? 'flash-hit' : 'flash-miss');
  setTimeout(() => el.classList.remove('flash-hit', 'flash-miss'), 500);
}

export function showOverlay(html) {
  els.overlay.innerHTML = html;
  els.overlay.hidden = false;
}

export function hideOverlay() {
  els.overlay.hidden = true;
  els.overlay.innerHTML = '';
}
