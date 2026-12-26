// =====================================================================
//  effects.js – Pikselinio stiliaus (Pixel Art) SVG ikonos, Kalėdų Senelio
//  su 3 elniais bėganti antraštės animacija, krentančios snaigės, sniego
//  pusnys, pikselinis laikmatis, ekvalaizeris, konfeti ir Web Audio SFX.
// =====================================================================

export const LETTERS = ["A", "B", "C", "D"];

// ---------------------------------------------------------------------
//  Pagalbinis pikselių tinklelio -> SVG <path> generatorius
// ---------------------------------------------------------------------
function gridToPath(rows, ch = "#") {
  let d = "";
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    let x = 0;
    while (x < row.length) {
      if (row[x] === ch) {
        let w = 1;
        while (x + w < row.length && row[x + w] === ch) w++;
        d += `M${x} ${y}h${w}v1h-${w}z`;
        x += w;
      } else {
        x++;
      }
    }
  }
  return d;
}

function multiColorGridSvg(rows, palette, extraAttrs = "") {
  const h = rows.length;
  const w = Math.max(...rows.map((r) => r.length));
  let layers = "";
  for (const [ch, fill] of Object.entries(palette)) {
    const d = gridToPath(rows, ch);
    if (d) layers += `<path fill="${fill}" d="${d}"/>`;
  }
  return `<svg viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" ${extraAttrs} aria-hidden="true">${layers}</svg>`;
}

// ---------------------------------------------------------------------
//  16×16 Pikselinės SVG ikonos
// ---------------------------------------------------------------------
const PIXEL_ICONS = {
  star: [
    ".......##.......",
    ".......##.......",
    "......####......",
    "......####......",
    ".##############.",
    "..############..",
    "...##########...",
    "....########....",
    "....########....",
    "...##########...",
    "...####..####...",
    "..####....####..",
    "..###......###..",
    ".##..........##.",
    "................",
    "................"
  ],
  snowflake: [
    ".......##.......",
    "..#...####...#..",
    "...#...##...#...",
    ".####..##..####.",
    "...###.##.###...",
    ".....######.....",
    "..############..",
    ".##############.",
    "..############..",
    ".....######.....",
    "...###.##.###...",
    ".####..##..####.",
    "...#...##...#...",
    "..#...####...#..",
    ".......##.......",
    "................"
  ],
  bell: [
    "......####......",
    ".......##.......",
    ".....######.....",
    "....########....",
    "...##########...",
    "...##########...",
    "...##########...",
    "..############..",
    "..############..",
    ".##############.",
    ".##############.",
    "################",
    "................",
    "......####......",
    "......####......",
    "................"
  ],
  tree: [
    ".......##.......",
    "......####......",
    ".....######.....",
    "....########....",
    "......####......",
    ".....######.....",
    "....########....",
    "...##########...",
    ".....######.....",
    "....########....",
    "...##########...",
    "..############..",
    ".##############.",
    "......####......",
    "......####......",
    ".....######....."
  ],
  gift: [
    "...###....###...",
    "..#...#..#...#..",
    "...####..####...",
    "......####......",
    ".##############.",
    ".######..######.",
    ".##############.",
    "..#####..#####..",
    "..#####..#####..",
    "..############..",
    "..############..",
    "..#####..#####..",
    "..#####..#####..",
    "..#####..#####..",
    "..#####..#####..",
    "................"
  ],
  crown: [
    "................",
    ".#.....##.....#.",
    ".##...####...##.",
    ".###..####..###.",
    ".###.######.###.",
    ".##############.",
    "..############..",
    "..############..",
    "..############..",
    "..############..",
    "................",
    "..############..",
    "..############..",
    "................",
    "................",
    "................"
  ],
  bolt: [
    ".......######...",
    "......######....",
    ".....######.....",
    "....######......",
    "...######.......",
    "..############..",
    "..############..",
    "......######....",
    ".....######.....",
    "....######......",
    "...#####........",
    "..####..........",
    ".###............",
    "##..............",
    "................",
    "................"
  ],
  flame: [
    "........##......",
    ".......###......",
    "......####......",
    ".....######.....",
    "....#######.#...",
    "...##########...",
    "..############..",
    "..#####..#####..",
    ".#####....#####.",
    ".#####....#####.",
    ".######..######.",
    "..############..",
    "...##########...",
    "....########....",
    "................",
    "................"
  ],
  rocket: [
    ".......##.......",
    "......####......",
    ".....######.....",
    "....########....",
    "....###..###....",
    "....###..###....",
    "....########....",
    "...##########...",
    "..############..",
    ".###.######.###.",
    ".##..######..##.",
    ".#....####....#.",
    "......####......",
    ".....##..##.....",
    ".....#....#.....",
    "................"
  ],
  note: [
    "......#########.",
    "......#########.",
    "......##.....##.",
    "......##.....##.",
    "......##.....##.",
    "......##.....##.",
    "......##.....##.",
    "......##.....##.",
    "......##..#####.",
    "......##.######.",
    "...#####.######.",
    "..######..####..",
    "..######........",
    "...####.........",
    "................",
    "................"
  ],
  speaker: [
    "........##......",
    ".......###..#...",
    "......####...#..",
    "..########....#.",
    ".#########..#.#.",
    ".#########...##.",
    ".#########...##.",
    ".#########...##.",
    ".#########..#.#.",
    "..########....#.",
    "......####...#..",
    ".......###..#...",
    "........##......",
    "................",
    "................",
    "................"
  ],
  mute: [
    "........##......",
    ".......###......",
    "......####......",
    "..########.#...#",
    ".#########..#.#.",
    ".#########...#..",
    ".#########...#..",
    ".#########..#.#.",
    "..########.#...#",
    "......####......",
    ".......###......",
    "........##......",
    "................",
    "................",
    "................",
    "................"
  ],
  fullscreen: [
    ".#####....#####.",
    ".#####....#####.",
    ".##..........##.",
    ".##..........##.",
    ".##..........##.",
    "................",
    "................",
    "................",
    "................",
    ".##..........##.",
    ".##..........##.",
    ".##..........##.",
    ".#####....#####.",
    ".#####....#####.",
    "................",
    "................"
  ],
  sync: [
    "....#######.....",
    "...#########..#.",
    "..###.....#####.",
    ".###.......####.",
    ".##.........###.",
    "................",
    "................",
    ".###.........##.",
    ".####.......###.",
    ".#####.....###..",
    ".#..#########...",
    ".....#######....",
    "................",
    "................",
    "................",
    "................"
  ],
  reset: [
    "..#...######....",
    "..##.########...",
    "..############..",
    "..####.....####.",
    "..#####.....###.",
    "............###.",
    "............###.",
    "..###.......###.",
    "..####.....####.",
    "...###########..",
    "....#########...",
    "......#####.....",
    "................",
    "................",
    "................",
    "................"
  ],
  dice: [
    ".##############.",
    "################",
    "##............##",
    "##..##....##..##",
    "##..##....##..##",
    "##............##",
    "##.....##.....##",
    "##.....##.....##",
    "##............##",
    "##..##....##..##",
    "##..##....##..##",
    "##............##",
    "################",
    ".##############.",
    "................",
    "................"
  ],
  play: [
    "...##...........",
    "...####.........",
    "...######.......",
    "...########.....",
    "...##########...",
    "...############.",
    "...############.",
    "...##########...",
    "...########.....",
    "...######.......",
    "...####.........",
    "...##...........",
    "................",
    "................",
    "................",
    "................"
  ]
};

export const TEAM_ICON_NAMES = [
  "star", "snowflake", "bell", "tree", "gift",
  "crown", "bolt", "flame", "rocket", "note"
];

const ICON_PATHS = Object.fromEntries(
  Object.entries(PIXEL_ICONS).map(([k, rows]) => [k, `<path d="${gridToPath(rows)}"/>`])
);

export const ICON_NAMES = TEAM_ICON_NAMES;

export function iconSvg(name, cls = "") {
  return `<svg class="ico ${cls}" viewBox="0 0 16 16" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">${ICON_PATHS[name] || ICON_PATHS.star}</svg>`;
}

// Šventinės kalėdinės pikselinės komandų spalvos (puikiai matomos baltame fone)
export const TEAM_COLORS = [
  "#c92a35", // Kalėdų raudona
  "#1e7a44", // Eglės žalia
  "#d9910b", // Žvaigždės auksinė
  "#246eb9", // Žiemos ledo mėlyna
  "#8e3c96", // Slyvinė
  "#b8541c", // Meduolių ruda
  "#188575", // Šiaurės pašvaistė
  "#a62156"  // Spanguolių
];

// Pikselinė vinilinė plokštelė (24×24 pikselių tinklelis)
const VINYL_ROWS = [
  "........########........",
  ".....##############.....",
  "....################....",
  "...######++++++######...",
  "..####++########++####..",
  ".####+############+####.",
  ".###+####......####+###.",
  ".###+###..rrrr..###+###.",
  "####+##..rrrrrr..##+####",
  "###..#..rrrgggrr..#..###",
  "###..#..rrg..grr..#..###",
  "###..#..rrg..grr..#..###",
  "###..#..rrrgggrr..#..###",
  "###..#..rrrrrrrr..#..###",
  "####.##..rrrrrr..##.####",
  ".###.###..rrrr..###.###.",
  ".###.####......####.###.",
  ".####.############.####.",
  "..####..########..####..",
  "...######......######...",
  "....################....",
  ".....##############.....",
  "........########........",
  "........................"
];

export const VINYL_SVG = multiColorGridSvg(VINYL_ROWS, {
  "#": "#1d2421",
  "+": "#495751",
  "r": "#c92a35",
  "g": "#ffd24c"
}, 'class="pixel-vinyl-svg"');

// ---------------------------------------------------------------------
//  ANTRAŠTĖS ANIMACIJA („Chrome Dino“ stiliaus pikselinis Kalėdų Senelis
//  rogėse, tempiamas TRIJŲ elnių, o fonas – kalnai, miestai, miškai –
//  juda iš kairės į dešinę)
// ---------------------------------------------------------------------

// 1. Tolimieji pikseliniai kalnai ir žvaigždės (160×26 tinklelis)
function buildFarMountainsTile() {
  return `
  <svg viewBox="0 0 320 30" preserveAspectRatio="none" shape-rendering="crispEdges" aria-hidden="true">
    <!-- Pikselinės žvaigždės ir debesėliai -->
    <g fill="#f7cfd3" opacity="0.55">
      <rect x="14" y="3" width="2" height="2"/><rect x="52" y="6" width="2" height="2"/>
      <rect x="98" y="2" width="2" height="2"/><rect x="144" y="5" width="2" height="2"/>
      <rect x="196" y="3" width="2" height="2"/><rect x="242" y="7" width="2" height="2"/>
      <rect x="288" y="4" width="2" height="2"/>
      <rect x="68" y="4" width="12" height="2"/><rect x="70" y="2" width="8" height="2"/>
      <rect x="212" y="5" width="14" height="2"/><rect x="215" y="3" width="8" height="2"/>
    </g>
    <!-- Pikseliniai kalnai -->
    <g fill="#8f1822">
      <!-- Kalnas 1 -->
      <rect x="4" y="24" width="48" height="6"/>
      <rect x="10" y="20" width="36" height="4"/>
      <rect x="16" y="16" width="24" height="4"/>
      <rect x="22" y="12" width="12" height="4"/>
      <rect x="26" y="9" width="4" height="3"/>
      <!-- Kalnas 2 -->
      <rect x="78" y="24" width="60" height="6"/>
      <rect x="86" y="19" width="44" height="5"/>
      <rect x="94" y="14" width="28" height="5"/>
      <rect x="100" y="10" width="16" height="4"/>
      <rect x="105" y="7" width="6" height="3"/>
      <!-- Kalnas 3 -->
      <rect x="168" y="24" width="52" height="6"/>
      <rect x="174" y="20" width="40" height="4"/>
      <rect x="182" y="15" width="24" height="5"/>
      <rect x="188" y="11" width="12" height="4"/>
      <!-- Kalnas 4 -->
      <rect x="244" y="24" width="64" height="6"/>
      <rect x="252" y="19" width="48" height="5"/>
      <rect x="260" y="14" width="32" height="5"/>
      <rect x="268" y="9" width="16" height="5"/>
      <rect x="273" y="6" width="6" height="3"/>
    </g>
    <!-- Snieguotos kalnų viršūnės -->
    <g fill="#fce9ec" opacity="0.8">
      <rect x="26" y="9" width="4" height="3"/><rect x="22" y="12" width="12" height="2"/><rect x="24" y="14" width="4" height="2"/>
      <rect x="105" y="7" width="6" height="3"/><rect x="100" y="10" width="16" height="3"/><rect x="108" y="13" width="6" height="2"/>
      <rect x="188" y="11" width="12" height="3"/><rect x="185" y="14" width="8" height="2"/>
      <rect x="273" y="6" width="6" height="3"/><rect x="268" y="9" width="16" height="3"/><rect x="270" y="12" width="6" height="2"/>
    </g>
  </svg>`;
}

// 2. Vidurinis sluoksnis: pikseliniai MIESTAI (namai, bokštai, bažnyčia, langai) ir MIŠKAI (eglės, senis besmegenis)
function buildTownAndForestTile() {
  const pine = (x, y, s = 1) => `
    <g transform="translate(${x},${y}) scale(${s})">
      <rect x="5" y="14" width="2" height="4" fill="#592c18"/>
      <rect x="1" y="11" width="10" height="3" fill="#175931"/>
      <rect x="2" y="8" width="8" height="3" fill="#1e6e3d"/>
      <rect x="3" y="5" width="6" height="3" fill="#248248"/>
      <rect x="4" y="2" width="4" height="3" fill="#2b9453"/>
      <rect x="5" y="0" width="2" height="2" fill="#fff7eb"/>
      <rect x="3" y="5" width="2" height="1" fill="#fff7eb"/>
      <rect x="7" y="8" width="2" height="1" fill="#fff7eb"/>
      <rect x="1" y="11" width="3" height="1" fill="#fff7eb"/>
    </g>`;

  return `
  <svg viewBox="0 0 360 32" preserveAspectRatio="none" shape-rendering="crispEdges" aria-hidden="true">
    <!-- Miško guotas 1 -->
    ${pine(6, 12)}
    ${pine(18, 10)}
    ${pine(30, 14)}

    <!-- Miestelis / Miestas 1: namukai + bokštas + daugiabutis -->
    <g>
      <!-- Namukas su kaminu -->
      <rect x="54" y="19" width="16" height="11" fill="#78131d"/>
      <rect x="52" y="17" width="20" height="2" fill="#fff5ea"/>
      <rect x="55" y="15" width="14" height="2" fill="#fff5ea"/>
      <rect x="58" y="13" width="8" height="2" fill="#fff5ea"/>
      <rect x="65" y="11" width="3" height="4" fill="#591016"/>
      <rect x="66" y="8" width="2" height="2" fill="#f7d8dc" opacity="0.7"/>
      <rect x="57" y="21" width="3" height="3" fill="#ffd859"/>
      <rect x="63" y="21" width="3" height="3" fill="#ffd859"/>
      <rect x="60" y="25" width="3" height="5" fill="#4a0a10"/>

      <!-- Rotušės / Bažnyčios bokštas -->
      <rect x="76" y="13" width="14" height="17" fill="#6b1019"/>
      <rect x="79" y="8" width="8" height="5" fill="#821620"/>
      <rect x="81" y="5" width="4" height="3" fill="#fff5ea"/>
      <rect x="82" y="2" width="2" height="3" fill="#ffd859"/>
      <rect x="75" y="12" width="16" height="2" fill="#fff5ea"/>
      <rect x="81" y="10" width="4" height="2" fill="#ffd859"/>
      <rect x="79" y="16" width="3" height="4" fill="#ffd859"/>
      <rect x="84" y="16" width="3" height="4" fill="#ffd859"/>
      <rect x="81" y="23" width="4" height="7" fill="#42080d"/>

      <!-- Miesto pastatas -->
      <rect x="94" y="11" width="20" height="19" fill="#5e0d15"/>
      <rect x="93" y="10" width="22" height="2" fill="#fff5ea"/>
      <rect x="97" y="14" width="3" height="3" fill="#ffd859"/>
      <rect x="103" y="14" width="3" height="3" fill="#ffd859"/>
      <rect x="109" y="14" width="3" height="3" fill="#ffd859"/>
      <rect x="97" y="20" width="3" height="3" fill="#ffd859"/>
      <rect x="109" y="20" width="3" height="3" fill="#ffd859"/>
      <rect x="103" y="24" width="4" height="6" fill="#ffd859"/>
    </g>

    <!-- Miškas + Senis besmegenis -->
    ${pine(126, 13)}
    ${pine(139, 9)}
    ${pine(152, 12)}
    <g>
      <!-- Pikselinis senis besmegenis -->
      <rect x="170" y="25" width="6" height="5" fill="#fff7eb"/>
      <rect x="171" y="21" width="4" height="4" fill="#fff7eb"/>
      <rect x="171" y="19" width="4" height="2" fill="#1b2420"/>
      <rect x="170" y="20" width="6" height="1" fill="#1b2420"/>
      <rect x="171" y="24" width="4" height="1" fill="#217844"/>
    </g>
    ${pine(182, 11)}
    ${pine(195, 14)}

    <!-- Miestas 2: gatvės žibintas + 3 miesto namai -->
    <g>
      <!-- Gatvės žibintas -->
      <rect x="216" y="18" width="2" height="12" fill="#3d090e"/>
      <rect x="215" y="16" width="4" height="3" fill="#ffd859"/>

      <!-- Aukštas miesto namas -->
      <rect x="224" y="9" width="18" height="21" fill="#6e111a"/>
      <rect x="223" y="8" width="20" height="2" fill="#fff5ea"/>
      <rect x="227" y="12" width="3" height="3" fill="#ffd859"/>
      <rect x="235" y="12" width="3" height="3" fill="#ffd859"/>
      <rect x="227" y="18" width="3" height="3" fill="#ffd859"/>
      <rect x="235" y="18" width="3" height="3" fill="#ffd859"/>
      <rect x="231" y="24" width="4" height="6" fill="#3d090e"/>

      <!-- Jaukus kotedžas -->
      <rect x="246" y="18" width="18" height="12" fill="#801620"/>
      <rect x="244" y="16" width="22" height="2" fill="#fff5ea"/>
      <rect x="247" y="14" width="16" height="2" fill="#fff5ea"/>
      <rect x="250" y="12" width="10" height="2" fill="#fff5ea"/>
      <rect x="249" y="21" width="4" height="4" fill="#ffd859"/>
      <rect x="257" y="21" width="4" height="4" fill="#ffd859"/>

      <!-- Dovanėlės po egle -->
      <rect x="272" y="26" width="4" height="4" fill="#ffd859"/>
      <rect x="277" y="27" width="3" height="3" fill="#248248"/>
    </g>

    <!-- Miško guotas 3 -->
    ${pine(286, 10)}
    ${pine(299, 13)}
    ${pine(312, 9)}
    ${pine(326, 12)}
    ${pine(340, 14)}
  </svg>`;
}

// 3. „Chrome Dino“ stiliaus bėgimo takelis (sniego linija ir pikseliniai kupsteliai)
function buildGroundTrackTile() {
  return `
  <svg viewBox="0 0 240 8" preserveAspectRatio="none" shape-rendering="crispEdges" aria-hidden="true">
    <rect x="0" y="0" width="240" height="2" fill="#fff5ea"/>
    <rect x="0" y="2" width="240" height="6" fill="#7c131d"/>
    <g fill="#d67a83">
      <rect x="8" y="4" width="4" height="1"/><rect x="26" y="5" width="2" height="1"/>
      <rect x="48" y="3" width="6" height="1"/><rect x="72" y="5" width="3" height="1"/>
      <rect x="96" y="4" width="5" height="1"/><rect x="122" y="6" width="4" height="1"/>
      <rect x="148" y="3" width="3" height="1"/><rect x="172" y="5" width="6" height="1"/>
      <rect x="198" y="4" width="3" height="1"/><rect x="222" y="5" width="5" height="1"/>
    </g>
    <g fill="#fff5ea">
      <rect x="34" y="-1" width="4" height="1"/><rect x="112" y="-1" width="6" height="1"/>
      <rect x="184" y="-1" width="5" height="1"/>
    </g>
  </svg>`;
}

// 4. Pikselinis Kalėdų Senelis rogėse, tempiamas TRIJŲ elnių (žiūri į kairę, 2 šuoliavimo kadrai!)
function buildReindeerGroup(x, y, isRudolph, frameClass) {
  const noseFill = isRudolph ? "#ff2a38" : "#3a1d0d";
  const legsA = `
    <g class="legs-a" fill="#6e3b1b">
      <rect x="2" y="12" width="2" height="3"/><rect x="1" y="14" width="2" height="1"/>
      <rect x="6" y="12" width="2" height="4"/>
      <rect x="12" y="12" width="2" height="4"/>
      <rect x="15" y="12" width="2" height="3"/><rect x="16" y="14" width="2" height="1"/>
    </g>`;
  const legsB = `
    <g class="legs-b" fill="#6e3b1b">
      <rect x="4" y="12" width="2" height="4"/>
      <rect x="7" y="12" width="2" height="3"/><rect x="8" y="14" width="2" height="1"/>
      <rect x="10" y="12" width="2" height="3"/><rect x="9" y="14" width="2" height="1"/>
      <rect x="13" y="12" width="2" height="4"/>
    </g>`;
  return `
  <g transform="translate(${x},${y})" class="deer ${frameClass}">
    <!-- Ragai -->
    <g fill="#f5deb0">
      <rect x="3" y="0" width="1" height="3"/><rect x="1" y="1" width="2" height="1"/>
      <rect x="5" y="0" width="1" height="4"/><rect x="6" y="1" width="2" height="1"/>
    </g>
    <!-- Galva ir kaklas -->
    <rect x="2" y="4" width="5" height="3" fill="#9c592d"/>
    <rect x="0" y="5" width="2" height="2" fill="#9c592d"/>
    <rect x="0" y="5" width="1" height="1" fill="${noseFill}"/>
    ${isRudolph ? '<rect x="-1" y="4" width="3" height="3" fill="#ff4d5a" opacity="0.35"/>' : ""}
    <rect x="3" y="5" width="1" height="1" fill="#18120e"/>
    <rect x="4" y="6" width="3" height="3" fill="#8c4d24"/>
    <!-- Kūnas ir balta uodegytė -->
    <rect x="5" y="7" width="11" height="5" fill="#9c592d"/>
    <rect x="6" y="8" width="9" height="2" fill="#b56b3a"/>
    <rect x="16" y="6" width="2" height="2" fill="#fff7eb"/>
    <!-- Šventiniai pakinktai -->
    <rect x="6" y="7" width="2" height="5" fill="#ffd55a"/>
    <rect x="6" y="9" width="2" height="1" fill="#1e7a44"/>
    ${legsA}
    ${legsB}
  </g>`;
}

function buildSantaSleighSprite() {
  // 3 elniai (x=2, x=24, x=46) + vadžios + rogės su Kalėdų Seneliu ir dovanų maišu (x=70..108)
  return `
  <svg class="sleigh-svg" viewBox="0 0 112 24" shape-rendering="crispEdges" aria-hidden="true">
    <!-- Auksinės vadžios per visus 3 elnius iki Senelio rankų -->
    <g fill="#ffd55a">
      <rect x="9" y="13" width="66" height="1"/>
      <rect x="20" y="14" width="8" height="1"/>
      <rect x="42" y="14" width="8" height="1"/>
      <rect x="64" y="14" width="10" height="1"/>
    </g>

    <!-- 3 pikseliniai elniai (pirmasis – Rudolfas su raudona nosimi!) -->
    ${buildReindeerGroup(2, 5, true, "d1")}
    ${buildReindeerGroup(24, 6, false, "d2")}
    ${buildReindeerGroup(46, 5, false, "d3")}

    <!-- Kalėdų Senelis ir rogės -->
    <g transform="translate(70, 3)">
      <!-- Dovanų maišas gale -->
      <rect x="22" y="4" width="11" height="9" fill="#b8743b"/>
      <rect x="24" y="3" width="7" height="2" fill="#cf894e"/>
      <rect x="20" y="5" width="4" height="5" fill="#246eb9"/>
      <rect x="21" y="5" width="1" height="5" fill="#ffd55a"/>
      <rect x="27" y="2" width="4" height="4" fill="#218548"/>
      <rect x="28" y="2" width="2" height="4" fill="#ff4d5a"/>

      <!-- Kalėdų Senelis (kepurė, bumbulas, veidas, balta barzda, raudonas paltas) -->
      <rect x="11" y="0" width="7" height="2" fill="#e0313d"/>
      <rect x="13" y="-1" width="5" height="2" fill="#e0313d"/>
      <rect x="18" y="0" width="2" height="2" fill="#ffffff"/>
      <rect x="10" y="2" width="8" height="2" fill="#ffffff"/>
      <rect x="11" y="4" width="6" height="3" fill="#f7c29c"/>
      <rect x="12" y="5" width="1" height="1" fill="#1b2420"/>
      <rect x="10" y="6" width="6" height="4" fill="#ffffff"/>
      <rect x="9" y="7" width="3" height="2" fill="#ffffff"/>
      <rect x="11" y="9" width="9" height="5" fill="#d62834"/>
      <rect x="14" y="9" width="2" height="5" fill="#ffffff"/>
      <rect x="8" y="9" width="4" height="2" fill="#d62834"/>
      <rect x="7" y="9" width="2" height="2" fill="#1e7a44"/>

      <!-- Pikselinės rogės + pavažos -->
      <rect x="4" y="10" width="3" height="3" fill="#ffd55a"/>
      <rect x="6" y="11" width="28" height="2" fill="#ffd55a"/>
      <rect x="6" y="12" width="28" height="4" fill="#1e7a44"/>
      <rect x="8" y="13" width="24" height="3" fill="#a11b25"/>
      <rect x="32" y="9" width="3" height="6" fill="#1e7a44"/>
      <!-- Auksinės pavažos -->
      <rect x="2" y="16" width="2" height="2" fill="#ffd55a"/>
      <rect x="4" y="18" width="32" height="2" fill="#ffd55a"/>
      <rect x="10" y="16" width="2" height="2" fill="#ffd55a"/>
      <rect x="26" y="16" width="2" height="2" fill="#ffd55a"/>
    </g>

    <!-- Pikselinės sniego kibirkštėlės už pavažų -->
    <g class="sleigh-sparks" fill="#fff7eb">
      <rect x="107" y="20" width="2" height="1"/>
      <rect x="110" y="18" width="1" height="1"/>
      <rect x="109" y="22" width="2" height="1"/>
    </g>
  </svg>`;
}

export function mountHeaderRunner(headerEl) {
  if (!headerEl || headerEl.querySelector(".sleigh-runner")) return;
  const wrap = document.createElement("div");
  wrap.className = "sleigh-runner";
  wrap.setAttribute("aria-hidden", "true");
  const far = buildFarMountainsTile();
  const mid = buildTownAndForestTile();
  const ground = buildGroundTrackTile();
  wrap.innerHTML = `
    <div class="sr-track sr-far"><div class="sr-tile">${far}</div><div class="sr-tile">${far}</div></div>
    <div class="sr-track sr-mid"><div class="sr-tile">${mid}</div><div class="sr-tile">${mid}</div></div>
    <div class="sr-track sr-ground"><div class="sr-tile">${ground}</div><div class="sr-tile">${ground}</div></div>
    <div class="sr-hero">${buildSantaSleighSprite()}</div>
  `;
  headerEl.prepend(wrap);
}

// ---------------------------------------------------------------------
//  PAGRINDINĖS TEMOS SNAIGĖS (krenta iš Header į Footer visuose ekranuose)
//  ir ŠONINĖS SNIEGO PUSNYS (išlenda iš žalio Footer šonuose)
// ---------------------------------------------------------------------
const PIXEL_FLAKE_BIG = multiColorGridSvg([
  "....#....",
  "..#.#.#..",
  "...###...",
  ".#.###.#.",
  "#########",
  ".#.###.#.",
  "...###...",
  "..#.#.#..",
  "....#...."
], { "#": "currentColor" });

const PIXEL_FLAKE_MED = multiColorGridSvg([
  "...#...",
  ".#.#.#.",
  "..###..",
  "#######",
  "..###..",
  ".#.#.#.",
  "...#..."
], { "#": "currentColor" });

const PIXEL_FLAKE_SMALL = multiColorGridSvg([
  "..#..",
  "..#..",
  "#####",
  "..#..",
  "..#.."
], { "#": "currentColor" });

const FLAKE_SVGS = [PIXEL_FLAKE_BIG, PIXEL_FLAKE_MED, PIXEL_FLAKE_SMALL];

function buildPixelSnowdriftSvg(flip = false) {
  // Stepped pixel-art snowdrift su eglišake ir uogomis
  return `
  <svg viewBox="0 0 64 26" preserveAspectRatio="none" shape-rendering="crispEdges" aria-hidden="true" ${flip ? 'style="transform:scaleX(-1)"' : ""}>
    <!-- Tamsus pikselinis kontūras -->
    <path fill="#153822" d="
      M0 2h14v2h10v2h8v2h8v3h8v3h6v3h5v3h3v6H0z"/>
    <!-- Šešėlinis žydras sniego sluoksnis -->
    <path fill="#bcd8ee" d="
      M0 4h13v2h10v2h8v2h8v3h8v3h6v3h5v5H0z"/>
    <!-- Vidurinis šerkšno sluoksnis -->
    <path fill="#dfeffb" d="
      M0 4h12v2h10v2h8v2h7v3h8v3h5v3h4v3H0z"/>
    <!-- Ryškiai balta viršutinė pusnies ketera -->
    <path fill="#ffffff" d="
      M0 4h12v2h10v2h8v2h7v3h7v2H34v-2H22v-2H11V9H0z"/>
    <!-- Maža pikselinė bugienio šakelė su raudonomis uogomis pusnyje -->
    <rect x="10" y="16" width="5" height="2" fill="#1e7a44"/>
    <rect x="15" y="18" width="4" height="2" fill="#175c33"/>
    <rect x="13" y="15" width="2" height="2" fill="#c92a35"/>
    <rect x="15" y="16" width="2" height="2" fill="#e03a45"/>
  </svg>`;
}

export function mountFooterSnowdrifts(footerEl) {
  if (!footerEl || footerEl.querySelector(".footer-drifts")) return;
  const d = document.createElement("div");
  d.className = "footer-drifts";
  d.setAttribute("aria-hidden", "true");
  d.innerHTML = `
    <div class="pixel-snow-rim"></div>
    <div class="pixel-drift left">${buildPixelSnowdriftSvg(false)}</div>
    <div class="pixel-drift right">${buildPixelSnowdriftSvg(true)}</div>
  `;
  footerEl.prepend(d);
}

const rnd = (a, b) => a + Math.random() * (b - a);

export function setBackgroundFX(layer, _theme = "christmas", { light = false } = {}) {
  // Pagrindinė tema visada aktyvi visuose puslapiuose ir etapuose:
  // nuolat krentančios pikselinės snaigės iš antraštės (header) į poraštę (footer).
  if (!layer || layer.dataset.fxMounted === "1") return;
  layer.dataset.fxMounted = "1";
  const count = light ? 28 : 44;
  let html = '<div class="fx-scene fx-pixel-snow">';
  const shades = ["#6fa9d8", "#88bce4", "#5b96c7", "#9cc9ec"];
  for (let i = 0; i < count; i++) {
    const dur = rnd(9, 21);
    const sizePx = light ? Math.round(rnd(10, 18)) : Math.round(rnd(12, 24));
    const sprite = FLAKE_SVGS[i % FLAKE_SVGS.length];
    const color = shades[i % shades.length];
    html += `<div class="flake" style="--x:${rnd(1, 98).toFixed(1)}%;--sz:${sizePx}px;--dur:${dur.toFixed(1)}s;--delay:${(-rnd(0, dur)).toFixed(1)}s;--sw:${Math.round(rnd(10, 34))}px;--o:${rnd(0.55, 0.92).toFixed(2)};color:${color}">${sprite}</div>`;
  }
  html += "</div>";
  layer.innerHTML = html;
}

// ---------------------------------------------------------------------
//  Pagalbinės funkcijos
// ---------------------------------------------------------------------
export function normalizeText(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function vibrate(pattern) {
  try {
    if (navigator.vibrate) navigator.vibrate(pattern);
  } catch { /* nepalaikoma */ }
}

// ---------------------------------------------------------------------
//  WEB AUDIO – sintezuoti garso efektai
// ---------------------------------------------------------------------
let ctx = null;
let master = null;
let noiseBuf = null;
const VOLUME = 0.75;
let muted = false;
try { muted = localStorage.getItem("protmusis-muted") === "1"; } catch { /* */ }

export function getAudioContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    master = ctx.createGain();
    master.gain.value = muted ? 0 : VOLUME;
    master.connect(comp);
    comp.connect(ctx.destination);
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

export function getMasterNode() {
  getAudioContext();
  return master;
}

export function unlockAudioOnGesture() {
  const h = () => getAudioContext();
  ["pointerdown", "keydown", "touchstart"].forEach((e) =>
    window.addEventListener(e, h, { passive: true })
  );
}

export function isMuted() { return muted; }

export function setMuted(v) {
  muted = !!v;
  try { localStorage.setItem("protmusis-muted", muted ? "1" : "0"); } catch { /* */ }
  if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : VOLUME, ctx.currentTime, 0.02);
}

function tone({ freq, type = "sine", start = 0, at = null, dur = 0.2, vol = 0.3, attack = 0.01, release = 0.12, slideTo = null, detune = 0, dest = null }) {
  const c = getAudioContext();
  if (!c) return;
  const t0 = at !== null ? at : c.currentTime + start;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.detune.value = detune;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
  g.gain.setValueAtTime(vol, t0 + Math.max(attack, dur - release));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(dest || master);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

function getNoise(c) {
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

function noise({ start = 0, at = null, dur = 0.3, vol = 0.2, freq = 1000, freqTo = null, q = 1, type = "bandpass", dest = null }) {
  const c = getAudioContext();
  if (!c) return;
  const t0 = at !== null ? at : c.currentTime + start;
  const src = c.createBufferSource();
  src.buffer = getNoise(c);
  const f = c.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(freq, t0);
  if (freqTo) f.frequency.exponentialRampToValueAtTime(freqTo, t0 + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(0.03, dur / 3));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(dest || master);
  src.start(t0, Math.random());
  src.stop(t0 + dur + 0.05);
}

function brass(freq, start, dur, vol = 0.18) {
  const c = getAudioContext();
  if (!c) return;
  const t0 = c.currentTime + start;
  const f = c.createBiquadFilter();
  f.type = "lowpass";
  f.Q.value = 2;
  f.frequency.setValueAtTime(600, t0);
  f.frequency.exponentialRampToValueAtTime(3200, t0 + 0.06);
  f.frequency.exponentialRampToValueAtTime(1500, t0 + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.04);
  g.gain.setValueAtTime(vol * 0.85, t0 + dur * 0.7);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  f.connect(g).connect(master);
  [-8, 8].forEach((d) => {
    const o = c.createOscillator();
    o.type = "sawtooth";
    o.frequency.value = freq;
    o.detune.value = d;
    o.connect(f);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  });
}

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

export const sfx = {
  tick() {
    tone({ freq: 1200, type: "square", dur: 0.035, vol: 0.05, attack: 0.002, release: 0.02 });
  },
  tickUrgent() {
    tone({ freq: 1500, type: "square", dur: 0.08, vol: 0.16, attack: 0.002, release: 0.05 });
    tone({ freq: 750, type: "triangle", dur: 0.1, vol: 0.2, attack: 0.002, release: 0.06 });
  },
  timeUp() {
    tone({ freq: 440, type: "sawtooth", dur: 0.25, vol: 0.18 });
    tone({ freq: 330, type: "sawtooth", start: 0.22, dur: 0.6, vol: 0.18, slideTo: 220 });
  },
  correct() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
      tone({ freq: f, type: "square", start: i * 0.09, dur: 0.36, vol: 0.2 })
    );
    tone({ freq: 1567.98, type: "triangle", start: 0.36, dur: 0.5, vol: 0.14 });
  },
  wrong() {
    tone({ freq: 220, type: "sawtooth", dur: 0.55, vol: 0.18, slideTo: 110 });
    tone({ freq: 233, type: "square", dur: 0.55, vol: 0.12, slideTo: 116 });
  },
  buzzer() {
    [0, 0.16].forEach((s) => {
      [440, 554.37, 659.25].forEach((f) =>
        tone({ freq: f, type: "square", start: s, dur: 0.14, vol: 0.12, attack: 0.003, release: 0.03 })
      );
    });
    tone({ freq: 880, type: "square", start: 0.32, dur: 0.45, vol: 0.12, slideTo: 1320 });
    noise({ dur: 0.45, vol: 0.22, freq: 3000, freqTo: 300, q: 0.7 });
  },
  whoosh() {
    noise({ dur: 0.5, vol: 0.13, freq: 350, freqTo: 3800, q: 1.2 });
  },
  pop() {
    tone({ freq: 520, type: "square", dur: 0.08, vol: 0.16, slideTo: 1040, attack: 0.003, release: 0.04 });
  },
  join() {
    tone({ freq: 880, type: "square", dur: 0.15, vol: 0.16 });
    tone({ freq: 1318.5, type: "square", start: 0.12, dur: 0.3, vol: 0.16 });
  },
  reveal() {
    noise({ dur: 0.3, vol: 0.1, freq: 800, freqTo: 5500 });
    [392, 523.25, 659.25].forEach((f, i) =>
      tone({ freq: f, type: "square", start: 0.08 + i * 0.07, dur: 0.42, vol: 0.16 })
    );
  },
  rise(dur = 1.2) {
    tone({ freq: 200, type: "square", dur, vol: 0.1, slideTo: 800, attack: 0.08, release: 0.18 });
  },
  drumroll(dur = 2.2) {
    const c = getAudioContext();
    if (!c) return;
    let t = 0;
    while (t < dur) {
      const k = t / dur;
      noise({ start: t, dur: 0.06, vol: 0.08 + k * 0.18, freq: 220, q: 0.8, type: "lowpass" });
      t += 0.07 - k * 0.035;
    }
    noise({ start: dur, dur: 0.8, vol: 0.4, freq: 120, type: "lowpass" });
  },
  fanfare() {
    const seq = [
      [392, 0, 0.16], [523.25, 0.16, 0.16], [659.25, 0.32, 0.16], [783.99, 0.48, 0.42],
      [659.25, 0.92, 0.16], [783.99, 1.08, 1.3]
    ];
    seq.forEach(([f, s, d]) => brass(f, s, d, 0.16));
    brass(523.25, 1.08, 1.3, 0.1);
    brass(261.63, 1.08, 1.3, 0.12);
    noise({ start: 1.08, dur: 1.2, vol: 0.18, freq: 8000, type: "highpass" });
    noise({ start: 0, dur: 0.5, vol: 0.3, freq: 90, type: "lowpass" });
    noise({ start: 1.08, dur: 0.7, vol: 0.35, freq: 90, type: "lowpass" });
  }
};

/**
 * Sintezuota kalėdinė 8-bit melodija (naudojama, kai .mp3 failas nerastas).
 */
const TEST_MELODY = [
  [76, 1], [76, 1], [76, 2], [76, 1], [76, 1], [76, 2], [76, 1], [79, 1], [72, 1.5], [74, 0.5], [76, 4],
  [77, 1], [77, 1], [77, 1.5], [77, 0.5], [77, 1], [76, 1], [76, 1], [76, 0.5], [76, 0.5],
  [76, 1], [74, 1], [74, 1], [76, 1], [74, 2], [79, 2]
];

export function playTestMelody(dest, { loops = 2, maxSeconds = 30 } = {}) {
  const c = getAudioContext();
  if (!c) return { stop() {}, duration: 0 };
  const out = c.createGain();
  out.gain.value = 0.9;
  out.connect(dest || master);
  const beat = 60 / 170;
  const start = c.currentTime + 0.08;
  let t = start;
  for (let l = 0; l < loops && t - start < maxSeconds; l++) {
    for (const [m, b] of TEST_MELODY) {
      tone({ freq: mtof(m), type: "square", at: t, dur: b * beat * 0.9, vol: 0.2, dest: out });
      tone({ freq: mtof(m + 12), type: "triangle", at: t, dur: b * beat * 0.55, vol: 0.06, dest: out });
      t += b * beat;
    }
  }
  const bassNotes = [48, 48, 43, 43, 45, 45, 41, 43];
  for (let bt = start, i = 0; bt < t; bt += beat * 2, i++) {
    tone({ freq: mtof(bassNotes[i % bassNotes.length]), type: "triangle", at: bt, dur: beat * 1.8, vol: 0.3, dest: out });
    noise({ at: bt, dur: 0.12, vol: 0.16, freq: 100, type: "lowpass", dest: out });
    noise({ at: bt + beat, dur: 0.05, vol: 0.06, freq: 7000, type: "highpass", dest: out });
  }
  let stopped = false;
  return {
    duration: t - start,
    stop() {
      if (stopped) return;
      stopped = true;
      try {
        out.gain.cancelScheduledValues(c.currentTime);
        out.gain.setTargetAtTime(0, c.currentTime, 0.05);
        setTimeout(() => out.disconnect(), 400);
      } catch { /* */ }
    }
  };
}

// ---------------------------------------------------------------------
//  Pikselinio stiliaus SVG žiedinis laikmatis
// ---------------------------------------------------------------------
export function createRingTimer() {
  const R = 42;
  const C = 2 * Math.PI * R;
  const el = document.createElement("div");
  el.className = "ring-timer";
  el.innerHTML = `
    <svg viewBox="0 0 100 100" shape-rendering="geometricPrecision">
      <!-- Pikselinis laiptuotas rėmelis fone -->
      <g shape-rendering="crispEdges" fill="#fffaf0" stroke="#1b2821" stroke-width="3">
        <polygon points="22,4 78,4 78,10 90,10 90,22 96,22 96,78 90,78 90,90 78,90 78,96 22,96 22,90 10,90 10,78 4,78 4,22 10,22 10,10 22,10"/>
      </g>
      <circle class="rt-track" cx="50" cy="50" r="${R}"/>
      <circle class="rt-bar" cx="50" cy="50" r="${R}" stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="0" transform="rotate(-90 50 50)"/>
    </svg>
    <div class="rt-num">--</div>`;
  const bar = el.querySelector(".rt-bar");
  const num = el.querySelector(".rt-num");
  let lastSec = null;
  let lastText = "";
  const setText = (t) => { if (t !== lastText) { num.textContent = t; lastText = t; } };

  return {
    el,
    update(remainingMs, totalMs, { sound = true } = {}) {
      const f = Math.max(0, Math.min(1, remainingMs / totalMs));
      bar.style.strokeDashoffset = (C * (1 - f)).toFixed(2);
      const sec = Math.ceil(Math.max(0, remainingMs) / 1000);
      setText(String(sec));
      el.classList.toggle("danger", sec <= 5 && remainingMs > 0);
      el.classList.toggle("done", remainingMs <= 0);
      el.classList.remove("finished");
      if (sound && lastSec !== null && sec !== lastSec && remainingMs > 0) {
        if (sec <= 5) sfx.tickUrgent();
        else sfx.tick();
      }
      lastSec = sec;
    },
    idle(totalSec) {
      bar.style.strokeDashoffset = "0";
      setText(String(totalSec));
      el.classList.remove("danger", "done", "finished");
      lastSec = null;
    },
    finish() {
      bar.style.strokeDashoffset = C.toFixed(2);
      setText("✓");
      el.classList.remove("danger");
      el.classList.add("finished");
      lastSec = null;
    }
  };
}

// ---------------------------------------------------------------------
//  Pikselinis SVG ekvalaizeris (kalėdinių spalvų diskretūs pikseliai)
// ---------------------------------------------------------------------
export function createEqualizer(bars = 32) {
  const W = 512;
  const H = 144;
  const gap = 4;
  const step = 8; // pikselių žingsnis aukštyje
  const bw = Math.floor((W - gap * (bars - 1)) / bars);
  const el = document.createElement("div");
  el.className = "equalizer";
  let rects = "";
  const barColors = ["#c92a35", "#1e7a44", "#d9910b"];
  for (let i = 0; i < bars; i++) {
    const x = i * (bw + gap);
    rects += `<rect x="${x}" y="${H - step}" width="${bw}" height="${step}" fill="${barColors[i % barColors.length]}"/>`;
  }
  // Horizontalios pikselių grotelės, kad stulpeliai atrodytų kaip pikseliniai LED kubeliai
  let gridLines = "";
  for (let y = 0; y <= H; y += step) {
    gridLines += `<rect x="0" y="${y}" width="${W}" height="2" fill="#f7f3ea"/>`;
  }
  el.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" shape-rendering="crispEdges">
      <g class="eq-bars">${rects}</g>
      <g class="eq-grid">${gridLines}</g>
    </svg>`;
  const rectEls = [...el.querySelectorAll(".eq-bars rect")];
  const vals = new Array(bars).fill(0);

  return {
    el,
    draw(data) {
      const t = performance.now() / 1000;
      for (let i = 0; i < bars; i++) {
        let v;
        if (data && data.length) {
          const lo = Math.floor(Math.pow(i / bars, 1.6) * data.length * 0.85);
          const hi = Math.max(lo + 1, Math.floor(Math.pow((i + 1) / bars, 1.6) * data.length * 0.85));
          let s = 0;
          for (let k = lo; k < hi; k++) s += data[k];
          v = s / (hi - lo) / 255;
        } else {
          v = 0.14 + 0.1 * (Math.sin(t * 2.4 + i * 0.5) + 1) / 2;
        }
        vals[i] = v > vals[i] ? v : vals[i] * 0.86 + v * 0.14;
        const blocks = Math.max(1, Math.round((vals[i] * H) / step));
        const hgt = blocks * step;
        const r = rectEls[i];
        r.setAttribute("height", String(hgt));
        r.setAttribute("y", String(H - hgt));
      }
    }
  };
}

// ---------------------------------------------------------------------
//  Pikselinis konfeti (kalėdinių spalvų kvadratiniai pikseliai)
// ---------------------------------------------------------------------
export function confetti({ duration = 5500, count = 220, colors } = {}) {
  const cv = document.createElement("canvas");
  cv.className = "confetti-canvas";
  document.body.appendChild(cv);
  const cx = cv.getContext("2d");
  cx.imageSmoothingEnabled = false;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const resize = () => {
    cv.width = innerWidth * dpr;
    cv.height = innerHeight * dpr;
    cx.imageSmoothingEnabled = false;
  };
  resize();
  window.addEventListener("resize", resize);
  const palette = colors && colors.length
    ? colors
    : ["#c92a35", "#1e7a44", "#e6a117", "#246eb9", "#e03a45", "#2b9453"];
  const parts = [];

  function spawn(n, fromSides) {
    for (let i = 0; i < n; i++) {
      const side = i % 2;
      const sz = Math.round(rnd(6, 13)) * dpr;
      parts.push(Object.assign(
        fromSides
          ? {
              x: side ? cv.width + 10 : -10,
              y: cv.height * (0.55 + Math.random() * 0.25),
              vx: (side ? -1 : 1) * (7 + Math.random() * 11) * dpr,
              vy: -(9 + Math.random() * 13) * dpr
            }
          : {
              x: Math.random() * cv.width,
              y: -20 * dpr - Math.random() * cv.height * 0.2,
              vx: (Math.random() - 0.5) * 3 * dpr,
              vy: (1.8 + Math.random() * 3) * dpr
            },
        {
          sz,
          tall: Math.random() < 0.4 ? sz * 1.5 : sz,
          tilt: Math.random() * 6.28,
          color: palette[(Math.random() * palette.length) | 0]
        }
      ));
    }
  }

  spawn(Math.floor(count * 0.6), true);
  spawn(Math.floor(count * 0.4), false);
  const start = performance.now();
  let last = start;
  let raf;

  function frame(now) {
    const dt = Math.min(3, (now - last) / 16.67);
    last = now;
    cx.clearRect(0, 0, cv.width, cv.height);
    if (now - start < duration * 0.65 && Math.random() < 0.38) spawn(3, false);
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.vy = Math.min(p.vy + 0.28 * dpr * dt, 5 * dpr);
      p.vx *= Math.pow(0.985, dt);
      p.x += p.vx * dt + Math.sin(p.tilt) * 0.6 * dpr;
      p.y += p.vy * dt;
      p.tilt += 0.12 * dt;
      if (p.y > cv.height + 40) { parts.splice(i, 1); continue; }
      // Snap to pixel grid for authentic 8-bit look
      const px = Math.round(p.x / (2 * dpr)) * (2 * dpr);
      const py = Math.round(p.y / (2 * dpr)) * (2 * dpr);
      const h = Math.max(2 * dpr, Math.round(Math.abs(Math.cos(p.tilt)) * p.tall));
      cx.fillStyle = "#1b2821";
      cx.fillRect(px + 2 * dpr, py + 2 * dpr, p.sz, h);
      cx.fillStyle = p.color;
      cx.fillRect(px, py, p.sz, h);
    }
    if (now - start < duration || parts.length) raf = requestAnimationFrame(frame);
    else cleanup();
  }

  function cleanup() {
    cancelAnimationFrame(raf);
    window.removeEventListener("resize", resize);
    cv.remove();
  }

  raf = requestAnimationFrame(frame);
  return { stop: cleanup };
}

// ---------------------------------------------------------------------
//  Pikselinė smūginė banga ir blyksnis (paspaudus Buzzerį)
// ---------------------------------------------------------------------
export function shockwave(color = "#c92a35", count = 3) {
  for (let i = 0; i < count; i++) {
    const d = document.createElement("div");
    d.className = "shockwave";
    d.style.setProperty("--c", color);
    d.style.animationDelay = `${i * 0.18}s`;
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 1500 + i * 200);
  }
}

export function flash(color = "#c92a35") {
  const d = document.createElement("div");
  d.className = "flash";
  d.style.setProperty("--c", color);
  document.body.appendChild(d);
  setTimeout(() => d.remove(), 750);
}
