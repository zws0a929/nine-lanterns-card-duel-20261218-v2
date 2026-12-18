// The laws of the table: wind, combos, lane power and the clash.
// Pure functions over a lane — no state is kept here, so the Keeper's
// planning and the real clash always agree on the numbers.

export const LANE_NAMES = ["West Bridge", "Market Row", "Harbour Steps"];
export const MAX_PER_LANE = 2;
export const WIND_BONUS = 2;
// A lane can only carry so much hurt in one clash — spreading across
// lanes beats piling everything into one, and matches last long enough
// for the wind to turn.
export const LANE_DAMAGE_CAP = 5;

/** Does this card catch the lane's wind? Stars are wild and always do. */
export function catchesWind(card, windSuit) {
  return card.suit === windSuit || card.suit === "star";
}

/**
 * Effective power of one card in a lane.
 * `trailing` is true when the other side's raw lane total is higher,
 * which is what wakes a Tide card's Flow.
 */
export function cardPower(card, windSuit, trailing) {
  let power = card.value;
  if (catchesWind(card, windSuit)) power += WIND_BONUS;
  if (card.suit === "tide" && trailing) power += 2;
  return power;
}

function rawTotal(cards) {
  return cards.reduce((sum, card) => sum + card.value, 0);
}

/** Sum of one side of a lane, wind and Flow included. */
export function lanePower(cards, windSuit, opposingCards) {
  const trailing = rawTotal(cards) < rawTotal(opposingCards);
  return cards.reduce((sum, card) => sum + cardPower(card, windSuit, trailing), 0);
}

/**
 * Combos a side earns across all three lanes:
 *  - Echo pair: the same value in two different lanes, +2 to each such lane.
 *  - Rainbow: three lanes led by three different suits, +1 to every lane.
 * Returns a per-lane bonus array plus the names earned, for the banner.
 */
export function comboBonuses(lanesCards) {
  const bonus = [0, 0, 0];
  const earned = [];
  const lanesByValue = new Map();
  lanesCards.forEach((cards, lane) => {
    for (const card of cards) {
      if (!lanesByValue.has(card.value)) lanesByValue.set(card.value, new Set());
      lanesByValue.get(card.value).add(lane);
    }
  });
  let echo = false;
  for (const lanes of lanesByValue.values()) {
    if (lanes.size >= 2) {
      echo = true;
      for (const lane of lanes) bonus[lane] += 2;
    }
  }
  if (echo) earned.push("Echo pair +2");
  const leadSuits = lanesCards.map((cards) => (cards.length ? cards[0].suit : null));
  if (leadSuits.every(Boolean) && new Set(leadSuits).size === 3) {
    earned.push("Rainbow +1");
    for (let lane = 0; lane < 3; lane++) bonus[lane] += 1;
  }
  return { bonus, earned };
}

/** Full power of both sides of every lane, combos folded in. */
export function tablePowers(state) {
  const mine = state.lanes.map((lane) => lane.you);
  const theirs = state.lanes.map((lane) => lane.keeper);
  const myCombo = comboBonuses(mine);
  const theirCombo = comboBonuses(theirs);
  const lanes = state.lanes.map((lane, i) => ({
    you: lanePower(lane.you, lane.wind, lane.keeper) + myCombo.bonus[i],
    keeper: lanePower(lane.keeper, lane.wind, lane.you) + theirCombo.bonus[i],
  }));
  return { lanes, myCombo, theirCombo };
}

/**
 * Resolve the clash at the end of a round.
 * Winning a lane deals the power difference as damage; Ember adds burn,
 * Leaf mends its owner. Returns the events for the log and the banner.
 */
export function resolveClash(state) {
  const { lanes } = tablePowers(state);
  const events = [];
  let damageToKeeper = 0;
  let damageToYou = 0;
  let healYou = 0;
  let healKeeper = 0;
  lanes.forEach((power, i) => {
    const lane = state.lanes[i];
    const diff = power.you - power.keeper;
    if (diff > 0) {
      const burn = lane.you.filter((c) => c.suit === "ember").length;
      const dealt = Math.min(diff, LANE_DAMAGE_CAP) + burn;
      damageToKeeper += dealt;
      healYou += lane.you.filter((c) => c.suit === "leaf").length;
      events.push(`${LANE_NAMES[i]} is yours ${power.you}–${power.keeper}: ${dealt} damage${burn ? " (burn included)" : ""}.`);
    } else if (diff < 0) {
      const burn = lane.keeper.filter((c) => c.suit === "ember").length;
      const dealt = Math.min(-diff, LANE_DAMAGE_CAP) + burn;
      damageToYou += dealt;
      healKeeper += lane.keeper.filter((c) => c.suit === "leaf").length;
      events.push(`${LANE_NAMES[i]} falls ${power.you}–${power.keeper}: you take ${dealt}.`);
    } else if (lane.you.length || lane.keeper.length) {
      events.push(`${LANE_NAMES[i]} holds even at ${power.you}.`);
    }
  });
  return { events, damageToKeeper, damageToYou, healYou, healKeeper };
}

/** Lanterns granted in a round: the festival brightens as the night deepens. */
export function lanternsForRound(round) {
  return Math.min(4 + Math.floor((round - 1) / 2), 7);
}
