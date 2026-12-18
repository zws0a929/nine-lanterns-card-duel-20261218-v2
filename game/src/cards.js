// The deck of Nine Lanterns: four painted suits, values one to nine.
// A card's cost in lanterns, its suit trait and its name all live here,
// so the rules and the renderer read the same facts.

export const SUITS = {
  ember: { key: "ember", glyph: "▲", label: "Ember", trait: "Burn: +1 damage if its lane is won" },
  tide:  { key: "tide",  glyph: "●", label: "Tide",  trait: "Flow: +2 power in a lane you trail" },
  leaf:  { key: "leaf",  glyph: "◆", label: "Leaf",  trait: "Mend: heal 1 if its lane is won" },
  star:  { key: "star",  glyph: "★", label: "Star",  trait: "Wild: always catches the wind (+2)" },
};

const VALUE_WORDS = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];

// The nines are the festival's named cards; the rest are suit + value.
const NINE_NAMES = {
  ember: "The Last Bonfire",
  tide: "The Ninth Wave",
  leaf: "The Oldest Oak",
  star: "The Ninth Lantern",
};

/** Lantern cost of a value: cheap sparks, dear bonfires. */
export function costOf(value) {
  if (value <= 3) return 1;
  if (value <= 6) return 2;
  return 3;
}

let nextId = 1;

/** One painted card. `id` is unique per physical card in a match. */
export function makeCard(suitKey, value) {
  const suit = SUITS[suitKey];
  return {
    id: nextId++,
    suit: suitKey,
    glyph: suit.glyph,
    value,
    cost: costOf(value),
    name: value === 9 ? NINE_NAMES[suitKey] : `${suit.label} ${VALUE_WORDS[value]}`,
    trait: suit.trait,
  };
}

/** A fresh 36-card deck: every suit, one through nine. */
export function buildDeck() {
  const deck = [];
  for (const suitKey of Object.keys(SUITS)) {
    for (let value = 1; value <= 9; value++) deck.push(makeCard(suitKey, value));
  }
  return deck;
}

/** Fisher–Yates shuffle driven by the match's seeded random source. */
export function shuffle(deck, random) {
  const cards = [...deck];
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

/** A small deterministic random source, so a seed replays the same match. */
export function seededRandom(seed) {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** Look a card up by suit and value — used to stage the screenshot table. */
export function cardNamed(suitKey, value) {
  return makeCard(suitKey, value);
}
