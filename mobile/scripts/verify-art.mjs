// Ensure the signed app can render its scenery without contacting the website.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const dir = process.argv[2];
const { android } = JSON.parse(readFileSync(join(dir, 'metadata.json'), 'utf8')).fileMetadata;
const images = android.assets.filter(asset => ['webp', 'svg'].includes(asset.ext))
  .map(asset => readFileSync(join(dir, asset.path)));
for (const name of ['forest.webp', 'castle.webp', 'moon.webp', 'cave.webp', 'dusk.webp', 'ferns.webp', 'pages.svg']) {
  const native = readFileSync(new URL('../assets/story/' + name, import.meta.url));
  const web = readFileSync(new URL('../../public/phase0/' + name, import.meta.url));
  assert(native.equals(web), 'Sync mobile and web artwork for ' + name);
  assert(images.some(image => image.equals(native)), 'Missing from Android bundle: ' + name);
}
console.log('Android includes all seven illustrated story assets.');
