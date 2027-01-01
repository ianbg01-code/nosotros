#!/usr/bin/env node
/**
 * Transforms pelis.js to:
 * 1. Differentiate Girasol (her) from Bolillo (him) visually
 * 2. Add micro-animation CSS classes to character body parts
 *
 * Girasol gets: bigger eyes, longer lashes, slightly different face
 * Both get: blinking eyes (e-parpadeo), blush pulse (e-rubor)
 * Her: hair sway (e-pelo), sunflower wobble (e-girasol)
 */
const fs = require('fs');
const path = require('path');

const pelisPath = path.join(__dirname, '..', 'pelis.js');
let src = fs.readFileSync(pelisPath, 'utf8');

// Track changes
let changes = 0;

// === 1. DIFFERENTIATE GIRASOL ===
// Her eyes are slightly bigger (1.15 → 1.35 radius) and she gets lashes
// We identify "her" groups by the sunflower (translate(6 -5.4) scale(1.15))
// or by the long hair path (fill="#5a3322" with the big M-8.4 path)

// Her face: We'll make her eyes slightly bigger and add eyelashes
// Both characters share the same eye pattern: circle r=1.15 fill=#2a1a12
// We need to find eyes ONLY in her group

// Strategy: For each scene, find her group (identified by sunflower or long hair),
// then modify eyes within that group

// The character groups in order per scene:
// estanque: him at translate(-31 -5), her at translate(-10 -1)
// baile: her at translate(13 3) inside e-der, him at translate(-13 -3) inside e-izq
// luna: him at translate(-9 3), her at translate(9 8)
// paraguas: him at translate(-11 3), her at translate(11 8) inside e-vals
// alfombra: him at translate(-12 3), her at translate(12 1) inside e-vuela
// paseo: him at translate(-12.5 1), her at translate(12.5 6)
// lampara: him at translate(-25 3), her at translate(25 3)

// Instead of trying to parse SVG within JS strings, let's work with the raw text.
// Each scene value is a single long string. We'll process each scene.

const scenes = ['estanque', 'baile', 'luna', 'paraguas', 'alfombra', 'paseo', 'lampara'];

// Her group markers (the sunflower is always in her group)
const SUNFLOWER = 'translate(6 -5.4) scale(1.15)';
// Her long hair
const LONG_HAIR = 'fill=\\"#5a3322\\"';

// For each scene, we need to find HER character group and modify it
// Her group always contains the sunflower accessory

// === 2. ADD MICRO-ANIMATION CLASSES ===

// Strategy: Add classes to specific elements
// - Eyes (circle fill="#2a1a12" r="1.15"): add class="e-parpadeo"
// - Blush (circle fill="#ff8f8f"): add class="e-rubor"
// - Her long hair (path fill="#5a3322" d="M-8.4...): add class="e-pelo"
// - Sunflower group: add class="e-girasol"

// We'll do targeted replacements

// Add e-parpadeo to ALL eye circles (both characters blink)
// Eyes: circle with fill="#2a1a12" and r="1.15"
// Pattern: <circle cx=\"...\" cy=\"...\" r=\"1.15\" fill=\"#2a1a12\"/>
// We need to wrap each pair of eyes in a group with the animation class

// Actually, simpler: just add a class to each eye circle
// But circles don't have a class attribute yet, so we add one

// Add class to eye circles
let eyeCount = 0;
src = src.replace(
  /(<circle cx=\\"[^"]*\\" cy=\\"[^"]*\\" r=\\"1\.15\\" fill=\\"#2a1a12\\")\s*\/>/g,
  (match, prefix) => {
    eyeCount++;
    return prefix + ' class=\\"e-parpadeo\\"/>';
  }
);
console.log(`Added e-parpadeo to ${eyeCount} eye circles`);

// Add class to blush circles
let blushCount = 0;
src = src.replace(
  /(<circle cx=\\"[^"]*\\" cy=\\"[^"]*\\" r=\\"1\.3\\" fill=\\"#ff8f8f\\" opacity=\\"0\.45\\")\s*\/>/g,
  (match, prefix) => {
    blushCount++;
    return prefix + ' class=\\"e-rubor\\"/>';
  }
);
console.log(`Added e-rubor to ${blushCount} blush circles`);

// Add class to sunflower groups
let sunflowerCount = 0;
src = src.replace(
  /<g transform=\\"translate\(6 -5\.4\) scale\(1\.15\)\\">/g,
  (match) => {
    sunflowerCount++;
    return '<g transform=\\"translate(6 -5.4) scale(1.15)\\" class=\\"e-girasol\\">';
  }
);
console.log(`Added e-girasol to ${sunflowerCount} sunflower groups`);

// Add class to her long hair paths (the big path starting with M-8.4)
// Her hair: <path d="M-8.4 ... fill="#5a3322"/>
let hairCount = 0;
src = src.replace(
  /(<path d=\\"M-8\.4[^"]*\\" fill=\\"#5a3322\\")\s*\/>/g,
  (match, prefix) => {
    hairCount++;
    return prefix + ' class=\\"e-pelo\\"/>';
  }
);
console.log(`Added e-pelo to ${hairCount} long hair paths`);

// === 3. DIFFERENTIATE HER FACE ===
// Make her eyes slightly bigger: r=1.15 → r=1.3 for her eyes only
// Add eyelashes above her eyes
// We identify her eyes by proximity to the sunflower or long hair

// Since we can't easily parse SVG context, let's add lashes as paths near each eye pair in her group
// Her eye positions are consistent: cx=-1.1 cy=0.6 and cx=4.3 cy=0.6 (with some float noise)

// Add eyelashes after her eye highlights (the white dots)
// Pattern: her eye highlights are the last white circles before her mouth
// Actually, let's add lashes right after each of her eye pairs

// Her groups contain the sunflower. Let's find regions between sunflower and use that.
// Alternatively: her groups are identifiable by her long hair path fill="#5a3322" d="M-7.3..."

// Simpler approach: add lash paths after each pair of her eyes
// Her eyes are within groups that also contain the sunflower marker

// Let me try a different approach: find each scene's her-group and insert lashes

// For differentiation, let's also:
// - Give her a slightly warmer skin tone (#f5cba7 instead of #f2c7a0)
// - Give her slightly rosier lips (#c75050 instead of #a8433b)

// Make her lip color warmer/rosier (only in her groups)
// Her mouth: stroke="#a8433b" - same in both characters
// We can't easily distinguish, so let's leave lips the same

// Instead, let's make her head slightly different and add lashes via a helper
// We'll add eyelash paths right before each sunflower group in each scene

// Eyelash template (small curved lines above each eye)
const LASHES_SVG = '<path d=\\"M-2.5 -0.8 q0.4 -1.2 1.4 -1.5\\" fill=\\"none\\" stroke=\\"#2a1a12\\" stroke-width=\\"0.5\\" stroke-linecap=\\"round\\"/><path d=\\"M2.9 -0.8 q0.4 -1.2 1.4 -1.5\\" fill=\\"none\\" stroke=\\"#2a1a12\\" stroke-width=\\"0.5\\" stroke-linecap=\\"round\\"/>';

// Insert lashes before the sunflower in her group
// The sunflower comes right after her hair, so lashes go before her hair top path
// Actually, lashes should go right after her mouth (before her hair top path)

// Her structure in each scene (within her translate group):
// ... face circle, blush, eyes, eye highlights, mouth, hair top path, sunflower, tiara

// Add lashes right before the mouth path in her group
// Her mouth: <path d=\"M-0.2... q1.8 1.8 3.6 0\" ... stroke=\"#a8433b\"
// But that's the same in both characters!

// Let's find the mouth that's followed by her hair (fill="#5a3322")
// Pattern: mouth path ... hair path with #5a3322

let lashCount = 0;
// Insert lashes before her top hair path (the M-7.3 or similar short hair cap)
// Her short hair cap always has fill="#5a3322" and comes after the mouth
// It starts with M-7 (approximately)
src = src.replace(
  /(<path d=\\"M-7\.[0-9] 0[^"]*\\" fill=\\"#5a3322\\")/g,
  (match, hairPath) => {
    lashCount++;
    return LASHES_SVG + hairPath;
  }
);
console.log(`Added ${lashCount} eyelash pairs`);

// Also: make her head slightly smaller to look more delicate (optional - skip for now)
// The main visual difference will come from lashes + hair animation + sunflower animation

fs.writeFileSync(pelisPath, src);
console.log('\nDone! pelis.js updated.');
console.log('Now add CSS animations to pelis.css');
