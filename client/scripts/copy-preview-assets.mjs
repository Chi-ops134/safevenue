// Copies the demo venue images next to the preview build so it works with no server.
import fs from 'node:fs/promises';
await fs.cp('../server/seed-assets', 'dist-preview/seed-assets', { recursive: true });
console.log('Copied seed-assets into dist-preview/');
