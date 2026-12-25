// The only thing the simulation and the scoring ever see. Body, keyboard, bots and tests all produce one of these.
export const neutralIntent = (source = 'keys') => ({ t: 0, source, steer: 0, tuck: 0, crouch: 0, pop: null, grab: null, flip: false, brake: false, confidence: 1, arms: null });
