import type {CrossSection,Manifold,ManifoldToplevel,Mat4} from 'manifold-3d';
import {LOBBY_FIXED_SPACING} from '../lobbySpacingRules';
import {lobbyStudy,lobbyStudyHashes} from './allocatedDesign';
import type {HeightBand} from './compositionHeights';
import {projectMesh,siteMesh,type FormationPart,type Letter,type PlanLayer} from './continuousFormation';
import {lobbyMeshSolid} from './lobbyFormation';
import {galleryPocketSpans,layoutGallerySpans,packGalleryFrontages,spanOutline,stopDistance,type GallerySpan} from './straightGallerySpans';
import {signedArea,type Point} from './territories';

const type='linear-gallery-lobby';
type Bay={source:Letter[];body:Manifold;apertures:CrossSection;roofTop:number;key:string;left:number;right:number;
  front:number;depth:number;base:number;height:number;upright?:[number,number]};

function extent(letter:Letter,axis:number):[number,number]{
  const values=letter.mesh.positions.filter((_,i)=>i%3===axis);
  return [Math.min(...values),Math.max(...values)];
}

export async function formStraightGallery(api:ManifoldToplevel,domain:CrossSection,origin:Point,datum:number,cap:number,
  bands:HeightBand[],requested:number|undefined,distributed:boolean){
  const owned:{delete():void}[]=[];
  function own<T extends {delete():void}>(value:T){owned.push(value);return value;}
  const bays:Bay[]=[],letters:Letter[]=[],parts:FormationPart[]=[],layers:PlanLayer[]=[];
  const solids:Manifold[]=[],letterPlans:CrossSection[]=[],reserved:CrossSection[]=[];
  const roofCuts:CrossSection[]=[];
  const placements=[];
  try{
    // Cut the original Rule B shell at the gaps BETWEEN L/U pairs. A pair
    // keeps its native letter overlap, shaped U cut and roof/terrace detail.
    const auto=requested===undefined;
    let remaining=requested??8; // The reference row has four paired L/U bays.
    while(remaining){
      const limit=auto?8:distributed?4:14;
      const count=remaining<=limit+1?remaining:limit;
      const key='20-'+count,study=await lobbyStudy(type,20,count);
      const native=own(lobbyMeshSolid(api,study.architecture)),box=native.boundingBox();
      const widths=study.letters.map(l=>extent(l,0));
      // Rule B places a .75 ft cap .1 ft above the ten-foot U opening.
      // Read its through-holes from the intact study before cutting it into bays.
      const topU=Math.max(0,...study.letters.filter(l=>l.letter==='U').map(l=>extent(l,1)[1]-2));
      const roofTop=topU+.1+.75,section=own(native.slice(roofTop-.375));
      const outline=own(new api.CrossSection(section.toPolygons().filter(r=>signedArea(r)>0),'NonZero'));
      const apertures=own(outline.subtract(section));
      let left=box.min[0];
      for(let i=0;i<count;i+=2){
        const next=i+2;
        if(auto)left=widths[i][0]-LOBBY_FIXED_SPACING.linearClearanceFt/2;
        const right=auto?widths[i+1][1]+LOBBY_FIXED_SPACING.linearClearanceFt/2:
          next<count?(widths[next-1][1]+widths[next][0])/2:box.max[0];
        const body=own(own(native.trimByPlane([1,0,0],left)).trimByPlane([-1,0,0],-right));
        const source=study.letters.slice(i,next),[front,back]=extent(source[0],2);
        bays.push({source,body,key,left,right,apertures,roofTop:roofTop-box.min[2],front,depth:back-front,
          upright:source[1]?extent(source[1],2):undefined,base:box.min[2],height:box.max[2]-box.min[2]});
        left=right;
      }
      remaining-=count;
    }
    const pitch=bays[0].right-bays[0].left;
    const layout=auto?packGalleryFrontages(domain.toPolygons(),pitch):layoutGallerySpans(domain.toPolygons(),bays.map(b=>b.right-b.left),distributed);
    if(!layout.length||!auto&&layout.length!==bays.length)throw Error('Linear Gallery Lobby needs an exterior frontage wide enough for its source letters.');
    const bayFor=(s:GallerySpan)=>bays[s.index%bays.length];
    const nativeHeight=Math.max(...bays.map(b=>b.height));
    const flatHeight=extent(bays[0].source[0],1),liftStep=flatHeight[1]-flatHeight[0]+.05;
    const height=Math.min(cap,nativeHeight+(auto?2*liftStep:0));
    const legal=bands.length?own(api.Manifold.union(bands.map(b=>own(own(domain.intersect(b.section)).extrude(Math.min(height,b.cap)))))):
      own(domain.extrude(height));
    const sources3d=new Map(bays.map(b=>[b,b.source.map(s=>own(lobbyMeshSolid(api,s.mesh)))]));
    function transform(span:GallerySpan,bay:Bay,lift:number):Mat4{
      const {tangent:t,inward:n,anchor:a}=span;
      const mid=(bay.left+bay.right)/2,stretch=span.length/bay.depth;
      // One orthogonal frame for the entire bay. Only its longitudinal axis
      // changes length. Both meshes share exactly the same abutment planes.
      return [t[0],t[1],0,0,n[0]*stretch,n[1]*stretch,0,0,0,0,1,0,
        a[0]-mid*t[0]-bay.front*n[0]*stretch,a[1]-mid*t[1]-bay.front*n[1]*stretch,lift-bay.base,1];
    }
    // Test the actual letter solids, since two straight bays may cross in
    // plan with their letters at different elevations. Keep the shorter
    // opposite-side chord reserved by the plan solver.
    const accepted:{span:GallerySpan;lift:number;glyphs:Manifold[]}[]=[];
    function fitSpan(original:GallerySpan,returnRow=false){
      const span={...original},bay=bayFor(span);
      const neighbors=auto?accepted.filter(p=>(returnRow||p.span.frontage===span.frontage)&&stopDistance(span,p.span)<span.length):[];
      const clashes=new Set<typeof accepted[number]>();
      const attempt=(lift:number)=>{
        const frame=transform(span,bay,lift);
        const glyphs=sources3d.get(bay)!.map(s=>s.transform(frame));
        const conflicts=(g:Manifold,h:Manifold)=>{
          const overlap=g.intersect(h);
          try{return overlap.volume()>1e-6;}finally{overlap.delete();}
        };
        // Outside the perimeter the shell will be clipped. Test only the
        // portion inside the site when checking whether a U can be raised.
        const fitsHeight=glyphs.every(g=>{
          if(!lift)return true;
          const peak=g.boundingBox().max[2];
          if(peak>cap+1e-5)return false;
          return bands.every(b=>{
            if(b.cap>=peak)return true;
            const above=g.trimByPlane([0,0,1],b.cap),column=b.section.extrude(peak+1);
            try{return !conflicts(above,column);}finally{above.delete();column.delete();}
          });
        });
        const blocked=fitsHeight?neighbors.filter(p=>glyphs.some(g=>p.glyphs.some(h=>conflicts(g,h)))):[];
        if(!fitsHeight||blocked.length){
          blocked.forEach(p=>clashes.add(p));glyphs.forEach(g=>g.delete());return false;
        }
        accepted.push({span,lift,glyphs:glyphs.map(own)});return true;
      };
      const fit=()=>attempt(0)||attempt(liftStep)||attempt(2*liftStep);
      if(fit())return;
      // Where the cap rules out a vertical crossing, stop at the first
      // conflicting bay. Re-test the remapped U after every shortening.
      while(clashes.size){
        let end=span.length;
        for(const p of clashes){const limit=stopDistance(span,p.span);if(limit<end){end=limit;span.stoppedBy=p.span.index;}}
        // At a sharp corner the bay rectangles can touch at their roots
        // even though the letter solids have room for a shorter reach.
        if(end<pitch/2)end=Math.max(pitch/2,.8*span.length);
        if(end>=span.length-1e-5)break;
        span.length=end;clashes.clear();
        if(fit())break;
      }
    }
    const shortestFirst=(a:GallerySpan,b:GallerySpan)=>a.fullLength-b.fullLength||a.index-b.index;
    for(const span of [...layout].sort(shortestFirst))fitSpan(span);
    if(auto&&accepted.length){
      // Inspect the projected source letters after collision fitting. A bay's
      // bounding rectangle can cover a whole bend while its glyphs end short.
      const flat=extent(bays[0].source[0],0),halfFoot=(flat[1]-flat[0])/2;
      const footprints=accepted.flatMap(p=>p.glyphs.map(g=>own(g.project())));
      const occupied=own(api.CrossSection.union(footprints));
      const pockets=own(domain.subtract(own(occupied.offset(halfFoot,'Round'))));
      const rings=domain.toPolygons();
      let index=Math.max(...layout.map(s=>s.index))+1,front=Math.max(...layout.map(s=>s.frontage!))+1;
      const extra:GallerySpan[]=[];
      for(const pocket of pockets.decompose().map(own)){
        if(pocket.area()<pitch*pitch/2)continue;
        const row=galleryPocketSpans(rings,pocket.toPolygons(),pitch,front++,index);
        if(row.length){extra.push(...row);index=row[row.length-1].index+1;}
      }
      for(const span of extra.sort(shortestFirst))fitSpan(span,true);
    }
    if(!accepted.length)throw Error('Linear Gallery Lobby has no clear straight span beneath the site height limit.');
    accepted.sort((a,b)=>a.span.index-b.span.index);
    const spans=accepted.map(p=>p.span),raised:{section:CrossSection;top:number}[]=[];
    for(const {span,lift,glyphs} of accepted){
      const bay=bayFor(span),prefix=type+'/gallery-'+(span.index+1)+'/';
      const {tangent:t,inward:n,anchor:a}=span,stretch=span.length/bay.depth;
      const matrix=transform(span,bay,lift);
      const strip=own(domain.intersect(own(new api.CrossSection([spanOutline(span)]))));
      const bayLimit=own(own(strip.extrude(height)).intersect(legal));
      const place=(s:Manifold)=>own(own(s.transform(matrix)).intersect(bayLimit));
      const fitted=place(bay.body),ids:string[]=[];
      if(fitted.isEmpty()||fitted.status()!=='NoError')throw Error('Linear Gallery Lobby has no usable roof or terrace in '+prefix);
      for(const [j,source] of bay.source.entries()){
        const placed=own(glyphs[j].intersect(bayLimit));
        if(placed.isEmpty())throw Error('Linear Gallery Lobby cannot fit '+source.id+' below the local height limit.');
        const id=prefix+source.id;
        letters.push({...source,id,mesh:siteMesh(placed,origin,datum)});ids.push(id);
        letterPlans.push(own(placed.project()));
      }
      roofCuts.push(own(strip.intersect(own(bay.apertures.transform([t[0],t[1],0,n[0]*stretch,n[1]*stretch,0,
        matrix[12],matrix[13],1])))));
      reserved.push(strip);
      if(lift){
        raised.push({section:strip,top:bay.roofTop+lift});
        const base=own(fitted.slice(lift+.02));
        if(!base.isEmpty()){
          const plinth=own(own(base.extrude(lift+.02)).intersect(legal));
          solids.push(plinth);parts.push({id:prefix+'base',sources:ids,mesh:siteMesh(plinth,origin,datum)});
        }
      }
      // The cut face of this Rule B solid is also the exterior wall at a
      // site boundary. Its upright U opening passes through the wall.
      solids.push(fitted);
      parts.push({id:prefix+'rule-envelope',sources:ids,mesh:siteMesh(fitted,origin,datum)});
      placements.push({key:bay.key,sha256:lobbyStudyHashes[type][bay.key],fieldHeight:20,count:ids.length,
        center:[a[0]+n[0]*span.length/2+origin[0],a[1]+n[1]*span.length/2+origin[1]],
        headingDegrees:Math.atan2(t[1],t[0])*180/Math.PI,territoryAreaFeet2:strip.area(),
        anchor:[a[0]+origin[0],a[1]+origin[1]],spanDirection:n,fullSpanFeet:span.fullLength,
        spanFeet:span.length,widthFeet:span.width,stoppedBy:span.stoppedBy===undefined?undefined:span.stoppedBy+1,
        frontage:span.frontage,stationFeet:span.station,baseLiftFeet:lift});
    }
    const sources=letters.map(l=>l.id);
    // A level gallery floor connects the bays beneath the fanned roof slots.
    // Within each bay keep the original Rule B floor and its through-cuts.
    const occupiedBays=own(api.CrossSection.union(reserved));
    const islands=domain.decompose().map(own);
    const served=own(api.CrossSection.union(islands.filter(island=>own(island.intersect(occupiedBays)).area()>1e-8)));
    const between=own(served.subtract(occupiedBays));
    if(!between.isEmpty()){
      // Subtract the strips in 3D. Triangulating the residual polygon first
      // can bridge a pointed notch where a strip just touches the boundary.
      const deck=own(own(served.extrude(.75)).subtract(own(occupiedBays.extrude(1))));
      const floor=own(deck.intersect(legal));
      solids.push(floor);parts.push({id:type+'/gallery-floor',sources,mesh:siteMesh(floor,origin,datum)});
    }
    // The gap between neighboring straight U's is a skylight only over
    // their shared longitudinal reach. Both ends of the roof stay closed.
    for(let i=1;i<spans.length;i++){
      const a=spans[i-1],b=spans[i];
      if(a.frontage!==b.frontage||a.inward[0]*b.inward[0]+a.inward[1]*b.inward[1]<=0||
        (auto&&b.station!-a.station!>pitch*1.01))continue;
      const reach=(s:typeof a)=>{
        const bay=bayFor(s);
        return bay.upright?.map(y=>(y-bay.front)*s.length/bay.depth);
      };
      const u=reach(a),v=reach(b);
      if(!u||!v)continue;
      const near=Math.max(u[0],v[0]),far=Math.min(u[1],v[1]);
      if(far<=near)continue;
      const edge=(s:typeof a,other:typeof b,d:number):Point=>{
        const offset=((other.anchor[0]-s.anchor[0])*s.tangent[0]+(other.anchor[1]-s.anchor[1])*s.tangent[1])>=0?s.width/2:-s.width/2;
        return [s.anchor[0]+s.tangent[0]*offset+s.inward[0]*d,s.anchor[1]+s.tangent[1]*offset+s.inward[1]*d];
      };
      const gap=own(new api.CrossSection([[edge(a,b,near),edge(b,a,near),edge(b,a,far),edge(a,b,far)]],'EvenOdd'));
      roofCuts.push(own(gap.intersect(between)));
    }
    const openings=own(api.CrossSection.union(roofCuts));
    const roofPlan=own(served.subtract(openings));
    const padTop=Math.max(...bays.map(b=>b.roofTop));
    const roofTiers:{section:CrossSection;cap:number}[]=[];
    for(const band of bands.length?bands:[{section:domain,cap}]){
      let rest=own(band.section.intersect(served));
      for(const top of [...new Set(raised.map(r=>r.top))].sort((a,b)=>b-a)){
        const zone=own(rest.intersect(own(api.CrossSection.union(raised.filter(r=>r.top===top).map(r=>r.section)))));
        if(!zone.isEmpty()){roofTiers.push({section:zone,cap:Math.min(top,band.cap)});rest=own(rest.subtract(zone));}
      }
      if(!rest.isEmpty())roofTiers.push({section:rest,cap:Math.min(band.cap,padTop)});
    }
    const covers:Manifold[]=[];
    for(const tier of roofTiers){
      const top=Math.min(height,tier.cap),thickness=Math.min(top,.75);
      const area=own(roofPlan.intersect(tier.section));
      if(area.isEmpty()||thickness<=0)continue;
      covers.push(own(own(area.extrude(thickness)).translate(0,0,top-thickness)));
      // Close the vertical return on the high side of a stepped roof.
      for(const lower of roofTiers){
        const low=Math.min(height,lower.cap);
        if(low>=top-.75)continue;
        const seam=own(area.intersect(own(lower.section.offset(.5,'Miter'))));
        if(!seam.isEmpty())covers.push(own(own(seam.extrude(top-low)).translate(0,0,low)));
      }
    }
    if(covers.length){
      const cover=own(api.Manifold.union(covers));
      solids.push(cover);parts.push({id:type+'/gallery-roof',sources,mesh:siteMesh(cover,origin,datum)});
    }
    const solid=own(api.Manifold.union(solids));
    if(solid.status()!=='NoError'||solid.isEmpty())throw Error('Linear Gallery Lobby produced an invalid joined form.');
    // Measure the upward-facing exported triangles. The native silhouette
    // can cancel overlapping contours at a fan joint above the common floor.
    const ground=own(projectMesh(api,siteMesh(solid,origin,datum),origin));
    const upper=own(projectMesh(api,siteMesh(own(solid.trimByPlane([0,0,1],1)),origin,datum),origin));
    const outside=own(ground.subtract(domain)).area(),peak=solid.boundingBox().max[2];
    if(outside>Math.max(.01,domain.area()*1e-6))throw Error('Linear Gallery Lobby exceeds its assigned polygon by '+outside.toFixed(3)+' ft².');
    for(const fraction of [.1,.5,.9]){
      const top=peak*fraction;
      layers.push({name:'Linear Gallery Lobby section',typology:type,top,contours:own(solid.slice(top)).toPolygons()
        .map(r=>r.map(([x,y]):Point=>[x+origin[0],y+origin[1]]))});
    }
    const sky=own(served.subtract(upper));
    const openingAreaFeet2=own(sky.intersect(openings)).area();
    // At crossings an elevated bay may cover part of a neighboring source
    // aperture. Count only clear sky above the roof of each height region.
    let roofOpeningAreaFeet2=0;
    for(const tier of roofTiers){
      const cuts=own(openings.intersect(tier.section));
      if(cuts.isEmpty())continue;
      const roofLevel=tier.cap-Math.min(.375,tier.cap/2);
      const above=own(solid.trimByPlane([0,0,1],roofLevel));
      roofOpeningAreaFeet2+=own(cuts.subtract(own(projectMesh(api,siteMesh(above,origin,datum),origin)))).area();
    }
    return {solid:solid.translate(0,0,0),letters,parts,layers,placements,collection:'galleries',letterTarget:requested??letters.length,
      sourceArea:own(api.CrossSection.union(letterPlans)).area(),footprintCutFeet:1,footprintArea:upper.area(),
      lobbySiteFit:{placement:'straight-gallery-spans/v1',openingAreaFeet2,roofOpeningAreaFeet2,
        ...(auto?{pairPitchFeet:pitch,sourceClearanceFeet:LOBBY_FIXED_SPACING.linearClearanceFt}:{}),
        roofCoveredAreaFeet2:served.area()-roofOpeningAreaFeet2,profileSetbackFeet2:Math.max(0,sky.area()-openingAreaFeet2),unfilledAreaFeet2:Math.max(0,domain.area()-served.area())},
      outside,missing:own(domain.subtract(ground)).area(),height:peak};
  }finally{owned.reverse().forEach(v=>v.delete());}
}
