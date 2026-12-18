// Match state: two fighters, their decks and hands, three lanes with a
// turning wind, and the round flow from deal to clash to next deal.

import { buildDeck, shuffle, seededRandom, cardNamed } from "./cards.js";
import { lanternsForRound, resolveClash } from "./rules.js";

export const START_LIFE = 24;
export const HAND_SIZE = 5;
const WIND_ORDER = ["ember", "tide", "leaf", "star"];

export const DIFFICULTIES = {
  // The Keeper answers with full sight of your lanes, so it pays for
  // that knowledge in lanterns and life except on Storm.
  calm:   { label: "Calm",   keeperLife: 20, keeperLanterns: -2, wobble: 3.2 },
  keeper: { label: "Keeper", keeperLife: 22, keeperLanterns: -1, wobble: 1.8 },
  storm:  { label: "Storm",  keeperLife: 26, keeperLanterns: 0,  wobble: 0.5 },
};

function fighter(name, life, deck) {
  return { name, life, maxLife: life, deck, hand: [], discard: [] };
}

function drawUpTo(state, who) {
  const side = state[who];
  while (side.hand.length < HAND_SIZE) {
    if (!side.deck.length) {
      if (!side.discard.length) break;
      side.deck = shuffle(side.discard, state.random);
      side.discard = [];
    }
    side.hand.push(side.deck.pop());
  }
}

/** Winds for a round: each lane's suit turns one step every round. */
export function windsForRound(round) {
  return [0, 1, 2].map((lane) => WIND_ORDER[(round + lane) % WIND_ORDER.length]);
}

export function newMatch({ seed = 1, difficulty = "keeper" } = {}) {
  const random = seededRandom(seed);
  const level = DIFFICULTIES[difficulty] ?? DIFFICULTIES.keeper;
  const state = {
    seed, difficulty, level, random,
    screen: "title",           // title | play | won | lost
    phase: "your-turn",        // your-turn | keeper-turn | clash
    round: 1,
    you: fighter("You", START_LIFE, shuffle(buildDeck(), random)),
    keeper: fighter("The Keeper", level.keeperLife, shuffle(buildDeck(), random)),
    lanes: windsForRound(1).map((wind) => ({ wind, you: [], keeper: [] })),
    lanterns: lanternsForRound(1),
    keeperLanterns: 0,
    selected: null,            // hand index of the lifted card
    playedThisRound: [],       // {card, lane} so a play can be taken back
    banner: "Light your lanterns. The Keeper is watching.",
    log: ["The festival opens. Three lanes, one wind each."],
    hurt: null,                // "you" | "keeper" — flashes the portrait
    stats: { damageDealt: 0, lanesWon: 0, combos: 0 },
    muted: false,
    helpOpen: false,
  };
  drawUpTo(state, "you");
  drawUpTo(state, "keeper");
  return state;
}

export function startMatch(state) {
  state.screen = "play";
  state.banner = `Round 1 — the wind favours ${state.lanes.map((l) => l.wind).join(", ")}.`;
  return state;
}

/** Play hand card `handIndex` into `lane`; returns false when illegal. */
export function playCard(state, handIndex, laneIndex) {
  if (state.phase !== "your-turn" || state.screen !== "play") return false;
  const card = state.you.hand[handIndex];
  const lane = state.lanes[laneIndex];
  if (!card || !lane || lane.you.length >= 2 || card.cost > state.lanterns) return false;
  state.you.hand.splice(handIndex, 1);
  lane.you.push(card);
  state.lanterns -= card.cost;
  state.selected = null;
  state.playedThisRound.push({ card, lane: laneIndex });
  state.log.unshift(`You play ${card.name} (${card.value}) to the lane.`);
  return true;
}

/** Take back your most recent play this round, lanterns refunded. */
export function undoLastPlay(state) {
  if (state.phase !== "your-turn") return false;
  const last = state.playedThisRound.pop();
  if (!last) return false;
  const lane = state.lanes[last.lane];
  lane.you = lane.you.filter((c) => c.id !== last.card.id);
  state.you.hand.push(last.card);
  state.lanterns += last.card.cost;
  state.log.unshift(`You take ${last.card.name} back.`);
  return true;
}

/** The Keeper commits a card during its turn. */
export function keeperPlays(state, handIndex, laneIndex) {
  const card = state.keeper.hand[handIndex];
  const lane = state.lanes[laneIndex];
  if (!card || !lane || lane.keeper.length >= 2 || card.cost > state.keeperLanterns) return false;
  state.keeper.hand.splice(handIndex, 1);
  lane.keeper.push(card);
  state.keeperLanterns -= card.cost;
  state.log.unshift(`The Keeper answers with ${card.name} (${card.value}).`);
  return true;
}

/** End your turn: the Keeper gets its lanterns and the floor. */
export function beginKeeperTurn(state) {
  state.phase = "keeper-turn";
  state.selected = null;
  state.keeperLanterns = Math.max(1, lanternsForRound(state.round) + state.level.keeperLanterns);
  state.banner = "The Keeper studies your lanes…";
}

/**
 * Clash, then either end the match or deal the next round:
 * damage and mending land, lane cards are discarded, hands refill,
 * the wind turns and lanterns are relit.
 */
export function clashAndAdvance(state) {
  const result = resolveClash(state);
  state.keeper.life -= result.damageToKeeper;
  state.you.life -= result.damageToYou;
  state.you.life = Math.min(state.you.maxLife, state.you.life + result.healYou);
  state.keeper.life = Math.min(state.keeper.maxLife, state.keeper.life + result.healKeeper);
  state.stats.damageDealt += result.damageToKeeper;
  state.hurt = result.damageToKeeper > result.damageToYou ? "keeper"
    : result.damageToYou > 0 ? "you" : null;
  for (const event of [...result.events].reverse()) state.log.unshift(event);
  state.log = state.log.slice(0, 30);

  if (state.keeper.life <= 0 || state.you.life <= 0) {
    state.screen = state.keeper.life <= 0 && state.you.life > 0 ? "won" : "lost";
    if (state.keeper.life <= 0 && state.you.life <= 0) {
      state.screen = state.you.life >= state.keeper.life ? "won" : "lost";
    }
    state.banner = state.screen === "won"
      ? "Every lantern on the river is lit."
      : "The Keeper snuffs your last lantern.";
    return state;
  }

  for (const lane of state.lanes) {
    state.you.discard.push(...lane.you);
    state.keeper.discard.push(...lane.keeper);
    lane.you = [];
    lane.keeper = [];
  }
  state.round += 1;
  const winds = windsForRound(state.round);
  state.lanes.forEach((lane, i) => { lane.wind = winds[i]; });
  state.lanterns = lanternsForRound(state.round);
  state.playedThisRound = [];
  state.phase = "your-turn";
  drawUpTo(state, "you");
  drawUpTo(state, "keeper");
  state.banner = `Round ${state.round} — ${state.lanterns} lanterns lit.`;
  return state;
}

/**
 * A staged mid-match table for screenshots (?shot=table): a real state
 * the renderer draws exactly as it draws play — round 4, both sides
 * committed, an Echo pair on the table and a card lifted in hand.
 */
export function stageTableShot(state) {
  state.screen = "play";
  state.round = 4;
  state.you.life = 17;
  state.keeper.life = 15;
  state.lanterns = 3;
  state.lanes = [
    { wind: "ember", you: [cardNamed("ember", 7), cardNamed("tide", 4)], keeper: [cardNamed("leaf", 8)] },
    { wind: "star",  you: [cardNamed("star", 7)], keeper: [cardNamed("ember", 6), cardNamed("tide", 3)] },
    { wind: "leaf",  you: [cardNamed("leaf", 5)], keeper: [cardNamed("star", 5)] },
  ];
  state.you.hand = [
    cardNamed("ember", 3), cardNamed("tide", 8), cardNamed("star", 9),
    cardNamed("leaf", 2), cardNamed("ember", 5),
  ];
  state.keeper.hand = [cardNamed("tide", 6), cardNamed("leaf", 7), cardNamed("ember", 2), cardNamed("star", 4)];
  state.selected = 2;
  state.banner = "Echo pair on the table — the two Sevens sing together.";
  state.log = [
    "The Keeper answers with Ember Six (6).",
    "You play Ember Seven (7) to the lane.",
    "Round 4 — 5 lanterns lit.",
  ];
  return state;
}

/** Stage the win or loss screen over a finished table (?shot=win|loss). */
export function stageEndShot(state, won) {
  stageTableShot(state);
  state.selected = null;
  state.screen = won ? "won" : "lost";
  state.round = 7;
  state.you.life = won ? 11 : 0;
  state.keeper.life = won ? 0 : 9;
  state.stats = { damageDealt: won ? 31 : 18, lanesWon: won ? 9 : 5, combos: won ? 4 : 2 };
  state.banner = won ? "Every lantern on the river is lit." : "The Keeper snuffs your last lantern.";
  return state;
}
