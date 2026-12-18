// Painting the table: fighters, lanes, painted cards, the hand, the log
// and the title / help / win / loss panels. One render from state, so
// what the screenshots show is exactly what a player sees.

import { SUITS, cardNamed } from "./cards.js";
import { LANE_NAMES, cardPower, tablePowers } from "./rules.js";
import { DIFFICULTIES } from "./state.js";

const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/** One painted card. `effective` badges its lane power when on the table. */
export function cardHtml(card, { small = false, effective = null, delay = 0, extra = "", attrs = "" } = {}) {
  const cost = Array.from({ length: card.cost }, () => "<i></i>").join("");
  const pips = card.glyph.repeat(Math.min(card.value, 9));
  return `<div class="card ${card.suit}${small ? " small" : ""} ${extra}" style="animation-delay:${delay}ms" ${attrs}
      title="${esc(card.name)} — value ${card.value}, cost ${card.cost}. ${esc(card.trait)}">
    ${effective !== null ? `<div class="eff">${effective}</div>` : ""}
    <div class="corner">
      <div class="rank">${card.value}<span class="glyph">${card.glyph}</span></div>
      <div class="cost" title="Costs ${card.cost} lantern${card.cost > 1 ? "s" : ""}">${cost}</div>
    </div>
    <div class="art"><span class="big">${card.glyph}</span><span class="pips">${pips}</span></div>
    <div class="name">${esc(card.name)}</div>
    <div class="trait">${esc(card.trait)}</div>
  </div>`;
}

function fighterHtml(state, who) {
  const side = state[who];
  const pct = Math.max(0, Math.min(100, (side.life / side.maxLife) * 100));
  const face = who === "you" ? "🏮" : "🎭";
  return `<div class="fighter${state.hurt === who ? " hurt" : ""}">
    <div class="portrait ${who}">${face}</div>
    <div>
      <div class="who">${esc(side.name)}</div>
      <div class="life">${Math.max(0, side.life)} <small>/ ${side.maxLife} life</small></div>
      <div class="lifebar"><i style="width:${pct}%"></i></div>
    </div>
  </div>`;
}

function lanternsHtml(state) {
  const total = Math.max(state.lanterns, 7);
  const lamps = Array.from({ length: total }, (_, i) =>
    `<div class="lamp${i < state.lanterns ? " lit" : ""}"></div>`).join("");
  return `<div class="lanterns"><span class="label">Lanterns</span>${lamps}</div>`;
}

function laneHtml(state, lane, index, powers) {
  const wind = SUITS[lane.wind];
  const targetable = state.phase === "your-turn" && state.selected !== null && lane.you.length < 2;
  const sideCards = (cards, opposing) => {
    if (!cards.length) return `<div class="empty">no card yet</div>`;
    const trailing = cards.reduce((s, c) => s + c.value, 0)
      < opposing.reduce((s, c) => s + c.value, 0);
    return cards.map((card, i) => cardHtml(card, {
      small: true, delay: i * 90,
      effective: cardPower(card, lane.wind, trailing),
    })).join("");
  };
  const power = powers.lanes[index];
  const verdict = power.you > power.keeper ? `You lead by ${power.you - power.keeper}`
    : power.keeper > power.you ? `Keeper leads by ${power.keeper - power.you}` : "Even";
  return `<section class="lane${targetable ? " targetable" : ""}" data-lane="${index}">
    <div class="lane-head">
      <span class="lane-name">${LANE_NAMES[index]} · ${"QWE"[index]}</span>
      <span class="wind" style="color:${windColor(lane.wind)}">wind ${wind.glyph} ${wind.label} +2</span>
    </div>
    <div class="side">${sideCards(lane.keeper, lane.you)}</div>
    <div class="clash-line">
      <div class="power${power.keeper > power.you ? " winning" : ""}">🎭 ${power.keeper}</div>
      <div class="power${power.you > power.keeper ? " winning" : ""}">🏮 ${power.you} · ${verdict}</div>
    </div>
    <div class="side">${sideCards(lane.you, lane.keeper)}</div>
  </section>`;
}

function windColor(suit) {
  return { ember: "#ff9a8a", tide: "#8ec9f2", leaf: "#9adba6", star: "#ffd98a" }[suit];
}

function handHtml(state) {
  return state.you.hand.map((card, i) => {
    const classes = [
      state.selected === i ? "selected" : "",
      card.cost > state.lanterns ? "unaffordable" : "",
    ].join(" ");
    const html = cardHtml(card, { delay: i * 70, extra: classes, attrs: `data-hand="${i}"` });
    return html.replace(/(<div class="trait">[^<]*<\/div>)/, `$1<div class="key">${i + 1}</div>`);
  }).join("");
}

function tableHtml(state) {
  const powers = tablePowers(state);
  const combos = [...powers.myCombo.earned.map((c) => `Your ${c}`),
                  ...powers.theirCombo.earned.map((c) => `Keeper's ${c}`)];
  const phaseText = state.screen === "won" ? "The river is lit"
    : state.screen === "lost" ? "The last lantern dies"
    : state.phase === "your-turn" ? "Your move"
    : state.phase === "keeper-turn" ? "The Keeper plays…" : "The clash!";
  const backs = state.keeper.hand.map((_, i) =>
    `<div class="card back" style="animation-delay:${i * 70}ms"></div>`).join("");
  return `
  <div class="topbar">
    ${fighterHtml(state, "keeper")}
    <div class="roundbox">
      <div class="round">Nine Lanterns · Round ${state.round}</div>
      <div class="phase">${phaseText}</div>
    </div>
    ${fighterHtml(state, "you")}
    ${lanternsHtml(state)}
  </div>
  <div class="opp-row">
    <div class="deck-pile">Keeper's hand<br><b>${state.keeper.hand.length} cards</b> · deck ${state.keeper.deck.length}</div>
    <div class="opp-hand">${backs}</div>
    <div class="banner">${esc(state.banner)}${combos.length ? ` <b>${esc(combos.join(" · "))}</b>` : ""}</div>
    <div class="deck-pile">Your deck<br><b>${state.you.deck.length} cards</b> · spent ${state.you.discard.length}</div>
  </div>
  <div class="lanes">${state.lanes.map((lane, i) => laneHtml(state, lane, i, powers)).join("")}</div>
  <div class="hand-row">
    <div class="log"><h3>Festival log</h3>${state.log.slice(0, 5).map((line) => `<p>${esc(line)}</p>`).join("")}</div>
    <div class="hand">${handHtml(state)}</div>
    <div class="controls">
      <button class="btn" id="end-turn" ${state.phase !== "your-turn" || state.screen !== "play" ? "disabled" : ""}>
        End turn — clash ⏎</button>
      <button class="btn ghost" id="undo" ${state.playedThisRound.length && state.phase === "your-turn" ? "" : "disabled"}>
        Take back last card (U)</button>
      <button class="btn ghost" id="help">How to play (H) · Sound ${state.muted ? "off" : "on"} (M)</button>
    </div>
  </div>
  <div class="hintbar">Click a card (or press <b>1–5</b>), then a lane (or <b>Q W E</b>).
    Match the lane's <b>wind suit</b> for +2 · same value in two lanes is an <b>Echo pair</b> ·
    winning a lane deals the difference as damage.</div>`;
}

function titleHtml(state) {
  const showcase = [cardNamed("ember", 9), cardNamed("tide", 7), cardNamed("star", 9), cardNamed("leaf", 6)];
  const cards = showcase.map((card, i) =>
    `<div style="--tilt:${[-5, -2, 2, 5][i]}deg">${cardHtml(card, { delay: i * 110 })}</div>`).join("");
  const levels = Object.entries(DIFFICULTIES).map(([key, level]) =>
    `<button data-difficulty="${key}" class="${state.difficulty === key ? "on" : ""}">${level.label}</button>`).join("");
  return `<div class="overlay"><div class="panel">
    <div class="lantern-string">🏮 ✦ 🏮 ✦ 🏮</div>
    <h1 class="title">Nine Lanterns</h1>
    <p class="subtitle">A suit-and-lane card duel against the Keeper of the river festival</p>
    <div class="title-cards">${cards}</div>
    <div class="rules-grid">
      <div class="rule"><b>🏮 Spend lanterns</b>Each round lights more lanterns. Cards cost 1–3; play up to two into each of the three lanes.</div>
      <div class="rule"><b>🌬 Ride the wind</b>Every lane favours a suit (▲ Ember ● Tide ◆ Leaf ★ Star): matching cards gain +2, Stars always do.</div>
      <div class="rule"><b>⚔ Win lanes, deal damage</b>The Keeper answers, then lanes clash. Win by more, hurt by more. Echo pairs and Rainbows add power.</div>
    </div>
    <div class="difficulty">${levels}</div>
    <button class="btn big-btn" id="start">Light the first lantern ⏎</button>
    <p class="subtitle" style="margin-top:12px;font-size:15px">Mouse or keys 1–5 + Q W E · H for help · snuff the Keeper's life before yours goes out</p>
  </div></div>`;
}

function helpHtml() {
  return `<div class="overlay"><div class="panel">
    <h1 class="title" style="font-size:48px">How to play</h1>
    <div class="rules-grid" style="margin-top:18px">
      <div class="rule"><b>Your turn</b>Click a hand card (keys 1–5), then a lane (Q W E). Lanterns pay the cost printed on the card. U takes a play back.</div>
      <div class="rule"><b>Suits</b>▲ Ember burns for +1 damage · ● Tide flows +2 when trailing · ◆ Leaf mends 1 · ★ Star is wild for wind.</div>
      <div class="rule"><b>Combos</b>Echo pair: same value in two lanes, +2 each. Rainbow: three lanes led by three suits, +1 everywhere.</div>
      <div class="rule"><b>The Keeper</b>It sees your lanes before answering — bait a lane cheaply, or hold a Star back for the lane it must defend.</div>
      <div class="rule"><b>The clash</b>Each lane compares power; the difference (at most 5, plus Ember burn) is damage to the loser's life. Cards then discard and hands refill to five.</div>
      <div class="rule"><b>Winning</b>Reduce the Keeper to 0 life before yours is snuffed. Lanterns grow from 4 to 7 as rounds pass.</div>
    </div>
    <button class="btn big-btn" id="close-help">Back to the table</button>
  </div></div>`;
}

function endHtml(state) {
  const won = state.screen === "won";
  const confetti = won ? `<div class="confetti">${Array.from({ length: 60 }, (_, i) => {
    const colours = ["#f2b544", "#e2483d", "#2e7fc2", "#3f9e57", "#ffd98a"];
    return `<i style="left:${(i * 37) % 100}%;background:${colours[i % colours.length]};
      animation-duration:${2.4 + (i % 7) * 0.35}s;animation-delay:${(i % 11) * 0.16}s"></i>`;
  }).join("")}</div>` : "";
  return `${confetti}<div class="overlay"><div class="panel">
    <div class="lantern-string">${won ? "🏮 ✦ 🏮 ✦ 🏮" : "· · ·"}</div>
    <h1 class="end-title${won ? "" : " lost"}">${won ? "You Win!" : "You Lose"}</h1>
    <p class="end-line">${esc(state.banner)}</p>
    <div class="score-strip">
      <span><b>${Math.max(0, state.you.life)}</b>your life left</span>
      <span><b>${state.round}</b>rounds played</span>
      <span><b>${state.stats.damageDealt}</b>damage dealt</span>
      <span><b>${Math.max(0, state.keeper.life)}</b>Keeper's life</span>
    </div>
    <button class="btn big-btn" id="again">Play again (R)</button>
  </div></div>`;
}

/** Paint the whole app from state. */
export function render(state, root) {
  let html = tableHtml(state);
  if (state.screen === "title") html += titleHtml(state);
  else if (state.screen === "won" || state.screen === "lost") html += endHtml(state);
  else if (state.helpOpen) html += helpHtml();
  root.innerHTML = html;
}
