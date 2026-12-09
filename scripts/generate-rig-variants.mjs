/**
 * Nano Banana 3 (gemini-nano-banana-3) 0px Coordinate-Locked Variant Generator
 *
 * Generates additional modular pose / hairstyle / expression RGBA layers
 * strictly aligned to the 1344x756 master coordinate space of Xiaoyu.
 *
 * Usage (Node 20+):
 *   set GEMINI_API_KEY=your_api_key
 *   node scripts/generate-rig-variants.mjs body-focus
 *   node scripts/generate-rig-variants.mjs body-break
 *   node scripts/generate-rig-variants.mjs body-doze
 *   node scripts/generate-rig-variants.mjs hair-long-back
 *   node scripts/generate-rig-variants.mjs hair-long-front
 *
 * Output PNGs are written to public/art/rig/ (convert to WebP or keep .png and update manifest).
 */

import fs from 'node:fs';
import path from 'node:path';

const API_KEY = process.env.GEMINI_API_KEY;
const MODEL = 'gemini-nano-banana-3';
const RIG_DIR = path.resolve(process.cwd(), 'public/art/rig');

const RECIPES = {
  'body-focus': {
    refFile: 'body-idle.webp',
    outFile: 'body-focus.png',
    prompt:
      'Keep Xiaoyu headless upper torso, rounded neck stub, ivory shirt collar, oatmeal knitted cardigan shoulders, and neck-resting charcoal headphones+cable at the EXACT original 0px pixel coordinates and scale (do not crop, enlarge, or re-center). Change ONLY her forearms and hands into a natural writing pose along the bottom desk line: her right hand holds a vintage black-and-gold fountain pen angled down to write on the open notebook area (x=470..560, y=620..695), and her left hand rests lightly beside the page. Remove everything else to transparent alpha=0.',
  },
  'body-break': {
    refFile: 'body-idle.webp',
    outFile: 'body-break.png',
    prompt:
      'Keep Xiaoyu headless upper torso, rounded neck stub, ivory shirt collar, oatmeal knitted cardigan shoulders, and neck-resting charcoal headphones at the EXACT original 0px pixel coordinates and scale (do not crop, enlarge, or re-center). Change ONLY her forearms and hands so both hands gently cradle a warm handmade cream ceramic tea mug up near her lower chest (around x=625..720, y=475..575) with NO steam or smoke above the mug. Remove everything else to transparent alpha=0.',
  },
  'body-doze': {
    refFile: 'body-idle.webp',
    outFile: 'body-doze.png',
    prompt:
      'Keep Xiaoyu headless upper torso, rounded neck stub, ivory shirt collar, oatmeal knitted cardigan shoulders, and neck-resting charcoal headphones at the EXACT original 0px pixel coordinates and scale (do not crop, enlarge, or re-center). Change ONLY her arms into a cozy resting doze pose: her right elbow rests on the desk with her right hand gently raised near cheek height as if supporting her chin, while her left forearm rests relaxed on the desk. Remove everything else to transparent alpha=0.',
  },
  'hair-long-back': {
    refFile: 'head-base.webp',
    outFile: 'hair-long-back.png',
    prompt:
      'Keep the exact 1344x756 canvas coordinates and head scale of the reference image (0px shift, do not crop or re-center). Generate ONLY the back layer of silky long straight dark chestnut-brown anime hair cascading smoothly behind her head, neck, and shoulders down to mid-torso (y=120..560), matching the exact Kyoto Animation linework and color of the reference scalp. Remove the face, head, ears, front bangs, body, and everything else to transparent alpha=0.',
  },
  'hair-long-front': {
    refFile: 'head-base.webp',
    outFile: 'hair-long-front.png',
    prompt:
      'Keep the exact 1344x756 canvas coordinates and head scale of the reference image (0px shift, do not crop or re-center). Generate ONLY airy feathery front bangs and long graceful face-framing dark chestnut-brown side hair locks draping past her cheeks down past her collarbones, matching the exact anime linework and hair color of the reference. Remove the face, eyes, ears, scalp, back hair, body, and everything else to transparent alpha=0.',
  },
};

async function run() {
  const target = process.argv[2];
  if (!target || !RECIPES[target]) {
    console.log('Available variants:', Object.keys(RECIPES).join(', '));
    process.exit(1);
  }
  if (!API_KEY) {
    console.error('Missing GEMINI_API_KEY environment variable.');
    process.exit(1);
  }

  const recipe = RECIPES[target];
  const refPath = path.join(RIG_DIR, recipe.refFile);
  if (!fs.existsSync(refPath)) {
    console.error(`Reference layer not found: ${refPath}`);
    process.exit(1);
  }

  const refB64 = fs.readFileSync(refPath).toString('base64');
  const mimeType = refPath.endsWith('.webp') ? 'image/webp' : 'image/png';

  console.log(`Generating ${target} via ${MODEL} (reference: ${recipe.refFile})...`);
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              { inlineData: { mimeType, data: refB64 } },
              { text: recipe.prompt },
            ],
          },
        ],
        generationConfig: {
          responseModalities: ['IMAGE'],
          thinkingConfig: { thinkingLevel: 'HIGH' },
          imageConfig: {
            aspectRatio: '16:9',
            imageSize: '2K',
            background: 'TRANSPARENT',
            imageOutputOptions: { mimeType: 'image/png' },
          },
        },
      }),
    },
  );

  if (!res.ok) {
    console.error(`HTTP ${res.status}:`, await res.text());
    process.exit(1);
  }

  const json = await res.json();
  const parts = json?.candidates?.[0]?.content?.parts ?? [];
  const imgPart = parts.find((p) => !p.thought && p.inlineData?.data);
  if (!imgPart) {
    console.error('No image returned in response:', JSON.stringify(json, null, 2));
    process.exit(1);
  }

  const outPath = path.join(RIG_DIR, recipe.outFile);
  fs.writeFileSync(outPath, Buffer.from(imgPart.inlineData.data, 'base64'));
  console.log(`Saved pixel-aligned transparent layer: ${outPath}`);
}

void run();
