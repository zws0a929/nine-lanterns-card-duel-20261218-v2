// Nine Lanterns — entry point. Wires mouse and keyboard to the match,
// runs the Keeper's turn as a readable sequence of plays, and honours
// ?shot=title|table|win|loss&seed=N for the maker's screenshots.

import {
  newMatch, startMatch, playCard, undoLastPlay,
  beginKeeperTurn, keeperPlays, clashAndAdvance,
  stageTableShot, stageEndShot,
} from "./state.js";
import { chooseKeeperPlay } from "./keeper-ai.js";
import { render } from "./render.js";
import { playCue } from "./sound.js";

const root = document.getElementById("app");
const params = new URLSearchParams(location.search);
const seed = Number(params.get("seed")) || Math.floor(Math.random() * 1e9);
let state = newMatch({ seed, difficulty: params.get("difficulty") || "keeper" });

const shot = params.get("shot");
if (shot === "table") stageTableShot(state);
else if (shot === "win") stageEndShot(state, true);
else if (shot === "loss") stageEndShot(state, false);
else if (shot === "play") startMatch(state);

function draw() {
  render(state, root);
}

function freshMatch(difficulty = state.difficulty) {
  const muted = state.muted;
  state = newMatch({ seed: Math.floor(Math.random() * 1e9), difficulty });
  state.muted = muted;
  startMatch(state);
  playCue("deal", state.muted);
  draw();
}

function pickCard(index) {
  if (state.screen !== "play" || state.phase !== "your-turn") return;
  const card = state.you.hand[index];
  if (!card) return;
  if (card.cost > state.lanterns) {
    state.banner = `${card.name} costs ${card.cost} lanterns — you have ${state.lanterns}.`;
    playCue("denied", state.muted);
    draw();
    return;
  }
  state.selected = state.selected === index ? null : index;
  playCue("pick", state.muted);
  draw();
}

function commitToLane(laneIndex) {
  if (state.selected === null) return;
  const card = state.you.hand[state.selected];
  if (playCard(state, state.selected, laneIndex)) {
    state.banner = `${card.name} takes its place. ${state.lanterns} lantern${state.lanterns === 1 ? "" : "s"} still lit.`;
    playCue("play", state.muted);
  } else {
    state.banner = "That lane already holds two of your cards.";
    playCue("denied", state.muted);
  }
  draw();
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** The Keeper answers one card at a time, then the lanes clash. */
async function runKeeperTurn() {
  beginKeeperTurn(state);
  draw();
  await wait(650);
  for (let guard = 0; guard < 8; guard++) {
    const move = chooseKeeperPlay(state);
    if (!move) break;
    keeperPlays(state, move.handIndex, move.laneIndex);
    playCue("keeper", state.muted);
    draw();
    await wait(720);
  }
  state.phase = "clash";
  state.banner = "The lanes clash!";
  playCue("clash", state.muted);
  draw();
  await wait(950);
  clashAndAdvance(state);
  if (state.screen === "won") playCue("win", state.muted);
  else if (state.screen === "lost") playCue("lose", state.muted);
  else playCue("deal", state.muted);
  draw();
  state.hurt = null;
}

function endTurn() {
  if (state.screen !== "play" || state.phase !== "your-turn") return;
  runKeeperTurn();
}

root.addEventListener("click", (event) => {
  const hand = event.target.closest("[data-hand]");
  const lane = event.target.closest("[data-lane]");
  const level = event.target.closest("[data-difficulty]");
  if (event.target.id === "start") { startMatch(state); playCue("deal", state.muted); draw(); }
  else if (event.target.id === "again") freshMatch();
  else if (event.target.id === "end-turn") endTurn();
  else if (event.target.id === "undo") { if (undoLastPlay(state)) playCue("pick", state.muted); draw(); }
  else if (event.target.id === "help") { state.helpOpen = true; draw(); }
  else if (event.target.id === "close-help") { state.helpOpen = false; draw(); }
  else if (level) {
    const muted = state.muted;
    state = newMatch({ seed, difficulty: level.dataset.difficulty });
    state.muted = muted;
    draw();
  }
  else if (hand) pickCard(Number(hand.dataset.hand));
  else if (lane && state.selected !== null) commitToLane(Number(lane.dataset.lane));
});

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (state.screen === "title" && (key === "enter" || key === " ")) {
    startMatch(state); playCue("deal", state.muted); draw(); return;
  }
  if ((state.screen === "won" || state.screen === "lost") && (key === "r" || key === "enter")) {
    freshMatch(); return;
  }
  if (key === "h") { state.helpOpen = !state.helpOpen; draw(); return; }
  if (key === "m") { state.muted = !state.muted; draw(); return; }
  if (state.screen !== "play" || state.helpOpen) return;
  if (key >= "1" && key <= "5") pickCard(Number(key) - 1);
  else if (key === "q") commitToLane(0);
  else if (key === "w") commitToLane(1);
  else if (key === "e") commitToLane(2);
  else if (key === "u") { if (undoLastPlay(state)) playCue("pick", state.muted); draw(); }
  else if (key === "enter") endTurn();
  else if (key === "escape") { state.selected = null; draw(); }
});

draw();
