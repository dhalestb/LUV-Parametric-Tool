import type {AmphitheaterSource} from './amphitheaterInteractiveTypes';

export const continuousHallRevision = 'continuous-hall-terminal-tower-v5';
export function continuousHallLevels(height: number) {
  return {enabled:true, count:height/10, spacing:10};
}

export type ContinuousHallSettings = {
  field: {width: number; depth: number; height: number};
  preferredFeet: number;
  population: number | 'auto';
  activeLetters: ('L' | 'U' | 'V')[];
  levels: {enabled: boolean; count: number; spacing: number};
  draftSource?: AmphitheaterSource[];
  draftBase?: AmphitheaterSource[];
};

export function readContinuousHallSettings(snapshot: unknown): ContinuousHallSettings | undefined {
  const value = (snapshot as {continuousHallSettings?: ContinuousHallSettings} | null)?.continuousHallSettings;
  if (value === undefined) return undefined;
  if (!value || ![value.field?.width, value.field?.depth, value.field?.height].every(n => [20,40,60].includes(n))
    || !Number.isFinite(value.preferredFeet) || value.preferredFeet <= 0
    || !(value.population === 'auto' || (Number.isSafeInteger(value.population) && value.population >= 2))
    || !Array.isArray(value.activeLetters) || !value.activeLetters.length || value.activeLetters.length > 3
    || !value.activeLetters.every(letter => ['L','U','V'].includes(letter))) {
    throw Error('Choose valid field dimensions and letter settings for Continuous Hall.');
  }
  const {width,depth,height} = value.field;
  if ([value.draftSource,value.draftBase].some(poses=>poses !== undefined && (!Array.isArray(poses) || !poses.every(p =>
    p && ['L','U','V'].includes(p.letter) && [p.x,p.y,p.z,p.rx,p.ry,p.rz].every(Number.isFinite)
    && [p.scale,p.scaleX,p.scaleY,p.scaleZ].every(n=>Number.isFinite(n)&&n>0))))) {
    throw Error('Edited letters require finite positions, rotations and positive scales.');
  }
  return {field:{width,depth,height}, preferredFeet:value.preferredFeet, population:value.population,
    activeLetters:[...new Set(value.activeLetters)], levels:continuousHallLevels(height),
    ...(value.draftSource && {draftSource:value.draftSource}), ...(value.draftBase && {draftBase:value.draftBase})};
}
