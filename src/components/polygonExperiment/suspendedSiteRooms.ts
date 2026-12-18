import * as THREE from 'three';
import type {CrossSection,Manifold,ManifoldToplevel} from 'manifold-3d';
import {getLetterShape,getLetterVolumeGeometry} from '../../../vendor/architectural-board/src/components/letterGeometry3d';
import reference from '../../../vendor/architectural-board/proof/fixtures/room-suspended-llv.json';
import {candidates,type Letter} from './continuousFormation';
import {letterEdgePlate} from './letterEdgePlate';
import type {Point} from './territories';

type Own=<T extends {delete():void}>(s:T)=>T;
type Support={body:Manifold;id:string;inner?:Point[]};
type Emit=(name:string,solid:Manifold,sources:string[])=>void;
const distance=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const center=(points:Point[]):Point=>points.reduce<Point>((s,p)=>[s[0]+p[0]/points.length,s[1]+p[1]/points.length],[0,0]);

// Study 194's two upright L faces and the V's two outer flanks define four
// planes. Keep that construction; the projection of one glyph is not a room.
function roomTemplate(api:ManifoldToplevel,floor:number,thickness:number,own:Own){
 const nodes=reference.source.filter(p=>p.architecturalRole==='interior').map(p=>({p,
  matrix:new THREE.Matrix4().compose(new THREE.Vector3(p.x,p.y,p.z),
   new THREE.Quaternion().setFromEuler(new THREE.Euler(p.rx*Math.PI/180,p.ry*Math.PI/180,p.rz*Math.PI/180,'ZYX')),
   new THREE.Vector3(p.scale,p.scale,p.scale))}));
 const [front,rear,vee]=nodes;
 const point=(node:typeof front,edge:number,t=0)=>{
  const shape=getLetterShape(node.p.letter as 'L'|'V'),c=new THREE.Box2().setFromPoints(shape.getPoints(16)).getCenter(new THREE.Vector2());
  const p=shape.curves[edge].getPoint(t).sub(c);
  return new THREE.Vector3(p.x,p.y,0).applyMatrix4(node.matrix);
 };
 const nativeFloor=point(front,3).z,shift=floor-nativeFloor;
 for(const n of nodes)n.matrix.premultiply(new THREE.Matrix4().makeTranslation(0,0,shift));
 const roof=Math.min(point(front,3,1).z,point(rear,3,1).z);
 const target=point(vee,5).lerp(point(vee,0),.5);target.z=(floor+roof)/2;
 const planes:{normal:THREE.Vector3;offset:number}[]=[];
 const plane=(at:THREE.Vector3,normal:THREE.Vector3)=>{
  normal.normalize();if(target.clone().sub(at).dot(normal)<0)normal.negate();
  planes.push({normal,offset:at.dot(normal)});
 };
 for(const node of [front,rear])plane(point(node,3),new THREE.Vector3(0,0,1).transformDirection(node.matrix));
 const sweep=new THREE.Vector3(0,0,1).transformDirection(vee.matrix);
 for(const edge of [4,6]){const a=point(vee,edge);plane(a,point(vee,edge,1).sub(a).cross(sweep));}
 const blank=own(own(api.Manifold.cube([80,80,roof-floor+thickness])).translate([-40,-40,floor-thickness]));
 const cut=(inset:number)=>planes.reduce((s,p)=>own(s.trimByPlane(p.normal.toArray(),p.offset+inset)),blank);
 const outer=cut(0),cavity=own(own(cut(thickness).trimByPlane([0,0,1],floor)).trimByPlane([0,0,-1],-roof+thickness));
 return {outer,cavity,roof,nodes};
}

export function suspendRooms(api:ManifoldToplevel,land:CrossSection,origin:Point,datum:number,cap:number,
 shell:number,door:number,head:number,width:number,_guides:Letter[],walls:Support[],wanted:number,
 label:Point,prefix:string,own:Own,emit:Emit){
 const levels=Math.min(4,Math.max(2,1+Math.floor((cap-7)/4)));
 const floor=Math.min(5+Math.min(15,(cap-7)/(levels-1)),cap-10);
 if(floor<4)return [];
 const template=roomTemplate(api,floor,shell,own);
 if(template.roof>cap||template.roof-floor-shell<head)return [];
 const roomPlan=own(template.outer.project());
 const blocked=own(own(api.CrossSection.union(walls.map(w=>own(w.body.project())))).offset(1));
 const usable=own(land.offset(-1)),pool=candidates(usable,label),placed:Letter[]=[],centers:Point[]=[];
 const forbidden:CrossSection[]=[blocked];
 const bearings=walls.filter(w=>w.inner?.length).map(w=>{
  const inner=w.inner!,at=center(inner),section=own(w.body.slice(floor-shell/2));
  const rim=section.toPolygons().flat().sort((a,b)=>distance(a,at)-distance(b,at));
  return {...w,at:rim[0]??at,width:Math.max(3,Math.min(width,distance(inner[0],inner[inner.length-1])))};
 });
 for(let i=0;i<wanted;i++){
  const sorted=pool.map(p=>({p,score:centers.length?Math.min(...centers.map(c=>distance(p,c))):-distance(p,label)})).sort((a,b)=>b.score-a.score);
  let seated=false;
  for(const {p} of sorted){
   const room=own(roomPlan.translate(p));
   if(own(room.subtract(usable)).area()>1e-5||forbidden.some(f=>own(room.intersect(f)).area()>1e-5))continue;
   const outer=own(template.outer.translate([p[0],p[1],0])),cavity=own(template.cavity.translate([p[0],p[1],0]));
   const floorBody=own(outer.trimByPlane([0,0,-1],-floor));
   const joints:{solid:Manifold;seat:typeof bearings[number];axis:Point}[]=[];
   for(const seat of bearings.slice().sort((a,b)=>distance(a.at,p)-distance(b.at,p))){
    const length=distance(seat.at,p),axis:Point=[(seat.at[0]-p[0])/length,(seat.at[1]-p[1])/length];
    if(length<2||length>100||joints.some(j=>j.seat.id===seat.id||j.axis[0]*axis[0]+j.axis[1]*axis[1]>.82))continue;
    const solid=letterEdgePlate(api,{at:seat.at,body:seat.body},{at:p,body:floorBody},seat.width,
      floor-shell+.005,floor-.005,land,own);
    if(!solid||forbidden.slice(1).some(f=>own(own(solid.project()).intersect(f)).area()>1e-5))continue;
    joints.push({solid,seat,axis});if(joints.length===2)break;
   }
   if(joints.length<2)continue;
   const ids=template.nodes.map((n,k)=>prefix+'/room-'+(i+1)+'/inner-'+(k+1)+'-'+n.p.letter);
   let enclosure=own(outer.subtract(cavity));
   // Access openings follow the two real landing axes and stop below the roof.
   for(const {axis} of joints){
    const opening=own(own(own(api.Manifold.cube([100,door,head])).translate([-50,-door/2,floor])).rotate([0,0,Math.atan2(axis[1],axis[0])*180/Math.PI]));
    enclosure=own(enclosure.subtract(own(opening.translate([p[0],p[1],0]))));
   }
   for(const [k,node] of template.nodes.entries()){
    const glyph=getLetterVolumeGeometry(node.p.letter as 'L'|'V',12),attr=glyph.getAttribute('position');
    const shape=getLetterShape(node.p.letter as 'L'|'V'),c=new THREE.Box2().setFromPoints(shape.getPoints(16)).getCenter(new THREE.Vector2());
    const positions:number[]=[],indices:number[]=[];
    for(let j=0;j<attr.count;j++){
     const v=new THREE.Vector3(attr.getX(j)-c.x,attr.getY(j)-c.y,attr.getZ(j)).applyMatrix4(node.matrix);
     positions.push(origin[0]+p[0]+v.x,datum+v.z,origin[1]+p[1]+v.y);
    }
    for(let j=0;j<(glyph.index?.count??attr.count);j+=3)for(const k of [j,j+2,j+1])indices.push(glyph.index?.getX(k)??k);
    placed.push({id:ids[k],letter:node.p.letter as 'L'|'V',nominalSizeFeet:node.p.scale*.92,mesh:{positions,indices}});
   }
   emit('suspended room '+(i+1)+'/polygonal enclosure',enclosure,ids);
   joints.forEach((joint,k)=>emit('suspended room '+(i+1)+'/letter-edge plank '+(k+1),joint.solid,[joint.seat.id,...ids]));
   forbidden.push(own(room.offset(1)));centers.push(p);seated=true;break;
  }
  if(!seated)break;
 }
 return placed;
}
