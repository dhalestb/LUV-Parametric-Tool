import {prepareWorkspacePreview,previewRegionDensity,type RegionDensityInput} from './continuousDesign';
import registry from './polygonRegistry';
import type {Result} from './territories';

type Input={inputs:Parameters<typeof prepareWorkspacePreview>[0];initial:Result}|{region:RegionDensityInput};

// The live preview does the full geometry checks off the UI thread. Only the
// fitted territory and its measured density choices leave this worker.
self.onmessage=async({data}:MessageEvent<Input>)=>{
  try{
    if('region' in data)self.postMessage({density:await previewRegionDensity(data.region,registry)});
    else self.postMessage({plan:await prepareWorkspacePreview(data.inputs,registry,data.initial)});
  }catch(error){
    self.postMessage({error:error instanceof Error?error.message:String(error)});
  }
};
