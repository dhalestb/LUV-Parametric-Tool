import {Line} from '@react-three/drei';
import {heightColors,type Inheritance} from './inheritance';
import type {Point3} from './investigation';

export function RegionalContours({source}:{source:Inheritance}){
 return <>{source.bands.map(b=><group key={b.role}>
   {b.contours.map((r,i)=><Line key={i} points={[...r,r[0]].map(([x,z]):Point3=>[x,source.datum+b.cap,z])} color={heightColors[b.role]} lineWidth={2} depthTest={false} renderOrder={9}/>)}
   {b.violations.map(v=><mesh key={v.face} position={v.point} renderOrder={10}><sphereGeometry args={[1.5,8,8]}/><meshBasicMaterial color="#fb5354" depthTest={false}/></mesh>)}
 </group>)}</>;
}
