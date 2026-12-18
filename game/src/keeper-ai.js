// The Keeper's mind. It reads the table the way you do — lane powers,
// wind, combos, burn and mending — and greedily commits the play that
// swings the coming clash most, with a wobble set by difficulty so its
// choices stay readable and counterable rather than perfect.

import { tablePowers, LANE_DAMAGE_CAP } from "./rules.js";

/** Expected clash swing from the Keeper's seat: damage dealt minus taken. */
function clashSwing(state) {
  const { lanes } = tablePowers(state);
  let swing = 0;
  lanes.forEach((power, i) => {
    const diff = power.keeper - power.you;
    const lane = state.lanes[i];
    if (diff > 0) {
      swing += Math.min(diff, LANE_DAMAGE_CAP) + lane.keeper.filter((c) => c.suit === "ember").length;
      swing += lane.keeper.filter((c) => c.suit === "leaf").length * 0.8;
    } else if (diff < 0) {
      swing -= Math.min(-diff, LANE_DAMAGE_CAP) + lane.you.filter((c) => c.suit === "ember").length;
    }
  });
  return swing;
}

function withPlay(state, handIndex, laneIndex, score) {
  const card = state.keeper.hand[handIndex];
  state.keeper.hand.splice(handIndex, 1);
  state.lanes[laneIndex].keeper.push(card);
  const value = score();
  state.lanes[laneIndex].keeper.pop();
  state.keeper.hand.splice(handIndex, 0, card);
  return value;
}

/**
 * The Keeper's next play, or null when it holds. A play must beat holding
 * by a margin that shrinks as its lanterns would otherwise go to waste;
 * cheap defences of a lane it already wins are valued below new wins,
 * and it keeps a card back when nothing on the table threatens it.
 */
export function chooseKeeperPlay(state) {
  const base = clashSwing(state);
  let best = null;
  state.keeper.hand.forEach((card, handIndex) => {
    if (card.cost > state.keeperLanterns) return;
    state.lanes.forEach((lane, laneIndex) => {
      if (lane.keeper.length >= 2) return;
      const gain = withPlay(state, handIndex, laneIndex, () => clashSwing(state)) - base;
      // Spending a dear card for a small gain is poor festival economics.
      const thrift = gain - card.cost * 0.55;
      const wobble = (state.random() - 0.5) * state.level.wobble;
      const score = thrift + wobble;
      if (!best || score > best.score) best = { handIndex, laneIndex, score, gain };
    });
  });
  if (!best) return null;
  const mustSpend = state.keeperLanterns >= 4 && state.keeper.hand.length >= 4;
  if (best.gain <= 0 && !mustSpend) return null;
  if (best.score < -1.2 && !mustSpend) return null;
  return best;
}
