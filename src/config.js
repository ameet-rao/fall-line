// Every tunable number in the game. Press ` in game to edit TRACK, PHYS and SCORE live.
export const GAME = { title: 'Fall Line', version: '1.0', runLength: 3600, areaLength: 900, seed: 20261225 };

export const AREAS = [
  { id: 'gate', name: 'Cloud Gate', from: 0 },
  { id: 'ridge', name: 'Sun Ridge', from: 900 },
  { id: 'spire', name: 'The Spire', from: 1800 },
  { id: 'ember', name: 'Ember Woods', from: 2700 },
];

export const TRACK = {
  deadZone: 0.08, curve: 1.3, reach: 0.9, leanWeight: 0.8, shiftWeight: 0.2,
  leanClampDeg: [12, 40],
  steer: { minCutoff: 1.2, beta: 0.6 }, popMinCutoff: 4,
  predictS: 0.04, predictMax: 0.15,
  tuckOn: 0.45, tuckOff: 0.35, tuckHoldS: 0.15,
  popCrouch: 0.35, popWindowS: 0.5, popRise: 1.6, popCooldownS: 0.6,
  grabDrop: 0.15, grabHoldS: 0.1, handsUpBrakeS: 0.4, flipWindowS: 0.25,
  minConfidence: 0.5, holdS: 0.3, pauseS: 0.8,
  recenterS: 20, sensitivity: 1, assist: 0.35,
  shrugRise: 0.7, // seated mode: a quick shoulder shrug, torso lengths per second
};

export const PHYS = {
  hz: 120, g: 9.81, gAir: 14, mu: 0.05,
  dragStand: 0.0045, dragTuck: 0.0024, carveDrag: 0.014, skidDrag: 0.22, brakeDecel: 9,
  grip: 1.6, maxEdgeDeg: 55, popSpeed: 3.2, dropIn: 8,
  spinDegPerS: 420, snapWindowS: 0.25, snapDeg: 35, crashS: 2.5, crashOut: 6,
  minTurnSpeed: 7, maxYawRate: 1.7, maxHeadingDeg: 72,
};

export const SCORE = {
  carve: 60, carveMin: 0.35, link: 50, linkMax: 500, linkWindowS: 2.5,
  airPerS: 100, airFree: 0.4, flip: 600,
  grabBase: 150, grabPerS: 200, grabMaxS: 2,
  speedOver: 25, speedRate: 2, nearMiss: 75, nearDist: 1.5, nearMinSpeed: 12,
  powder: 5, flag: 100,
  comboStep: 0.25, comboMax: 5, comboHoldS: 3, crashKeep: 0.5,
  landing: { stomped: [12, 1.5], clean: [30, 1], sketchy: [50, 0.5] },
  crouchBonusDeg: 5, repeat: 0.8, repeatFloor: 0.3, goal: 1000,
  medals: { bronze: 5000, silver: 20000, gold: 70000, platinum: 200000 },
};
