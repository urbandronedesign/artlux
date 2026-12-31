// The two drawings of the example, as SVG files: a koi seen from above, that looks to the right, and a flat stone of a pond. Made here, so nothing is taken from anywhere.
const svg = (box: string, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">\n${body}\n</svg>\n`;
const grad = (id: string, kind: 'linear' | 'radial', at: string, stops: [number, string, number?][]) => `<${kind}Gradient id="${id}" ${at}>${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a === undefined ? '' : ` stop-opacity="${a}"`}/>`).join('')}</${kind}Gradient>`;

export const KOI = svg('-130 -62 260 124', `<defs>${grad('body', 'linear', 'x1="0" y1="0" x2="0" y2="1"', [[0, '#f4efe2'], [0.5, '#ffffff'], [1, '#d9d2c4']])}${grad('fin', 'linear', 'x1="0" y1="0" x2="1" y2="0"', [[0, '#ffb27a', 0.25], [1, '#ff8a3d', 0.85]])}</defs>
<path d="M-58 0 C-80 -6 -92 -40 -126 -42 C-108 -18 -106 -8 -104 0 C-106 8 -108 18 -126 42 C-92 40 -80 6 -58 0 Z" fill="url(#fin)"/>
<path d="M28 -20 C20 -46 -4 -58 -24 -52 C-10 -42 -2 -30 0 -18 Z" fill="url(#fin)"/>
<path d="M28 20 C20 46 -4 58 -24 52 C-10 42 -2 30 0 18 Z" fill="url(#fin)"/>
<path d="M78 0 C78 -20 56 -31 24 -31 C-10 -31 -44 -16 -68 -3 C-72 0 -72 0 -68 3 C-44 16 -10 31 24 31 C56 31 78 20 78 0 Z" fill="url(#body)"/>
<path d="M56 -20 C42 -32 20 -30 12 -18 C22 -8 24 4 40 2 C58 0 66 -10 56 -20 Z" fill="#f2591f"/>
<path d="M-4 6 C-20 -6 -42 -4 -44 8 C-34 22 -10 28 2 18 Z" fill="#f2591f"/>
<path d="M-48 -8 C-58 -12 -66 -6 -66 -2 C-58 2 -50 0 -46 -2 Z" fill="#e8481a"/>
<path d="M40 16 C34 24 16 27 14 22 C20 16 32 12 40 16 Z" fill="#2b2a30" opacity="0.85"/>
<path d="M-60 0 C-30 -3 30 -3 64 0 C30 3 -30 3 -60 0 Z" fill="#8a4a2a" opacity="0.22"/>
<circle cx="62" cy="-15" r="4.6" fill="#141318"/><circle cx="62" cy="15" r="4.6" fill="#141318"/>`);

// A flat stone seen from above: its shadow in the water, an uneven edge, a flat top that catches light from above left, cracks and moss.
const SHAPE = 'M-96 -12 C-98 -44 -76 -52 -64 -74 C-48 -96 -10 -82 20 -90 C50 -97 66 -70 84 -54 C102 -36 88 -14 96 8 C104 36 74 48 64 70 C52 94 16 82 -10 92 C-40 101 -58 76 -78 62 C-100 46 -94 14 -96 -12 Z';
export const STONE = svg('-120 -120 240 240', `<defs>${grad('shade', 'radial', 'cx="6" cy="12" r="118" gradientUnits="userSpaceOnUse"', [[0.68, '#000000', 0.62], [1, '#000000', 0]])}${grad('side', 'linear', 'x1="-60" y1="-90" x2="60" y2="100" gradientUnits="userSpaceOnUse"', [[0, '#8d9b98'], [0.5, '#4d5c5f'], [1, '#202d33']])}${grad('top', 'radial', 'cx="-30" cy="-34" r="140" gradientUnits="userSpaceOnUse"', [[0, '#8f9d9a'], [0.55, '#64747a'], [1, '#43535b']])}</defs>
<circle cx="6" cy="12" r="118" fill="url(#shade)"/>
<path d="${SHAPE}" fill="url(#side)"/>
<path d="M-78 -16 C-76 -40 -58 -46 -48 -62 C-34 -76 -6 -66 18 -72 C40 -76 52 -56 68 -42 C80 -28 68 -10 76 8 C80 30 56 38 46 54 C36 70 10 60 -10 68 C-32 74 -46 56 -62 44 C-80 32 -76 8 -78 -16 Z" fill="url(#top)"/>
<path d="M-60 -38 C-46 -56 -22 -60 2 -58 C-18 -48 -40 -38 -54 -16 C-64 -20 -66 -30 -60 -38 Z" fill="#c3cfcb" opacity="0.35"/>
<path d="M-8 -68 C-2 -40 16 -30 12 -6 C24 4 30 20 26 36 C20 22 8 14 4 -4 C8 -28 -10 -40 -12 -66 Z" fill="#2c3a40" opacity="0.45"/>
<path d="M-94 2 C-84 8 -74 20 -66 36 C-52 42 -48 58 -32 70 C-24 84 -34 88 -44 82 C-72 66 -94 46 -94 2 Z" fill="#4f7a3a" opacity="0.95"/>
<circle cx="-62" cy="46" r="9" fill="#7aa24c" opacity="0.8"/><circle cx="-74" cy="28" r="6" fill="#8fb556" opacity="0.7"/><circle cx="-44" cy="70" r="7" fill="#6c9446" opacity="0.8"/>
<circle cx="40" cy="-28" r="6" fill="#2c3a40" opacity="0.4"/><circle cx="-16" cy="22" r="4" fill="#c3cfcb" opacity="0.28"/><circle cx="54" cy="26" r="3" fill="#2c3a40" opacity="0.5"/>`);
