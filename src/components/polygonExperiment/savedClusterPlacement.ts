import {polygonCentroid} from '../siteDevelopment/geometry';
import type {SiteDevelopmentProject} from '../siteDevelopment/types';
import {validRing} from './model';
import type {OrientationResult} from './orientationStore';

// All mesh coordinates are already in feet. Reposition only the anchor when
// the zone has moved or the reference model has been calibrated.
export function savedClusterOffset(record:OrientationResult, project:SiteDevelopmentProject, surfaceY?:number):[number,number,number] {
  const saved=record.site.zones.find(z=>z.id===record.zoneId);
  const source=saved&&validRing(saved.polygon)?polygonCentroid(saved.polygon):record.frame.center;
  const matches=project.zones.filter(z=>z.id===record.zoneId);
  let target=source;
  if(matches.length===1&&validRing(matches[0].polygon)){
    target=polygonCentroid(matches[0].polygon);
  }else{
    const reference=record.site.modelReference;
    const modelId=project.import?.sampleId??project.import?.filename?.replace(/\.glb$/i,'');
    const currentScale=project.import?.modelFeetPerUnit??project.coordinates?.feetPerModel;
    const sameModel=reference?reference.id===modelId:record.site.name===project.name&&modelId==='miami-waterfront';
    const savedScale=reference?.scale??record.site.coordinates.feetPerModel;
    if(sameModel&&Number.isFinite(currentScale)&&currentScale>0&&Number.isFinite(savedScale)&&savedScale>0){
      const ratio=currentScale/savedScale;
      target=[source[0]*ratio,source[1]*ratio];
    }
  }
  return [target[0]-source[0],surfaceY===undefined?0:surfaceY-record.parameters.datum,target[1]-source[1]];
}
