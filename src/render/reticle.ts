/**
 * A mil reticle drawn as SVG over the lens (viewBox −100…100 across the lens). `unitsPerMrad` sets the true
 * angular spacing, so a hold of 2.6 mrad on the marks is 2.6 mrad in the world (plan part 1.1; focal plane
 * choices arrive with the optics in part 1.5). Thick outer posts, a fine centre, a dot every mrad and a
 * longer tick every 5 mrad; marks are thinned out when they would crowd at low magnification.
 */
export function reticleSvg(unitsPerMrad: number, weight = 1): string {
  const u = unitsPerMrad;
  const w = weight;
  const reach = 10; // mrad of fine marks from the centre
  const inner = Math.min(98, reach * u);
  const step = u >= 3 ? 1 : u >= 1.2 ? 2 : 5;
  const parts: string[] = [];
  parts.push(`<circle r="99" fill="none" stroke="#000" stroke-width="${1.5 * w}"/>`);
  parts.push(`<path d="M-100 0 H${-inner} M${inner} 0 H100 M0 -100 V${-inner} M0 ${inner} V100" stroke="#000" stroke-width="${2.4 * w}"/>`);
  parts.push(`<path d="M${-inner} 0 H${inner} M0 ${-inner} V${inner}" stroke="#000" stroke-width="${0.35 * w}"/>`);
  const marks: string[] = [];
  for (let m = step; m <= reach; m += step) {
    const p = m * u;
    if (p > 97) break;
    const long = m % 5 === 0;
    const half = long ? 3.2 : 1.6;
    for (const s of [1, -1]) {
      marks.push(`M${s * p} ${-half} V${half}`); // windage marks on the horizontal line
      marks.push(`M${-half} ${s * p} H${half}`); // elevation marks on the vertical line
    }
  }
  parts.push(`<path d="${marks.join(' ')}" stroke="#000" stroke-width="${0.5 * w}"/>`);
  return parts.join('');
}

/** SVG units per mrad for a lens `lensPx` wide whose whole width spans `lensMrad`. */
export const unitsPerMrad = (lensMrad: number): number => 200 / Math.max(1e-6, lensMrad);
