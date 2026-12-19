const HALL_VOID_Z:[number,number]=[5.25,8.75];
export function hallTarget(height:number,interval:number,levels:number){
 const voidHeight=Math.min(Math.max(interval,.1),Math.max(height,.1));
 const reach=Math.max(0,levels-1)*interval;
 const bottom=levels<=1?(height-voidHeight)/2:Math.max(0,Math.min((height-Math.min(reach,height))/2,height-voidHeight));
 return {bottom,top:bottom+voidHeight,height};
}
function hallZ(z:number,sourceHeight:number,target:{bottom:number;top:number;height:number}){
 const [low,high]=HALL_VOID_Z;
 if(z<=low) return low<=1e-6?target.bottom:target.bottom*(z/low);
 if(z>=high){const span=sourceHeight-high;return span<=1e-6?target.top:target.top+(target.height-target.top)*((z-high)/span);}
 return target.bottom+(target.top-target.bottom)*((z-low)/(high-low));
}
export function hallPlan(mesh:{positions:number[]}){
 let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity,sourceHeight=0;
 const p=mesh.positions;
 for(let i=0;i<p.length;i+=3){minX=Math.min(minX,p[i]);maxX=Math.max(maxX,p[i]);minY=Math.min(minY,p[i+1]);maxY=Math.max(maxY,p[i+1]);sourceHeight=Math.max(sourceHeight,p[i+2]);}
 return {minX,maxX,minY,maxY,sourceHeight};
}
export function remapHallMesh<T extends {positions:number[];indices:number[]}>(mesh:T,frame:ReturnType<typeof hallPlan>,target:{bottom:number;top:number;height:number},field:{width:number;depth:number}){
 const spanX=frame.maxX-frame.minX||1,spanY=frame.maxY-frame.minY||1;
 const positions=mesh.positions.map((value,index)=>{const axis=index%3;if(axis===0)return -field.width/2+(value-frame.minX)/spanX*field.width;if(axis===1)return -field.depth/2+(value-frame.minY)/spanY*field.depth;return hallZ(value,frame.sourceHeight,target);});
 return {...mesh,positions};
}

export const study10ArchitectureId = 'd8dd7d39-3992-45f1-8fe8-8ecda105f299';
export const study10Revision = 'continuous-hall-study-10';
export const study10DisplayLevels = {interval: 10, levels: 2};

export function isStudy10Architecture(result?: {id: string; request: {sourceSnapshot?: unknown}}) {
 const snapshot=result?.request.sourceSnapshot as {architectureRevision?: string} | undefined;
 return result?.id===study10ArchitectureId || snapshot?.architectureRevision===study10Revision;
}
