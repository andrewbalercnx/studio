/**
 * A picture for each story choice, so a child who cannot read can still tell the three apart
 * (issue #181). Chosen on the server when a turn is recorded, so every client draws the same:
 *
 *   - the first cast member the option names, other than the hero (the hero is in every choice):
 *     `{ kind: 'cast', castId, avatarUrl }`, with the avatar when it is drawn already;
 *   - else the icon for the earliest word in the option that the table below knows:
 *     `{ kind: 'icon', icon }` ("A treasure chest, half hidden in the sand" → treasure);
 *   - else null: the card shows only its colour and shape.
 *
 * Words, not a model call: a turn already waits on the storyteller, and a fixed table is free,
 * instant and the same every time. Clients map each key in TURN_ICON_KEYS to a drawing.
 */
import type { TurnIconKey, TurnOptionPicture } from '../data/schemas/story';
import { extractCastIds } from './tokens';

/** Each icon and the words that call for it (whole words, any case; a trailing s or es is allowed). */
const ICON_WORDS: Record<TurnIconKey, string[]> = {
  treasure: ['treasure', 'chest', 'gold', 'coin', 'jewel', 'gem', 'diamond', 'pirate'],
  map: ['map', 'clue', 'trail'],
  key: ['key', 'lock', 'secret'],
  door: ['door', 'gate', 'tunnel', 'portal'],
  castle: ['castle', 'palace', 'tower', 'kingdom', 'knight'],
  crown: ['crown', 'king', 'queen', 'prince', 'princess'],
  home: ['house', 'home', 'cottage', 'hut', 'treehouse', 'bedroom', 'kitchen', 'garden'],
  tree: ['tree', 'forest', 'wood', 'woods', 'jungle', 'branch', 'leaf', 'leaves'],
  flower: ['flower', 'rose', 'daisy', 'meadow', 'petal', 'seed'],
  mountain: ['mountain', 'hill', 'cliff', 'volcano', 'rock'],
  cave: ['cave', 'den', 'burrow', 'hole'],
  water: ['sea', 'ocean', 'river', 'lake', 'pond', 'beach', 'wave', 'island', 'swim', 'splash', 'puddle', 'sand'],
  boat: ['boat', 'ship', 'raft', 'sail', 'canoe'],
  car: ['car', 'bus', 'truck', 'tractor', 'bike', 'bicycle', 'scooter'],
  train: ['train', 'railway', 'station'],
  plane: ['plane', 'aeroplane', 'airplane', 'helicopter', 'balloon', 'fly', 'flying'],
  rocket: ['rocket', 'space', 'planet', 'astronaut', 'alien', 'spaceship'],
  star: ['star', 'shooting star', 'twinkle', 'wish'],
  moon: ['moon', 'night', 'bedtime', 'sleep', 'dream'],
  sun: ['sun', 'sunny', 'morning', 'summer'],
  cloud: ['cloud', 'sky', 'wind'],
  rain: ['rain', 'storm', 'thunder', 'umbrella'],
  snow: ['snow', 'snowman', 'ice', 'winter', 'frozen'],
  dragon: ['dragon', 'dinosaur', 'monster', 'unicorn'],
  dog: ['dog', 'puppy', 'puppies', 'pup', 'wolf', 'wolves', 'fox'],
  cat: ['cat', 'kitten', 'kitty', 'kitties', 'lion', 'tiger'],
  rabbit: ['rabbit', 'bunny', 'bunnies', 'hare', 'mouse', 'mice', 'squirrel', 'hedgehog'],
  bird: ['bird', 'owl', 'duck', 'parrot', 'chicken', 'penguin', 'egg', 'nest'],
  fish: ['fish', 'shark', 'whale', 'dolphin', 'octopus', 'crab', 'mermaid'],
  bug: ['bug', 'butterfly', 'butterflies', 'bee', 'ladybird', 'ladybug', 'spider', 'ant', 'caterpillar', 'snail'],
  animal: ['animal', 'horse', 'pony', 'cow', 'pig', 'sheep', 'bear', 'elephant', 'monkey', 'giraffe', 'zoo', 'farm'],
  robot: ['robot', 'machine', 'invention', 'computer'],
  ghost: ['ghost', 'spooky', 'shadow'],
  magic: ['magic', 'magical', 'spell', 'wand', 'wizard', 'witch', 'fairy', 'fairies', 'potion', 'sparkle'],
  light: ['light', 'lamp', 'torch', 'lantern', 'glow', 'candle'],
  book: ['book', 'story', 'letter', 'note', 'library'],
  music: ['music', 'song', 'sing', 'dance', 'drum', 'band'],
  cake: ['cake', 'birthday', 'cupcake', 'biscuit', 'cookie'],
  food: ['food', 'picnic', 'lunch', 'dinner', 'breakfast', 'apple', 'sandwich', 'pizza', 'soup', 'fruit', 'snack'],
  party: ['party', 'parties', 'celebrate', 'balloons', 'fireworks'],
  gift: ['gift', 'present', 'surprise', 'box', 'parcel'],
  look: ['look', 'search', 'find', 'explore', 'peek', 'magnifying'],
  hide: ['hide', 'hiding', 'sneak', 'quiet', 'whisper'],
  run: ['run', 'race', 'chase', 'hurry', 'jump', 'climb', 'follow'],
  friends: ['friend', 'friends', 'together', 'help', 'everyone', 'team'],
};

function escape(word: string): string {
  return word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+');
}

const MATCHERS: Array<{ icon: TurnIconKey; pattern: RegExp }> = Object.entries(ICON_WORDS).map(([icon, words]) => ({
  icon: icon as TurnIconKey,
  pattern: new RegExp(`(?<![\\p{L}\\p{N}])(?:${words.map(escape).join('|')})(?:e?s)?(?![\\p{L}\\p{N}])`, 'iu'),
}));

/** The icon for the earliest known word in `text`, or null. */
export function iconFor(text: string): TurnIconKey | null {
  let best: { icon: TurnIconKey; at: number } | null = null;
  for (const { icon, pattern } of MATCHERS) {
    const match = pattern.exec(text);
    if (match && (best === null || match.index < best.at)) best = { icon, at: match.index };
  }
  return best?.icon ?? null;
}

/**
 * The picture for one option. `text` is the stored option (with `[[cast:id]]` tokens), `display` the
 * words the child sees; `avatarOf` answers a cast member's drawn avatar, or null.
 */
export function pictureFor(
  option: { text: string; display: string },
  heroId: string,
  avatarOf: (castId: string) => string | null
): TurnOptionPicture | null {
  const named = extractCastIds(option.text).find((id) => id !== heroId);
  if (named) return { kind: 'cast', castId: named, avatarUrl: avatarOf(named) };
  const icon = iconFor(option.display);
  return icon ? { kind: 'icon', icon } : null;
}
