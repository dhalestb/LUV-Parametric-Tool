import saved from '../../vendor/proto-form/data/lobby-final-studies/v1/study-10-continuous-hall-final/study.json';
import {continuousHallLevels,type ContinuousHallSettings} from './continuousHallSettings';
import type {AmphitheaterSource} from './amphitheaterInteractiveTypes';
import type {LobbyStudy} from './lobbyStudy';
import {Euler, Matrix4, Quaternion, Vector3, MathUtils} from 'three';
import {getLetterVolumeGeometry} from './letterGeometry3d';

const study = saved as LobbyStudy;

export function continuousHallStudy10() {
  return {
    field: study.field, preferredFeet: study.preferredFeet, population: row.length,
    source: row, organization: 'proximity' as const, articulation: 0.75,
  };
}

const bottomU = study.source[0];
const row = study.source.slice(1);
const pitch = row[1].x - row[0].x;

// The worker uses centered source coordinates. Seat each rotated glyph on its story datum.
function placeRowOnFloors(poses: AmphitheaterSource[], fieldHeight: number, storyHeight: number) {
  const vertex = new Vector3();
  return poses.map(p=>{
    let lowest=Infinity,highest=-Infinity;
    const rotation = new Euler(MathUtils.degToRad(p.rx), MathUtils.degToRad(p.ry), MathUtils.degToRad(p.rz), p.rotationOrder ?? 'XYZ');
    const matrix = new Matrix4().compose(new Vector3(0,0,0), new Quaternion().setFromEuler(rotation),
      new Vector3(p.scale*p.scaleX, p.scale*p.scaleY, p.scale*p.scaleZ));
    const positions = getLetterVolumeGeometry(p.letter,12).getAttribute('position');
    for (let i=0;i<positions.count;i++) {
      const z=vertex.fromBufferAttribute(positions,i).applyMatrix4(matrix).z;
      lowest=Math.min(lowest,z); highest=Math.max(highest,z);
    }
    const fit=Math.min(1,(storyHeight-1e-7)/(highest-lowest));
    const bottom=Math.max(0,Math.min(p.z,fieldHeight-(highest-lowest)*fit-1e-8));
    return {...p,scale:p.scale*fit,z:bottom-lowest*fit-fieldHeight/2+1e-9};
  });
}

export function continuousHallDefaults(): ContinuousHallSettings {
  return {field:study.field,preferredFeet:study.preferredFeet,population:row.length,
    activeLetters:['L','U'],levels:continuousHallLevels(study.field.height)};
}

export function continuousHallPoses(settings: ContinuousHallSettings): AmphitheaterSource[] {
  const {field,preferredFeet,activeLetters} = settings;
  const levels=continuousHallLevels(field.height);
  const draft = settings.draftSource?.map((pose,i)=>({pose,base:settings.draftBase?.[i]}))
    .filter(({pose,base})=>!(pose.letter==='U' && (base??pose).z===bottomU.z));
  const count = settings.population==='auto' ? row.length : settings.population;
  // The worker evaluates every pair of source contours before constructing the connected hall.
  if (count>128) throw Error('The live hall generator supports up to 128 letters.');
  const size = Math.min(preferredFeet/study.preferredFeet * Math.sqrt(count/row.length),
    field.width/10, field.height/12, field.depth/8);
  const spacing = Math.min(pitch*size*field.width/study.field.width,(field.width-1.65*row[0].scale*size)/(count-1));
  const letters = (['L','U','V'] as const).filter(letter=>activeLetters.includes(letter));
  const eligible = draft?.filter(({pose})=>activeLetters.includes(pose.letter));
  const poses=Array.from({length:count},(_,i)=>{
    const fraction=i/(count-1), letter=letters[i%letters.length];
    const template=row.find(p=>p.letter===letter)??row[0];
    // Study 10 raises the terminal letter. The rest of the row forms the ground-floor hall.
    const levelIndex=i===count-1 ? 1 : 0;
    const pose={...template,letter,levelIndex,x:(i-(count-1)/2)*spacing,z:levelIndex*levels.spacing,
      scale:template.scale*size,scaleZ:field.depth/study.field.depth,
      rx:letter==='L'?90*fraction:letter==='U'?-90:0,ry:letter==='L'?90:0};
    // Apply edits as offsets from the generated row, so dimension and quantity changes still take effect.
    const entry=eligible?.[i];
    const edited=entry?.pose;
    if(edited){
      const base=entry?.base??row[i]??template;
      return {...pose,letter:edited.letter,x:pose.x+edited.x-base.x,y:pose.y+edited.y-base.y,
        rx:pose.rx+edited.rx-base.rx,ry:pose.ry+edited.ry-base.ry,rz:edited.rz,
        scale:pose.scale*edited.scale/base.scale,scaleX:pose.scaleX*edited.scaleX/base.scaleX,scaleY:pose.scaleY*edited.scaleY/base.scaleY,scaleZ:pose.scaleZ*edited.scaleZ/base.scaleZ};
    }
    return pose;
  });
  return placeRowOnFloors(poses,field.height,levels.spacing);
}
