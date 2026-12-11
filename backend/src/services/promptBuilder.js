const RESTORE_BG_MAP = {
  keep: 'keep original background restored cleanly without artifacts',
  studio_bokeh: 'replace background with clean soft studio bokeh backdrop',
  classic_sepia: 'replace background with classic warm vintage portrait studio backdrop',
  blue: 'replace background with solid clean studio royal blue background',
  white: 'replace background with solid bright studio white background',
};

const RESTORE_OUTFIT_MAP = {
  keep: 'keep original clothing restored neatly with realistic fabric texture',
  suit: 'change clothing to a tailored formal business suit with crisp collared shirt',
  shirt: 'change clothing to a neat crisp white collared dress shirt',
  aodai: 'change clothing to an elegant traditional Vietnamese Ao Dai',
};

const ID_BG_MAP = {
  blue: 'solid uniform standard ID blue (#1d6fd8) studio background',
  white: 'solid uniform pure white (#ffffff) ICAO passport background',
  gray: 'solid uniform light neutral studio gray background',
};

const ID_OUTFIT_MAP = {
  keep: 'keep neat clean original attire',
  white_shirt: 'wearing a crisp formal white collared dress shirt',
  black_suit: 'wearing a formal black business suit jacket over a crisp white collared shirt',
  navy_suit: 'wearing a formal navy blue business suit jacket over a crisp white collared shirt',
  white_aodai: 'wearing an elegant crisp white traditional Vietnamese Ao Dai',
};

export function buildStudioPrompt({ mode = 'restore', options = {}, customPrompt = '', overridePrompt = '' }) {
  const locked = typeof overridePrompt === 'string' ? overridePrompt.trim() : '';
  if (locked) {
    return locked;
  }

  const note = typeof customPrompt === 'string' ? customPrompt.trim() : '';

  if (mode === 'restore') {
    const tasks = [];
    if (options.optScratch !== false) {
      tasks.push('remove all scratches, dust, creases, stains, noise, and tears');
    }
    if (options.optFace !== false) {
      tasks.push(
        'restore sharp realistic facial details, natural skin texture, pores, and clear eyes while strictly preserving the exact identity'
      );
    }
    if (options.optColorize) {
      tasks.push('apply natural lifelike colorization with balanced realistic skin tones');
    }
    if (options.optLighting !== false) {
      tasks.push('apply balanced flattering studio portrait lighting');
    }

    const taskText = tasks.length
      ? tasks.join(', ')
      : 'cleanly restore photo clarity and preserve natural details';
    const bgText = RESTORE_BG_MAP[options.restoreBg] || RESTORE_BG_MAP.keep;
    const outfitText = RESTORE_OUTFIT_MAP[options.restoreOutfit] || RESTORE_OUTFIT_MAP.keep;

    return [
      `Professional archival photo restoration: ${taskText}.`,
      `${bgText}.`,
      `${outfitText}.`,
      note ? `Additional user instruction: ${note}.` : '',
      'Photorealistic, high-resolution studio lab print quality, natural texture, no AI artifacts.',
    ]
      .filter(Boolean)
      .join(' ');
  }

  const idSize = options.idSize || '3x4';
  const neat = options.idNeatHair !== false
    ? 'neat tidy hair with clearly visible ears and eyebrows, centered front-facing ICAO passport pose, neutral calm expression,'
    : 'centered front-facing portrait pose,';
  const light = options.idEvenLight !== false
    ? 'even shadowless studio lighting, natural smooth balanced skin tones,'
    : '';
  const bgText = ID_BG_MAP[options.idBgColor] || ID_BG_MAP.blue;
  const outfitText = ID_OUTFIT_MAP[options.idOutfit] || ID_OUTFIT_MAP.keep;

  return [
    `Official studio ID portrait photo (${idSize} cm standard): strictly preserve exact facial identity, features, and proportions,`,
    neat,
    light,
    `${bgText},`,
    `${outfitText}.`,
    note ? `Additional user instruction: ${note}.` : '',
    'Crisp optical focus, true-to-life colors, print-ready 300-600 DPI studio photography.',
  ]
    .filter(Boolean)
    .join(' ');
}
