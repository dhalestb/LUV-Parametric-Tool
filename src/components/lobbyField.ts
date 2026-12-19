import type {AmphitheaterSource} from './amphitheaterInteractiveTypes';
import {Euler,MathUtils,Quaternion,Vector3} from 'three';
import {getLetterVolumeGeometry} from './letterGeometry3d';

type LobbyField = {width:number; depth:number; height:number};

export function lobbyGenerationField(typology:string, field:LobbyField):LobbyField {
  return typology === 'compressed-sequential-lobby' && (field.width !== 20 || field.depth !== 20)
    ? {...field, width:20, depth:20}
    : field;
}

// Map saved letter centers into the new plan and keep each glyph proportional.
export function lobbySourceForField(typology:string, source:AmphitheaterSource[], field:LobbyField) {
  const target=lobbyGenerationField(typology,field);
  if(target===field)return source;
  const xRatio=target.width/field.width, yRatio=target.depth/field.depth;
  // Preserve the existing X fit. A deeper source field only requires smaller
  // letters when their rotated outlines would cross the new Y boundary.
  let scale=xRatio;
  if(yRatio<xRatio){
    const vertex=new Vector3();
    for(const pose of source){
      const rotation=new Quaternion().setFromEuler(new Euler(
        MathUtils.degToRad(pose.rx),MathUtils.degToRad(pose.ry),MathUtils.degToRad(pose.rz),pose.rotationOrder??'XYZ'));
      const stretch=new Vector3(pose.scaleX,pose.scaleY,pose.scaleZ).multiplyScalar(pose.scale);
      const positions=getLetterVolumeGeometry(pose.letter,12).getAttribute('position');
      const centerY=pose.y*yRatio;
      for(let i=0;i<positions.count;i++){
        const dy=vertex.fromBufferAttribute(positions,i).multiply(stretch).applyQuaternion(rotation).y;
        if(Math.abs(centerY+scale*dy)>target.depth/2 && dy!==0){
          const room=target.depth/2-Math.sign(dy)*centerY;
          if(room<=0)throw Error('A compressed lobby letter center is outside the source field.');
          scale=Math.min(scale,(1-1e-8)*room/Math.abs(dy));
        }
      }
    }
  }
  return source.map(pose=>({...pose,x:pose.x*xRatio,y:pose.y*yRatio,scale:pose.scale*scale}));
}
