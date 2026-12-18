const assert = require('node:assert/strict');
const {Euler,Vector3}=require('three');
const { arrangeOfficeLetters, officePlanReady } = require('../src/components/officeWorkspaceRules.ts');
const { cascadeLetterRules, cascadeArchitectureRules, reportRules } = require('../src/components/workspace-rules/cascaded-terraced-plates.rules.ts');
const { buildOfficeWorkspace } = require('../src/components/officeWorkspaceGeometry.ts');
const { cascadeBaseAngles } = require('../src/components/workspace-rules/cascaded-angles.ts');
const { placeRunV, runFromV } = require('../src/components/workspace-rules/cascaded-v-guides.ts');
const { cascadedFloorEdges, insideCascadeFace, checkCascadeRoofGuides, checkFinishedCascadeRoof, fitCascadeCornerL } = require('../src/components/workspace-rules/cascaded-roof.ts');
const { identifySavedCascadeCorners,openCascadeSource } = require('../src/components/workspace-rules/cascaded-corner-guides.ts');
const { bindSavedCascadeGuides } = require('../src/components/workspace-rules/cascaded-derived-guides.ts');
const { cascadeWallRules } = require('../src/components/workspace-rules/cascaded-wall.rules.ts');
const { wallTip } = require('../src/components/workspace-rules/cascaded-wall-guides.ts');
const { cascadeGuideSizeFailures,cascadeGuideSizing } = require('../src/components/workspace-rules/cascaded-guide-sizes.ts');
const { undulatingDimensions } = require('../src/components/workspace-rules/folded-undulating-dimensions.ts');
const { cascadeAutoCoverageRatio, cascadeTierAllocation } = require('../src/components/workspace-rules/cascaded-runs.ts');
const { GUIDE_CLEARANCE, letterBounds, outerCornerTip } = require('../src/components/workspace-rules/folded-undulating-guide-rules.ts');
const { workspaceDualReports, requirementsForWorkspaceRule, WORKSPACE_DEFAULT_FIELDS } = require('../src/components/workspaceDualRulesets.ts');
const { sectionsForTypology } = require('../src/components/workspaceRulesetCatalog.ts');

module.exports = async function verifyAngles(wasm) {
  const id = 'cascaded-terraced-plates';
  const make = (field, source = []) => arrangeOfficeLetters(source,id,12,[0,0,0],field);
  const open = {width:60,depth:40,height:20,undulatingPlateOffset:2};
  {
    assert.deepEqual(WORKSPACE_DEFAULT_FIELDS[id],{width:40,depth:40,height:20});
    const field={...WORKSPACE_DEFAULT_FIELDS[id],undulatingCutSeed:19,undulatingPlateOffset:2};
    const fresh=make(field);
    for(const study of [fresh,make(field,fresh.placements)]){
      const owned=[],own=solid=>(owned.push(solid),solid);
      try{
        const {form,walls,combined}=buildOfficeWorkspace(wasm,study.officePlan,own);
        assert(walls.volume()>0 && form.volume()<combined.volume());
        const reunited=own(form.add(walls));
        assert(Math.abs(own(combined.subtract(reunited)).volume())<1e-5);
        assert(Math.abs(own(reunited.subtract(combined)).volume())<1e-5);
      } finally { for(const solid of new Set(owned))solid.delete(); }
    }
  }
  {
    // The catalog and readiness gate must use the rules that drew the two plans.
    assert.deepEqual(Object.values(cascadeLetterRules).map(rule=>rule.definition),reportRules.letterBindings);
    assert.deepEqual(Object.values(cascadeArchitectureRules).map(rule=>rule.definition),reportRules.architectureBindings);
    const field={...open,undulatingCutSeed:19}, fresh=make(field);
    const saved=identifySavedCascadeCorners(fresh.placements,fresh.officePlan);
    let connectorCalls=0;
    const fromRails=cascadeLetterRules.baseCorners.fromRails;
    const accepts=cascadeArchitectureRules.separation.accepts;
    try {
      cascadeLetterRules.baseCorners.fromRails=(...args)=>{connectorCalls++;return fromRails(...args);};
      cascadeArchitectureRules.separation.accepts=()=>false;
      for(const source of [[],saved]){
        const result=make(field,source);
        assert.equal(result.supported,false);
        assert.deepEqual(result.officePlan.checks.filter(c=>c.status==='fail').map(c=>c.label),['Run separation']);
        assert.deepEqual(result.officePlan.plates,fresh.officePlan.plates);
      }
      assert.equal(connectorCalls,2);
    } finally {
      cascadeLetterRules.baseCorners.fromRails=fromRails;
      cascadeArchitectureRules.separation.accepts=accepts;
    }
    assert.ok(officePlanReady(fresh.officePlan));
    const checks=fresh.officePlan.checks.filter(c=>c.label!=='Edge wall seats');
    assert.equal(officePlanReady({...fresh.officePlan,checks}),false);
  }
  {
    const field={width:60,depth:40,height:40,undulatingPlateOffset:2,undulatingCutSeed:19};
    const fresh=make(field);
    const reopened=make(field,identifySavedCascadeCorners(fresh.placements,fresh.officePlan));
    for(const study of [fresh,reopened]){
      const {plates}=study.officePlan;
      const tiers=plates.filter(p=>p.role==='working');
      const base=plates.find(p=>p.id==='ground');
      const below=tiers.filter(p=>p.zTop<base.zTop).length;
      assert.equal(base.zTop,-field.height/2+base.thickness+below*field.undulatingPlateOffset);
      const ends=Object.keys(study.officePlan.cascadeExtensionLoops);
      for(const end of [tiers[tiers.length-below-1],tiers.at(-1)]) assert.ok(ends.includes(end.id));
      for(const report of Object.values(workspaceDualReports(study.officePlan))){
        assert.equal(report.rules.length,10);
        for(const rule of report.rules){
          const legacy=requirementsForWorkspaceRule({...report,rulesetVersion:'3.36.0'},{...rule,requirements:undefined});
          assert.ok(legacy.length);
          assert.deepEqual(legacy,rule.requirements.slice(0,legacy.length));
        }
      }
    }
    // Overlapping projected plates count once. A disjoint rear return adds no coverage.
    const slab=(id,left,right)=>({id,polygon:[[left,0],[right,0],[right,10],[left,10]]});
    const ground=slab('ground',0,10),tier=slab('tier',5,15),extended=slab('tier',5,17);
    const fills=[slab('cascade-fork-infill',15,20),slab('cascade-rear-extension',30,35)];
    const measured=cascadeArchitectureRules.floorArea.measure(field,ground,[tier],[extended],fills,0,0);
    assert.equal(measured.countedArea,200);
    assert.equal(measured.coverage,100*150/(60*40));
    assert.equal(measured.totalCoverage,100*200/(60*40));
    assert.equal(measured.endArea,20);
    assert.equal(measured.rearArea,50);
  }
  const near = (a,b) => Math.abs(a-b)<1e-6;
  let solidCount=0, layouts=0;
  const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const area=poly=>Math.abs(poly.reduce((sum,[x,y],i)=>{const [u,v]=poly[(i+1)%poly.length];return sum+x*v-y*u},0))/2;
  const tierGuides=plan=>plan.undulatingOffsetGuideGroups.map(group=>group.map(index=>outerCornerTip(plan.slots[index])));
  function checkWallCoverage(plan,solid,fieldFloor) {
    const floors=plan.plates.filter(p=>p.role==='ground'||p.role==='working');
    const base=floors.find(p=>p.id==='ground');
    const sections=new Map();
    function hasWall(point,z) {
      if(!sections.has(z)){
        const section=solid.slice(z);
        try { sections.set(z,section.toPolygons()); } finally { section.delete(); }
      }
      return sections.get(z).filter(loop=>insideCascadeFace(point,loop)).length%2===1;
    }
    function probes(a,b){
      const len=distance(a,b), d=Math.min(.005,len/100);
      const nx=(a[1]-b[1])*d/len, ny=(b[0]-a[0])*d/len;
      return [.2,.5,.8].map(t=>{
        const x=a[0]+t*(b[0]-a[0]), y=a[1]+t*(b[1]-a[1]);
        return {inside:[x+nx,y+ny],outside:[x-nx,y-ny]};
      });
    }
    for(const {a,b,plate} of cascadedFloorEdges(floors)){
      for(const {inside} of probes(a,b)) for(const t of [.15,.6,.9]){
        const z=fieldFloor+t*(plate.zTop-fieldFloor);
        assert.ok(hasWall(inside,z),'Exterior must close to the field floor at '+plate.id+' near '+inside+' / '+z);
      }
    }
    for(const {a,b} of cascadedFloorEdges(floors.filter(p=>p.role==='ground'))){
      for(const {inside,outside} of probes(a,b)){
        const lower=floors.find(p=>p.role==='working' && p.zTop<base.zTop && insideCascadeFace(outside,p.polygon));
        if(!lower) continue;
        const z=(lower.zTop+base.zTop)/2;
        assert.ok(hasWall(inside,z),'Base must meet the adjacent descending terrace near '+inside+' / '+z);
      }
    }
  }
  function checkRoofSides(roof,cuts,solid) {
    const edges=loop=>loop.map((p,i)=>[p,loop[(i+1)%loop.length]]);
    const perimeter=loop=>edges(loop).reduce((sum,[a,b])=>sum+distance(a,b),0);
    let expected=perimeter(roof.polygon)+cuts.reduce((sum,cut)=>sum+perimeter(cut.polygon),0);
    for(const [a,b] of edges(roof.polygon)){
      const len=distance(a,b), ux=(b[0]-a[0])/len, uy=(b[1]-a[1])/len;
      const station=p=>(p[0]-a[0])*ux+(p[1]-a[1])*uy;
      const onLine=p=>Math.abs((p[1]-a[1])*ux-(p[0]-a[0])*uy)<1e-7;
      for(const cut of cuts) for(const [c,d] of edges(cut.polygon)){
        if(!onLine(c)||!onLine(d)) continue;
        const from=Math.max(0,Math.min(station(c),station(d))), to=Math.min(len,Math.max(station(c),station(d)));
        expected-=2*Math.max(0,to-from);
      }
    }
    // A zero-width strip has negligible plan area but adds two long vertical faces.
    const mesh=solid.getMesh(), pos=mesh.vertProperties, triangles=mesh.triVerts;
    let sideArea=0;
    for(let k=0;k<triangles.length;k+=3){
      const a=triangles[k]*mesh.numProp,b=triangles[k+1]*mesh.numProp,c=triangles[k+2]*mesh.numProp;
      if(Math.min(pos[a+2],pos[b+2],pos[c+2])<roof.zTop-roof.thickness-1e-5) continue;
      const dz1=pos[b+2]-pos[a+2], dz2=pos[c+2]-pos[a+2];
      sideArea+=Math.hypot((pos[b+1]-pos[a+1])*dz2-(pos[c+1]-pos[a+1])*dz1,
        (pos[c]-pos[a])*dz1-(pos[b]-pos[a])*dz2)/2;
    }
    assert.ok(Math.abs(sideArea/roof.thickness-expected)<.001,'Roof side faces must stop at the carved opening');
  }
  function checkRoof(plan,solid) {
    const roof=plan.plates.find(p=>p.role==='roof');
    const roofLs=plan.slots.filter(s=>s.undulatingPlateRole==='roof');
    assert.deepEqual(roofLs.slice(0,roof.polygon.length).map(outerCornerTip),roof.polygon);
    assert.ok(roofLs.every(s=>s.prefer==='L' && s.rx===0 && s.ry===0 && near(s.z,roof.zTop-roof.thickness/2)));
    const sections=plan.plates.filter(p=>['ground','working'].includes(p.role)).map(p=>new wasm.CrossSection([p.polygon]));
    const footprint=wasm.CrossSection.union(sections), roofing=new wasm.CrossSection([roof.polygon]);
    const owned=[...sections,footprint,roofing];
    const keep=s=>(owned.push(s),s);
    const difference=(a,b)=>keep(a.subtract(b)).area()+keep(b.subtract(a)).area();
    const base=plan.plates.find(p=>p.id==='ground');
    try {
      assert.ok(difference(footprint,roofing)<1e-5,'The uncarved roof covers the complete floor perimeter');
      let expected=footprint, carved=roofing;
      for(const [run,sign] of [['rising',1],['descending',-1]]){
        const cut=plan.voids.find(v=>v.id==='cascade-roof-cut-'+run);
        assert.ok(cut.cut);
        assert.deepEqual(cut.roles,['roof']); assert.deepEqual(cut.plateIds,[roof.id]);
        assert.deepEqual(cut.guideIndices.map(i=>outerCornerTip(plan.slots[i])),cut.polygon);
        const tiers=plan.plates.filter(p=>p.role==='working' && sign*(p.zTop-base.zTop)>0);
        const projected=keep(wasm.CrossSection.union(tiers.map(p=>keep(new wasm.CrossSection([p.polygon])))));
        const outline=keep(new wasm.CrossSection([cut.polygon]));
        assert.ok(difference(projected,outline)<1e-5,run+' cut follows the finished tier footprints');
        expected=keep(expected.subtract(projected)); carved=keep(carved.subtract(outline));
      }
      assert.ok(expected.area()>0 && difference(expected,carved)<1e-5);
      if(solid){
        // A roof and its supporting wall can now share one tall triangle.
        const roofBand=solid.trimByPlane([0,0,1],roof.zTop-roof.thickness);
        try {checkRoofSides(roof,plan.voids.filter(v=>v.plateIds?.includes(roof.id)),roofBand);}
        finally {roofBand.delete();}
        const walls=plan.plates.filter(p=>p.cascadeEdgeWall?.upperReceiver==='roof');
        assert.ok(walls.length>0);
        const supports=keep(wasm.CrossSection.union(walls.map(p=>keep(new wasm.CrossSection([p.polygon])))));
        const aboveTiers=keep(solid.slice(roof.zTop-roof.thickness-.01));
        assert.ok(difference(supports,aboveTiers)<1e-5,'Only the roof-connected wall spans reach the underside');
        assert.ok(keep(supports.subtract(carved)).area()<1e-5,'Raised walls fit beneath solid roof and leave terrace openings clear');
      }
      if(solid) for(const fraction of [.01,.5,.99]){
        const slice=keep(solid.slice(roof.zTop-fraction*roof.thickness));
        assert.ok(difference(expected,slice)<1e-5,'The solid is open through the full roof depth above both runs');
      }
    }finally {for(const section of owned) section.delete();}
  }
  function baseShare(plan){
    const base=area(plan.plates.find(p=>p.role==='ground').polygon);
    return base/(base+tierGuides(plan).reduce((sum,p)=>sum+area(p),0));
  }
  function betterAllocation(a,b){
    const excess=p=>Math.max(0,baseShare(p)-0.40);
    return near(excess(a),excess(b)) ? a.cascadeFit.coverage>b.cascadeFit.coverage+1e-6 : excess(a)<excess(b);
  }
  const staggerOrder=new Set();
  {
    const study=make({...open,undulatingCutSeed:1008417147,cascadeBaseAngle:'auto',cascadeMinimumGap:4,
      undulatingPositiveTiers:2,undulatingNegativeTiers:2});
    const owned=[];
    try {
      const assembly=buildOfficeWorkspace(wasm,study.officePlan,s=>(owned.push(s),s)).combined;
      checkRoof(study.officePlan,assembly);
      checkWallCoverage(study.officePlan,assembly,-open.height/2);
    } finally {for(const s of new Set(owned)) s.delete();}
  }
  const flushBearings=new Set();
  for (const angle of cascadeBaseAngles) for (const seed of [0,1,2,3,19,1308897451])
    for (const [width,depth,height,spacing] of [
      [40,60,20,2],[60,40,40,4],[40,60,60,6],[60,60,40,4],[60,40,60,2],[60,60,20,2]
    ]) {
    const field={width,depth,height,undulatingPlateOffset:spacing,cascadeBaseAngle:angle,undulatingCutSeed:seed};
    const a=make(field), plan=a.officePlan;
    assert.ok(a.supported,JSON.stringify(plan.checks.filter(c=>c.status!=='pass')));
    assert.equal(plan.cascadeBaseAngle,angle);
    const base=plan.plates.find(p=>p.role==='ground'), steps=plan.plates.filter(p=>p.role==='working');
    const [lowerBack,rising,,lowerFork,upperFork,,descending,upperBack]=base.polygon;
    const vs=a.placements.filter(p=>p.letter==='V');
    assert.deepEqual(vs.map(p=>p.cascadeRunGuide?.run),['rising','descending']);
    assert.ok(vs.every(p=>p.rx===0 && p.ry===0 && near(p.z,base.zTop-base.thickness/2)));
    assert.ok(a.placements.filter(p=>!p.cascadeRunGuide).every(p=>p.letter==='L'));
    const endWidth=distance(lowerBack,upperBack);
    assert.equal(base.polygon.length,8);
    assert.deepEqual(base.polygon,plan.slots.filter(s=>s.undulatingPlateRole==='ground').map(outerCornerTip));
    assert.ok(endWidth>0 && near(endWidth,plan.cascadeBaseEndWidth));
    assert.ok(distance(lowerFork,upperFork)>0.01 && near(distance(lowerFork,upperFork),plan.cascadeFit.gap));
    assert.ok(endWidth>=10-1e-7 && near(plan.rotation/15,Math.round(plan.rotation/15)));
    const share=baseShare(plan);
    assert.ok(share>=0.25-1e-7 && share<=0.85+1e-7);
    assert.equal(plan.checks.find(c=>c.label==='Base plate retained area').detail.includes('smallest connector share found'),share>0.40+1e-7);
    const guides=tierGuides(plan);
    // On fresh designs the arm foot is the first outside corner. Every shared edge
    // advances on that same physical V arm before the Ls are copied to tier height.
    for(const v of plan.slots.filter(s=>s.cascadeRunGuide)){
      const rising=v.cascadeRunGuide.run==='rising';
      const rail=runFromV(v,endWidth,0);
      const runGroups=guides.filter((_,i)=>(steps[i].zTop>base.zTop)===rising);
      const last=runGroups.at(-1)[rising?1:2], reach=distance(rail.start,last);
      for(const [i,corners] of runGroups.entries()){
        const [a,d]=rail.section(reach*i/runGroups.length);
        const [b,c]=rail.section(reach*(i+1)/runGroups.length);
        [a,b,c,d].forEach((p,j)=>assert.ok(distance(p,corners[j])<1e-7,'Each tier L follows its V arm and platform width'));
      }
    }
    const extensionLs=plan.slots.filter(s=>s.cascadeExtension);
    assert.ok(extensionLs.length>0);
    for(const [id,loop] of Object.entries(plan.cascadeExtensionLoops)){
      const plate=plan.plates.find(p=>p.id===id);
      assert.deepEqual(loop.map(index=>outerCornerTip(plan.slots[index])),plate.polygon);
      assert.ok(loop.every(index=>plan.slots[index].prefer==='L' && near(plan.slots[index].z,plate.zTop-plate.thickness/2)));
    }
    for(const s of extensionLs){
      const tip=outerCornerTip(s);
      assert.ok(distance(tip,s.cascadeExtension.contact)<1e-7);
      if(!s.cascadeExtension.key.includes('/return/'))
        assert.ok(Math.abs(Math.abs(tip[0])-width/2)<.00011 || Math.abs(Math.abs(tip[1])-depth/2)<.00011);
    }
    const heading=plan.cascadeHeadings.positive;
    const hx=width/2-GUIDE_CLEARANCE, hy=depth/2-GUIDE_CLEARANCE;
    const floorLimit=[[-hx,-hy],[hx,-hy],[hx,hy],[-hx,hy]];
    if(heading%90===0){
      const axis=heading%180===0?1:0;
      const boundary={0:-depth/2,90:width/2,180:depth/2,270:-width/2}[heading];
      for(const corner of floorLimit) if(corner[axis]*boundary>0) corner[axis]=boundary;
      for(const [i,p] of steps.entries()){
        if(p.zTop<=base.zTop)continue;
        for(const poly of [p.polygon,guides[i]]){
          assert.ok(poly.slice(0,2).every(q=>near(q[axis],boundary)),'Both ends of every positive outer rail lie on the physical field line');
          assert.ok(near(Math.abs(poly.at(-1)[axis]-boundary),endWidth),'Alignment preserves the full width');
        }
      }
      flushBearings.add(heading);
    }
    const coverage=100*(area(base.polygon)+guides.reduce((sum,p)=>sum+area(p),0))/(width*depth);
    assert.ok(near(coverage,plan.cascadeFit.coverage));
    const extensions=plan.plates.filter(p=>p.role==='ground' && p!==base);
    checkRoof(plan);
    const edgeWalls=plan.plates.filter(p=>p.cascadeEdgeWall);
    const fieldFloor=-height/2;
    for(const w of edgeWalls){
      const {receiver,guides,datum}=w.cascadeEdgeWall;
      const host=plan.plates.find(p=>p.id===receiver);
      assert.equal(guides.length,4);
      assert.ok(guides.every(i=>plan.slots[i].prefer==='L' && plan.slots[i].undulatingPlateRole==='wall'));
      const box=letterBounds(), rad=Math.PI/180;
      for(const i of guides){
        const s=a.placements[i], euler=new Euler(s.rx*rad,s.ry*rad,s.rz*rad);
        for(const x of [box.min.x,box.max.x]) for(const y of [box.min.y,box.max.y]) for(const z of [box.min.z,box.max.z]){
          const v=new Vector3(x*s.scale,y*s.scale,z*s.scale*s.scaleZ).applyEuler(euler);
          assert.ok(Math.abs(v.x+s.x)<=width/2+1e-6 && Math.abs(v.y+s.y)<=depth/2+1e-6 && v.z+s.z>=fieldFloor-1e-6,
            'A beveled wall return must fit the entire guide within the field');
        }
      }
      const lower=steps.find(p=>p.id===w.cascadeEdgeWall.lowerReceiver);
      const exposed=cascadedFloorEdges(plan.plates.filter(p=>['ground','working'].includes(p.role))).some(e=>{
        if(e.plate!==host)return false;
        const mid=[(e.a[0]+e.b[0])/2,(e.a[1]+e.b[1])/2];
        return insideCascadeFace(mid,w.polygon,true);
      });
      assert.equal(datum,lower?'terrace':host.zTop>base.zTop&&!exposed?'base':'field-floor');
      assert.equal(w.cascadeEdgeWall.floorReturn,undefined,'The complete wall must come from the upright guides');
      if(lower){
        const face=w.cascadeEdgeWall.pocketGuides;
        assert.equal(new Set([...guides,...face]).size,8);
        for(const [corner,i] of face.entries()){
          const ref=plan.slots[i].cascadeWallGuide;
          assert.equal(ref.face,'pocket');
          assert.equal(ref.corner,corner);
          assert.ok(near(ref.tip[2],plan.slots[guides[corner]].cascadeWallGuide.tip[2]));
          assert.ok(distance(ref.tip,plan.slots[guides[corner]].cascadeWallGuide.tip)>1e-7);
        }
      }
      assert.ok(near(w.zTop-w.thickness,lower?.zTop??(datum==='base'?base.zTop:fieldFloor)));
      const meetsRoof=host===base && datum==='field-floor';
      assert.equal(w.cascadeEdgeWall.upperReceiver,meetsRoof?'roof':undefined);
      const upper=meetsRoof?plan.plates.find(p=>p.role==='roof'):host;
      assert.ok(near(w.zTop,upper.zTop-upper.thickness/2));
      assert.ok(guides.slice(2).every(i=>Math.abs(plan.slots[i].cascadeWallGuide.tip[2]-w.zTop)<GUIDE_CLEARANCE+1e-7));
      assert.ok(host.zTop-host.thickness>fieldFloor+1e-7 && area(w.polygon)>0);
      const sections=(host===base?plan.plates.filter(p=>p.role==='ground'):[host]).map(p=>new wasm.CrossSection([p.polygon]));
      const hostSection=wasm.CrossSection.union(sections), panel=new wasm.CrossSection([w.polygon]), outside=panel.subtract(hostSection);
      try {assert.ok(outside.area()<1e-5,'Edge wall thickness stays under its receiving slab');}
      finally {for(const s of [...sections,hostSection,panel,outside]) s.delete();}
    }
    for(const p of steps){
      const count=edgeWalls.filter(w=>w.cascadeEdgeWall.receiver===p.id).length;
      const terminal=p===steps.at(-1)||p.zTop===Math.max(...steps.map(s=>s.zTop));
      assert.equal(count,near(p.zTop-p.thickness,fieldFloor)?0:terminal?p.polygon.length-1:2);
    }
    assert.ok(edgeWalls.some(w=>w.cascadeEdgeWall.receiver===base.id),'Exposed level edges reach the field floor');
    const infill=extensions.find(p=>p.id==='cascade-fork-infill');
    assert.ok(infill && extensions.every(p=>p.zTop===base.zTop && p.thickness===base.thickness));
    const extra=extensions.reduce((sum,p)=>sum+area(p.polygon),0);
    const rear=extensions.find(p=>p.id==='cascade-rear-extension');
    const countedExtra=extra-(rear?area(rear.polygon):0);
    const endArea=steps.reduce((sum,p,i)=>sum+area(p.polygon)-area(guides[i]),0);
    assert.ok(countedExtra>0 && near(plan.cascadeFit.extensionArea,countedExtra));
    assert.ok(near(plan.cascadeFit.terminalExtensionArea,endArea));
    assert.ok(near(plan.cascadeFit.totalCoverage,coverage+100*(countedExtra+endArea)/(width*depth)));
    assert.ok(extensions.every(p=>p.polygon.every(([x,y])=>Math.abs(x)<=width/2+1e-8 && Math.abs(y)<=depth/2+1e-8)));
    const pad=new wasm.CrossSection(extensions.map(p=>p.polygon));
    const pastField=(a,b)=>{
      const scale=2*Math.hypot(width,depth)/distance(a,b);
      return [a[0]+(b[0]-a[0])*scale,a[1]+(b[1]-a[1])*scale];
    };
    const reach=new wasm.CrossSection([[lowerFork,pastField(lowerFork,base.polygon[2]),pastField(upperFork,base.polygon[5]),upperFork]]);
    const fieldOutline=new wasm.CrossSection([floorLimit]);
    const expected=reach.intersect(fieldOutline), actual=new wasm.CrossSection([infill.polygon]);
    const missing=expected.subtract(actual), excess=actual.subtract(expected);
    try {
      assert.ok(missing.area()+excess.area()<1e-5,'The flush infill closes the whole opening to both run edges and the field perimeter');
      assert.ok(Math.abs(pad.area()-extra)<1e-5,'Any exterior landing occupies a separate area');
      function outsideEdge(a,b){
        const across=[b[1]-a[1],a[0]-b[0]];
        const sweep=p=>pastField(p,[p[0]+across[0],p[1]+across[1]]);
        const first=pastField(b,a),last=pastField(a,b);
        return new wasm.CrossSection([[first,sweep(first),sweep(last),last]]);
      }
      const behind=outsideEdge(upperBack,lowerBack), builtRear=behind.intersect(pad);
      let expectedRear=behind.intersect(fieldOutline);
      const landing=extensions.find(p=>p.id==='cascade-workspace-extension');
      for(const [a,b] of [[lowerBack,rising],[descending,upperBack]]){
        const sideOf=p=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
        if(landing?.polygon.some(p=>sideOf(p)<-1e-7)) continue;
        const outside=outsideEdge(a,b), trimmed=expectedRear.subtract(outside);
        outside.delete();expectedRear.delete();expectedRear=trimmed;
      }
      const missingRear=expectedRear.subtract(builtRear), overhang=builtRear.subtract(expectedRear);
      try {
        assert.ok(missingRear.area()+overhang.area()<1e-5,'The rear corner closes to its adjoining edges without an overhang');
        assert.ok(near(expectedRear.area(),rear?area(rear.polygon):0),'Only the corner join contributes that area');
      } finally {for(const s of [missingRear,overhang,builtRear,expectedRear,behind])s.delete();}
      for(const p of [base,...steps]){
        const section=new wasm.CrossSection([p.polygon]), overlap=pad.intersect(section);
        try {assert.ok(overlap.area()<1e-5,'Extra workspace occupies unused floor area');}
        finally {overlap.delete();section.delete();}
      }
    } finally {for (const section of [missing,excess,actual,expected,fieldOutline,reach,pad]) section.delete();}
    const floorCorners=[...base.polygon,...guides.flat()];
    const span=axis=>Math.max(...floorCorners.map(p=>p[axis]))-Math.min(...floorCorners.map(p=>p[axis]));
    assert.ok(Math.min(width-span(0),depth-span(1))<0.001,'Auto fills at least one field dimension');
    assert.ok([base,...steps].every(p=>p.polygon.every(([x,y])=>Math.abs(x)<=width/2+1e-8 && Math.abs(y)<=depth/2+1e-8)));
    const transverse=[(upperBack[0]-lowerBack[0])/endWidth,(upperBack[1]-lowerBack[1])/endWidth];
    const project=([x,y])=>x*transverse[0]+y*transverse[1];
    const extremum=(sign,fn)=>fn(...steps.filter(p=>sign*(p.zTop-base.zTop)>0).flatMap(p=>p.polygon.map(project)));
    assert.ok(extremum(-1,Math.min)-extremum(1,Math.max)>=plan.cascadeFit.gap-1e-6,'Separated finished runs');
    const startA=distance(lowerBack,rising), startB=distance(upperBack,descending);
    const dot=(rising[0]-lowerBack[0])*(descending[0]-upperBack[0])+(rising[1]-lowerBack[1])*(descending[1]-upperBack[1]);
    assert.ok(near(Math.acos(dot/(startA*startB))*180/Math.PI,angle),'Finished angle between the outer sides');
    assert.ok(Math.abs(startA-startB)>0.01);
    staggerOrder.add(Math.sign(startA-startB));
    assert.ok(plan.plates.every(p=>p.role!=='column') && plan.slots.every(s=>s.undulatingPlateRole!=='column'));
    for (const sign of [1,-1]){
      const run=steps.filter(p=>sign*(p.zTop-base.zTop)>0);
      assert.ok(run.length>=1);
      let prev=base;
      const outer=sign===1?rising:descending;
      const back=sign===1?lowerBack:upperBack;
      for(const p of run){
        assert.ok(near(p.zTop-prev.zTop,sign*spacing));
        const [a,b,c,d]=guides[steps.indexOf(p)];
        assert.ok(near(distance(a,d),endWidth) && near(distance(b,c),endWidth),'Each finished tier matches the base end');
        assert.ok(distance(a,b)>=10-1e-7 && distance(d,c)>=10-1e-7,'10 ft minimum tier length');
        const dx=b[0]-a[0], dy=b[1]-a[1];
        const ex=outer[0]-back[0], ey=outer[1]-back[1];
        assert.ok(near(dx*ey-dy*ex,0) && dx*ex+dy*ey>0,'Steps follow the wedge side away from the tip');
        assert.ok(prev.polygon.some((v,i)=> {
          const next=prev.polygon[(i+1)%prev.polygon.length];
          return distance(v,a)<1e-6 && distance(next,d)<1e-6;
        }),'Full shared seam');
        if(p===run.at(-1)){
          const limit=floorLimit;
          const onBoundary=p=>[0,1].some(axis=>near(p[axis],limit[0][axis])||near(p[axis],limit[2][axis]));
          assert.ok(p.polygon.slice(1,-1).every(onBoundary),'Both free end corners lie on the field perimeter');
          const strip=new wasm.CrossSection([[a,pastField(a,b),pastField(d,c),d]]);
          const fieldOutlineForTier=new wasm.CrossSection([limit]), full=strip.intersect(fieldOutlineForTier);
          const built=new wasm.CrossSection([p.polygon]), missed=full.subtract(built), beyond=built.subtract(full);
          try {assert.ok(missed.area()+beyond.area()<1e-5,'The entire terminal strip is filled within its two rails');}
          finally {for(const s of [beyond,missed,built,full,fieldOutlineForTier,strip])s.delete();}
        }else assert.deepEqual(p.polygon,[a,b,c,d],'Every intermediate tier retains its guide footprint');
        prev=p;
      }
    }
    if(seed===19){
      assert.deepEqual(make({...field,undulatingColumnGridSpacing:20,undulatingColumnSize:3},a.placements).officePlan,plan);
      const owned=[];
      try{
        const mesh=buildOfficeWorkspace(wasm,plan,s=>(owned.push(s),s));
        assert.equal(mesh.combined.status(),'NoError');
        checkRoof(plan,mesh.combined);
        checkWallCoverage(plan,mesh.combined,fieldFloor);
        const withoutEdgeWalls=plan.plates.filter(p=>!p.cascadeEdgeWall);
        const previous=buildOfficeWorkspace(wasm,{...plan,plates:withoutEdgeWalls},s=>(owned.push(s),s));
        assert.ok(mesh.combined.volume()>previous.combined.volume());
        const original=buildOfficeWorkspace(wasm,{...plan,plates:withoutEdgeWalls.filter(p=>!extensions.includes(p))},s=>(owned.push(s),s));
        assert.ok(Math.abs(previous.combined.volume()-original.combined.volume()-extra*base.thickness)<1e-4,'The solid gains exactly the level extension');
        const parts=mesh.combined.decompose();parts.forEach(s=>owned.push(s));
        assert.equal(parts.length,1,'Exterior walls join the stepped floor and carved roof into one solid');
      }finally{for(const s of new Set(owned))s.delete()}
      solidCount++;
    }
    layouts++;
  }
  assert.equal(staggerOrder.size,2,'Either run can start closer');
  assert.equal(flushBearings.size,4,'Parallel rising plates align on all four field sides');
  {
    const field={...open,cascadeBaseAngle:75,undulatingPositiveTiers:2,undulatingNegativeTiers:2,undulatingCutSeed:209453600};
    const study=make(field);
    checkRoof(study.officePlan);
    for(const dy of [-.2,.2]){
      const edited=make(field,study.placements.map(s=>s.cascadeCorner?.key==='base:fork-rising'?{...s,y:s.y+dy}:s));
      checkRoof(edited.officePlan);
    }
  }
  assert.deepEqual(make(open).officePlan,make({...open,cascadeBaseAngle:'auto'}).officePlan);
  {
    const field={width:60,depth:60,height:60,undulatingCutSeed:0,cascadeBaseAngle:45,cascadeMinimumGap:4,undulatingPlateOffset:2};
    const {placements,officePlan}=make(field);
    const strip=p=>{const old={...p};delete old.cascadeGuideReference;return old;};
    const legacy=identifySavedCascadeCorners(placements.map(strip).reverse(),officePlan);
    for(const saved of [placements,legacy]){
      for(const run of ['rising','descending']){
        const key=run+':0/1', v=saved.find(p=>p.cascadeRunGuide?.run===run);
        const radians=saved.find(p=>p.cascadeCorner?.key===key).cascadeCorner.heading*Math.PI/180;
        const move=(p,d)=>({...p,x:p.x+d*Math.cos(radians),y:p.y+d*Math.sin(radians)});
        const moved=make(field,saved.map(p=>p===v?move(p,-.25):p));
        const both=make(field,saved.map(p=>p===v||p.cascadeCorner?.key===key?move(p,-.25):p));
        assert.ok(both.supported);
        assert.deepEqual(both.officePlan,moved.officePlan);
        if(run==='rising'){
          for(const settings of [{cascadePlatformWidth:12},{cascadeMinimumGap:6},{cascadeBaseAngle:60}]){
            const next={...field,...settings},fresh=make(next),restored=make(next,moved.placements);
            assert.ok(restored.supported);
            const arm=s=>runFromV(s.placements.find(p=>p.cascadeRunGuide?.run===run),0,0);
            const a=arm(fresh),b=arm(restored);
            assert.ok(distance(b.start,[a.start[0]-.25*a.direction[0],a.start[1]-.25*a.direction[1]])<1e-7);
            assert.deepEqual(make(next,restored.placements).officePlan,restored.officePlan);
            const combined=make(next,saved.map(p=>p===v||p.cascadeCorner?.key===key?move(p,-.25):p));
            assert.deepEqual(combined.officePlan,restored.officePlan);
          }
        }
        const tier=saved.find(p=>p.cascadeCorner?.key.startsWith(run+':') && p.cascadeCorner.key!==key);
        const moveTogether=d=>saved.map(p=>p===v?move(p,-.25):p===tier?move(p,d):p);
        assert.deepEqual(make(field,moveTogether(-.25).reverse()).officePlan,moved.officePlan);
        const additional=make(field,moveTogether(-.375));
        const originalTip=moved.placements.find(p=>p.cascadeCorner?.key===tier.cascadeCorner.key).cascadeCorner.tip;
        const editedTip=additional.placements.find(p=>p.cascadeCorner?.key===tier.cascadeCorner.key).cascadeCorner.tip;
        assert.ok(near(distance(originalTip,editedTip),.125));
        assert.deepEqual(make(field,additional.placements).officePlan,additional.officePlan);
        const index=run==='rising'?1:6;
        assert.ok(near(distance(both.officePlan.plates[0].polygon[index],officePlan.plates[0].polygon[index]),.25));
        assert.deepEqual(make(field,JSON.parse(JSON.stringify(both.placements))).officePlan,both.officePlan);
        assert.throws(()=>make(field,saved.map(p=>p===v?move(p,-.25):p.cascadeCorner?.key===key?move(p,-.5):p)),/conflicting positions.*landing/);
      }
      for(const [pick,axis,error] of [
        [p=>p.undulatingPlateRole==='roof','x',/roof Ls follow/],
        [p=>p.undulatingPlateRole==='wall'&&!p.cascadeWallGuide,'x',/step-wall Ls follow/],
        [p=>p.cascadeRunGuide,'z',/V elevation follows/],
        [p=>p.cascadeRunGuide,'scaleZ',/V depth follows/],
        [p=>p.undulatingPlateRole==='offset','z',/plate L elevation follows/],
        [p=>p.cascadeExtension,'z',/extension L must meet/],
      ]){
        const selected=saved.find(pick);
        assert.ok(selected);
        assert.throws(()=>make(field,saved.map(p=>p===selected?{...p,[axis]:p[axis]+1}:p)),error);
      }
    }
    const compact={...field,width:20,depth:20,height:40,cascadeBaseAngle:'auto'};
    const small=make(compact).placements;
    for(const v of small.filter(p=>p.cascadeRunGuide)){
      const {run,layout,seed}=v.cascadeRunGuide,foot=runFromV(v,0,0).start;
      const resize=factor=>{
        const pose=placeRunV({run,foot,rz:v.rz},v.scale*factor,v.z,layout,seed);
        return small.map(p=>p===v?{...p,x:pose.x,y:pose.y,scale:pose.scale}:p);
      };
      assert.ok(make(compact,resize(1.25)).supported);
      assert.throws(()=>make(compact,resize(4)),new RegExp(run+' V extends outside the selected field'));
    }
  }
  {
    const field={width:60,depth:60,height:60,undulatingCutSeed:0,undulatingPlateOffset:2,cascadeMinimumGap:4,cascadeBaseAngle:'auto'};
    const fresh=make(field);
    const index=fresh.placements.findIndex(p=>p.cascadeCorner?.key==='rising:0/1');
    const angle=fresh.placements[index].cascadeCorner.heading*Math.PI/180;
    const rising=tierGuides(fresh.officePlan).slice(0,2);
    const delta=rising.reduce((sum,corners)=>sum+distance(corners[0],corners[1]),0)-30.06;
    const moved=fresh.placements.map((p,i)=>i===index ? {...p,x:p.x+delta*Math.cos(angle),y:p.y+delta*Math.sin(angle)}:p);
    const edited=make(field,moved), restored=make(field,JSON.parse(JSON.stringify(edited.placements)));
    const tierEvidence=p=>p.checks.find(c=>c.label==='Occupied plate tiers').detail;
    assert.match(tierEvidence(fresh.officePlan),/2 rising \(Auto\) and 2 descending \(Auto\)/);
    for(const study of [edited,restored]){
      assert.ok(study.supported);
      assert.match(tierEvidence(study.officePlan),/3 rising \(Auto\) and 2 descending \(Auto\).*30\.06 and 26\.78 ft/);
      const tiers=tierGuides(study.officePlan);
      for(const corners of tiers.slice(0,3)) assert.ok(near(distance(corners[0],corners[1]),10.02));
      assert.deepEqual(tiers.slice(3),tierGuides(fresh.officePlan).slice(2));
    }
    const held=make({...field,undulatingPositiveTiers:2},moved);
    assert.ok(held.supported);
    assert.match(tierEvidence(held.officePlan),/2 rising \(manual\) and 3 descending \(Auto\)/);
    const oblique={...field,cascadeBaseAngle:45}, centered=make(oblique);
    const placement=p=>p.checks.find(c=>c.label==='Rising edge placement').detail;
    assert.match(placement(centered.officePlan),/centered placement/);
    const shifted=make(oblique,centered.placements.map(p=>p.cascadeRunGuide?{...p,y:p.y+1}:p));
    assert.ok(shifted.supported);
    assert.match(placement(shifted.officePlan),/X 0\.00 ft, Y 1\.00 ft before extensions/);
    assert.deepEqual(make(oblique,shifted.placements).officePlan,shifted.officePlan);

    const {cascadedTierCaption}=require('../src/components/presentation/ruleIllustrations.ts');
    const compact={...field,width:20,depth:20}, first=make(compact);
    for(const plan of [first.officePlan,make(compact,first.placements).officePlan,fresh.officePlan]){
      assert.deepEqual(cascadedTierCaption(plan),[plan.cascadeBaseEndWidth.toFixed(2)+' ft wide · '+plan.cascadeFit.shortestTier.toFixed(2)+' ft min length','Copy four L tips to each tier.']);
    }
    const panelField={...field,depth:40,height:40,undulatingPlateOffset:4}, original=make(panelField);
    const wall=original.officePlan.plates.find(p=>p.id==='cascade-edge-wall-2');
    const end=wall.cascadeEdgeWall.guides[0], heading=original.placements[end].cascadeWallGuide.heading*Math.PI/180;
    const extended=make(panelField,original.placements.map((p,i)=>i===end?{...p,x:p.x-.1*Math.cos(heading),y:p.y-.1*Math.sin(heading)}:p));
    assert.ok(extended.supported,'An edited wall that still covers its full plate edge passes');
    assert.equal(extended.officePlan.checks.find(c=>c.label==='Wall edge coverage').status,'pass');
    const shortened=original.officePlan.plates.find(p=>p.id==='cascade-edge-wall-1');
    const start=shortened.cascadeEdgeWall.guides[0], angle2=original.placements[start].cascadeWallGuide.heading*Math.PI/180;
    const gap=make(panelField,original.placements.map((p,i)=>i===start?{...p,x:p.x+2*Math.cos(angle2),y:p.y+2*Math.sin(angle2)}:p));
    assert.equal(gap.supported,false);
    assert.match(gap.officePlan.checks.find(c=>c.label==='Wall edge coverage').detail,/cascade-edge-wall-1 leaves 2 ft of its plate edge uncovered/);
  }
  {
    const field={width:40,depth:40,height:40,undulatingCutSeed:19,undulatingPlateOffset:4,cascadeMinimumGap:4,cascadeBaseAngle:30};
    const {officePlan:plan,placements}=make(field);
    assert.equal(plan.cascadeBaseAngle,30);
    const landingIndex=placements.findIndex(p=>p.cascadeCorner?.key==='descending:0/1');
    const landingDirection=placements[landingIndex].cascadeCorner.heading*Math.PI/180;
    const length=distance(plan.plates[0].polygon[4],plan.plates[0].polygon[5]);
    const landingAt=feet=>placements.map((p,i)=>i===landingIndex?
      {...p,x:p.x+(feet-length)*Math.cos(landingDirection),y:p.y+(feet-length)*Math.sin(landingDirection)}:p);
    assert.throws(()=>make(field,landingAt(.5)),/0.50 ft.*at least 1.5 ft/);
    assert.ok(make(field,landingAt(1.5)).supported);
    const oblique={...field,depth:60,cascadeBaseAngle:'auto'};
    const rear=make(oblique);
    const rearIndex=rear.placements.findIndex(p=>p.cascadeCorner?.key==='base:back-rising');
    assert.ok(rearIndex>=0);
    const resized=make(oblique,rear.placements.map((p,i)=>i===rearIndex?{...p,x:p.x-.125}:p));
    const check=label=>resized.officePlan.checks.find(c=>c.label===label);
    assert.equal(check('Base angle').status,'pass');
    assert.match(check('Base angle').detail,/60\.0°/);
    assert.equal(check('Main slab').status,'fail');
    assert.match(check('Main slab').detail,/13\.532.*13\.499/);
    const {architecturalGeneration:report}=workspaceDualReports(plan);
    const areaEvidence=report.rules.find(rule=>rule.id==='AG-05').evidence;
    for(const value of ['70.04%','43.91%','99.22%']) assert.ok(areaEvidence.some(line=>line.includes(value)));
    const withoutCut={...plan,checks:plan.checks.filter(c=>c.label!=='Roof run cuts')};
    const incomplete=workspaceDualReports(withoutCut);
    assert.equal(incomplete.architecturalGeneration.rules[0].status,'unverified');
    assert.equal(incomplete.letterArrangement.rules[2].status,'unverified');
    const missingAndFailed={...withoutCut,checks:withoutCut.checks.map(c=>c.label==='Field envelope'?{...c,status:'fail'}:c)};
    assert.equal(workspaceDualReports(missingAndFailed).architecturalGeneration.rules[0].status,'fail');

    const measureSizes=slots=>cascadeGuideSizeFailures(slots,plan.plates,plan.voids,plan.undulatingCutGuideGroups,
      plan.undulatingOffsetGuideGroups,plan.cascadeExtensionLoops,undulatingDimensions(field.undulatingDimensions));
    assert.deepEqual(measureSizes(plan.slots),[]);
    for(const role of ['ground','cut','offset','extension','roof','wall']){
      const index=plan.slots.findIndex(s=>s.undulatingPlateRole===role);
      assert.ok(index>=0,role);
      const oversized=plan.slots.map((s,i)=>i===index?{...s,scale:10*s.scale}:s);
      assert.ok(measureSizes(oversized).includes(index),role+' must reject an oversized guide');
    }
    // The comparator receives the complete set of plate-L seats, independently of the built panels.
    const walls=plan.plates.filter(p=>p.role==='wall');
    const seats=walls.map(p=>{const e=p.cascadeEdgeWall;return {id:p.id,edge:p.polygon.slice(0,2),polygon:p.polygon,top:p.zTop,bottom:p.zTop-p.thickness,
      receivers:e?[e.receiver,e.datum,e.lowerReceiver,e.upperReceiver]:p.undulatingWall.receivers};});
    assert.deepEqual(cascadeWallRules.comparePanels(walls,seats),[]);
    for(const panel of [walls.find(p=>p.undulatingWall),walls.find(p=>p.cascadeEdgeWall?.upperReceiver),
      walls.find(p=>p.cascadeEdgeWall?.lowerReceiver)]){
      assert.ok(panel);
      assert.deepEqual(cascadeWallRules.comparePanels(walls.filter(p=>p!==panel),seats),[panel.id+' missing']);
      for(const change of [{zTop:panel.zTop-.2},{polygon:panel.polygon.map(([x,y])=>[x+.1,y])}]){
        const changed=walls.map(p=>p===panel?{...p,...change}:p);
        assert.ok(cascadeWallRules.comparePanels(changed,seats).some(f=>f.startsWith(panel.id)));
      }
    }
    assert.deepEqual(cascadeTierAllocation.counts([45,27],10,5),[3,2]);
    assert.deepEqual(cascadeTierAllocation.counts([45,27],10,5,2),[2,2]);
    assert.deepEqual(cascadeTierAllocation.counts([40,40],10,3),[2,1]);
    assert.ok(near(plan.cascadeBaseEndWidth,10) && near(plan.cascadeFit.gap,4));
    assert.ok(plan.cascadeFit.shortestTier>=10 && plan.checks.every(c=>c.status==='pass'));
    const source=identifySavedCascadeCorners(JSON.parse(JSON.stringify(placements)),plan);
    assert.deepEqual(make(field,source).officePlan,plan);
    const owned=[];
    try {
      const solid=buildOfficeWorkspace(wasm,plan,s=>(owned.push(s),s)).combined;
      assert.equal(solid.status(),'NoError');
      checkRoof(plan,solid);
      checkWallCoverage(plan,solid,-field.height/2);
      const own=s=>(owned.push(s),s);
      const roof=plan.plates.find(p=>p.role==='roof'), ground=plan.plates.find(p=>p.id==='ground');
      const guideCheck=cuts=>checkCascadeRoofGuides(roof,plan.plates,ground.zTop,plan.slots,cuts);
      assert.equal(guideCheck(plan.voids).status,'pass');
      assert.ok(checkFinishedCascadeRoof(wasm,plan,solid,own).every(c=>c.status==='pass'));
      for(const run of ['rising','descending']){
        const cut=plan.voids.find(v=>v.id==='cascade-roof-cut-'+run);
        const disabled=plan.voids.map(v=>v===cut?{...v,cut:false}:v);
        assert.equal(guideCheck(disabled).status,'fail');
        assert.equal(guideCheck(plan.voids.map(v=>v===cut?{...v,polygon:v.polygon.map(([x,y])=>[x+.25,y])}:v)).status,'fail');
        const blocked=buildOfficeWorkspace(wasm,{...plan,voids:disabled},own).combined;
        const failed=checkFinishedCascadeRoof(wasm,plan,blocked,own).filter(c=>c.status==='fail');
        assert.deepEqual(failed.map(c=>c.label.toLowerCase()),[run+' roof opening']);
      }
      const shortRoof=own(solid.trimByPlane([0,0,-1],-(roof.zTop-roof.thickness/2)));
      assert.equal(checkFinishedCascadeRoof(wasm,plan,shortRoof,own).find(c=>c.label==='Retained roof').status,'fail');
    } finally {for(const s of new Set(owned)) s.delete();}

    // The same seed already had a valid Auto fit before its manual 30° fit was found.
    const auto=make({...field,cascadeBaseAngle:'auto'}).officePlan;
    assert.equal(auto.cascadeBaseAngle,60);
    assert.ok(near(auto.cascadeBaseEndWidth,11.88251298938385));
  }
  for(const seed of [0,3]) for(const height of [20,40,60]){
    const field={width:40,depth:40,height,undulatingCutSeed:seed,undulatingPlateOffset:height===40?4:2,
      cascadeMinimumGap:4,cascadeBaseAngle:30};
    const fresh=make(field), saved=make(field,JSON.parse(JSON.stringify(fresh.placements)));
    assert.deepEqual(saved.officePlan,fresh.officePlan);
    const plan=fresh.officePlan, base=plan.plates.find(p=>p.id==='ground');
    const tiers=plan.plates.filter(p=>p.role==='working');
    assert.equal(tiers.filter(p=>p.zTop>base.zTop).length,1);
    assert.equal(tiers.filter(p=>p.zTop<base.zTop).length,1);
    assert.ok(near(distance(base.polygon[4],base.polygon[5]),1.5));
    assert.ok(plan.cascadeBaseAngle===30 && near(plan.cascadeFit.gap,4) && plan.cascadeFit.shortestTier>=10);
    assert.ok(Object.values(workspaceDualReports(plan)).every(report=>report.overall==='pass'));
  }
  {
    const field={width:40,depth:40,height:40,undulatingCutSeed:0,undulatingPlateOffset:4,cascadeMinimumGap:4,
      cascadeBaseAngle:30,cascadePlatformWidth:10,undulatingDimensions:{wallThickness:1.6}};
    const plan=make(field).officePlan, base=plan.plates.find(p=>p.id==='ground');
    assert.ok(near(plan.cascadeBaseEndWidth,10) && near(distance(base.polygon[4],base.polygon[5]),1.6));
  }
  for(const h of [20,40,60]) for(const offset of [1.5,2,4,6]){
    const field={width:60,depth:60,height:h,undulatingPlateOffset:offset,undulatingPositiveTiers:1,undulatingNegativeTiers:1};
    if(h===20&&offset===6){assert.throws(()=>make(field),/clearance/);continue}
    const p=make(field).officePlan;
    assert.equal(p.plates.filter(s=>s.role==='working').length,2);
    for (const report of Object.values(workspaceDualReports(p))){
      assert.equal(report.rules.length,10);assert.equal(report.overall,'pass');
      assert.equal(report.rulesetVersion,sectionsForTypology(id).find(s=>s.stage===report.stage).rulesetVersion);
    }
  }
  for(const width of [10,12,12.5,15]){
    for(const angle of [30,45,75]){
      const field={...open,width:60,depth:60,cascadePlatformWidth:width,cascadeBaseAngle:angle};
      const a=make(field);
      assert.ok(a.supported);
      assert.ok(near(a.officePlan.cascadeBaseEndWidth,width));
      assert.ok(a.officePlan.cascadeFit.shortestTier>=10-1e-7);
    }
  }
  const study={...open,width:60,depth:60,undulatingPositiveTiers:2,undulatingNegativeTiers:2,undulatingCutSeed:1308897451};
  const automatic=make({...study,cascadeBaseAngle:30}).officePlan;
  assert.ok(near(baseShare(automatic),0.40));
  assert.ok(automatic.cascadeFit.shortestTier>15,'The smaller connector releases length to both runs');
  for(const width of [10,12,12.5,15,17.84,automatic.cascadeBaseEndWidth]){
    const fixed=make({...study,cascadeBaseAngle:30,cascadePlatformWidth:width}).officePlan;
    assert.ok(near(fixed.cascadeBaseEndWidth,width));
    assert.ok(!betterAllocation(fixed,automatic),'Auto selects the best coverage for the preferred split');
    if(width===17.84) assert.ok(baseShare(fixed)>0.40,'This fixed width needs a larger connector');
    if(near(width,automatic.cascadeBaseEndWidth)) assert.ok(near(automatic.cascadeFit.coverage,fixed.cascadeFit.coverage));
    assert.equal(fixed.plates.filter(p=>p.role==='working').length,4);
  }
  for(const width of [0,9.99,null,"12",NaN,Infinity]) assert.throws(()=>make({...open,cascadePlatformWidth:width}),/platform width/);
  for(const [width,depth,seed,expectedWidth,gap=4] of [[20,40,0,5.5],[40,20,19,5.75],[20,60,19,6.75],[60,20,3,6.5],[20,40,0,5.25,4.25]]){
    const field={...open,width,depth,undulatingCutSeed:seed,cascadeMinimumGap:gap};
    const fresh=make(field), plan=fresh.officePlan;
    assert.ok(near(plan.cascadeBaseEndWidth,expectedWidth) && plan.cascadeFit.shortestTier>=10);
    assert.deepEqual(make(field,JSON.parse(JSON.stringify(fresh.placements))).officePlan,plan);
    assert.throws(()=>make({...field,cascadePlatformWidth:10}),/Cascaded platforms do not fit/);
    assert.throws(()=>make({...field,cascadePlatformWidth:expectedWidth}),/platform width of at least 10/);
  }
  {
    // Original fork corner of the seed-0 design that let the rising L leave a 20 × 60 field.
    const field={...open,width:20,depth:60,undulatingCutSeed:0,cascadeBaseAngle:60,cascadeMinimumGap:8};
    const guide={x:10.369256333129973,y:-4.999348706696928,z:-7.625,rx:0,ry:0,rz:-75.00000000000003,
      scale:2.4643840506631634,prefer:'L',undulatingPlateRole:'ground'};
    const turned=fitCascadeCornerL(guide,field,[0,0,0]);
    assert.ok(distance(outerCornerTip(guide),outerCornerTip(turned))<1e-12);
    assert.equal(turned.scale,guide.scale);
    assert.equal(turned.undulatingPlateRole,'ground');
    const request=slot=>({generator:'workspace-ten-rule',workspaceTypology:id,field,
      source:[{...slot,letter:'L',scaleX:1,scaleY:1,scaleZ:1}]});
    const {derive}=require('./source-envelope.cjs');
    assert.throws(()=>derive(request(guide),{lettersOnly:true}),/outside the selected field/);
    assert.equal(derive(request(turned),{lettersOnly:true}).letters.length,1);
    assert.equal(fitCascadeCornerL(turned,field,[0,0,0]),turned);
    assert.throws(()=>make(field),/Auto tried widths down to 5.25 ft/);
  }
  {
    const field={...open,width:20,depth:20,undulatingCutSeed:0,cascadeMinimumGap:4};
    const fresh=make(field), plan=fresh.officePlan;
    assert.ok(near(plan.cascadeBaseEndWidth,5.25) && plan.cascadeFit.shortestTier>=5.25 && plan.cascadeFit.shortestTier<10);
    assert.equal(plan.cascadeBaseAngle,45);
    assert.ok(plan.checks.every(c=>c.status==='pass'));
    assert.deepEqual(make(field,JSON.parse(JSON.stringify(fresh.placements))).officePlan,plan);
    assert.ok(near(make({...field,cascadePlatformWidth:5.25}).officePlan.cascadeBaseEndWidth,5.25));
    assert.throws(()=>make({...field,cascadePlatformWidth:5}),/platform width of at least 5.25/);
    const fixedAngle={...field,cascadeBaseAngle:30};
    for(const [seed,expectedGap] of [[0,0.9],[19,1.5]]) for(const source of [[],fresh.placements]){
      const requested={...fixedAngle,undulatingCutSeed:seed};
      assert.throws(()=>make(requested,source),error=>{
        const match=error.message.match(/tested minimum gap of ([\d.]+) ft/);
        assert.ok(match);
        const gap=Number(match[1]);
        assert.equal(gap,expectedGap);
        assert.ok(make({...requested,cascadeMinimumGap:gap},source).supported);
        return true;
      });
    }
    assert.throws(()=>make({...fixedAngle,cascadePlatformWidth:15}),/Try Auto base angle/);
  }
  assert.throws(()=>make({...open,cascadePlatformWidth:100}),/Cascaded platforms do not fit/);
  for(const angle of [0,22.5,90,-15,180,null,"30"])
    assert.throws(()=>make({...open,cascadeBaseAngle:angle}),/acute Cascaded base angle/);
  const winningAngles=new Set();
  for(const [width,depth,height,seed,gap,platformWidth] of [
    [60,60,20,1511279179,0],[60,60,20,1511279179,2],[60,60,20,1511279179,4],
    [60,60,20,1511279179,6],[40,60,40,3,3.75,12],[40,40,60,12,2]
  ]){
    const field={...study,width,depth,height,undulatingCutSeed:seed,cascadeMinimumGap:gap,cascadePlatformWidth:platformWidth};
    const auto=make({...field,cascadeBaseAngle:'auto'});
    const manual=cascadeBaseAngles.flatMap(angle=>{
      try {return [make({...field,cascadeBaseAngle:angle}).officePlan]}
      catch(e){assert.match(e.message,/Cascaded platforms do not fit/);return []}
    });
    const plan=auto.officePlan;
    const winner=manual.reduce((best,p)=>betterAllocation(p,best)?p:best);
    const selected=manual.find(p=>p.cascadeBaseAngle===plan.cascadeBaseAngle);
    assert.ok(near(Math.max(0,baseShare(plan)-0.40),Math.max(0,baseShare(winner)-0.40)));
    assert.ok(plan.cascadeFit.coverage>=cascadeAutoCoverageRatio*winner.cascadeFit.coverage-1e-7);
    assert.deepEqual(plan.plates,selected.plates);
    assert.deepEqual(plan.slots,selected.slots);
    assert.ok(auto.supported && plan.checks.every(c=>c.status==='pass'));
    assert.ok(plan.cascadeFit.gap>0 && plan.cascadeFit.gap>=gap-1e-7);
    if(seed===1511279179 && gap===4){
      assert.ok(near(baseShare(winner),0.40));
      const base=winner.plates.find(p=>p.role==='ground');
      for(const tier of winner.plates.filter(p=>p.role==='working')){
        assert.ok(distance(tier.polygon[0],tier.polygon[1])>(tier.zTop>base.zTop?12:15));
      }
    }
    assert.deepEqual(make({...field,cascadeBaseAngle:'auto'},auto.placements).officePlan,plan);
    winningAngles.add(plan.cascadeBaseAngle);
  }
  assert.ok(winningAngles.size>1,'Different iterations select different winning angles');
  const rectangularAngles=new Set(), rectangularHalfTurns=new Set();
  for(let i=0;i<32;i++){
    const seed=Math.imul(i+3,2654435761)>>>0;
    const field={...study,width:60,depth:40,cascadeMinimumGap:4,undulatingCutSeed:seed};
    const auto=make(field), p=auto.officePlan;
    assert.ok(auto.supported && p.checks.every(c=>c.status==='pass'));
    rectangularAngles.add(p.cascadeBaseAngle);
    rectangularHalfTurns.add(p.rotation>90 && p.rotation<=270);
    assert.deepEqual(make(field,auto.placements).officePlan,p);
  }
  assert.ok(rectangularAngles.size>1,'Auto can select alternative base angles on the same rectangular field');
  assert.equal(rectangularHalfTurns.size,2,'Rectangular plans can face either way');
  {
    const field={...open,cascadeMinimumGap:4,undulatingPositiveTiers:2,undulatingNegativeTiers:2,undulatingCutSeed:209453600};
    const a=make(field), plan=a.officePlan, guides=a.placements;
    // Exercise the same v3.19 slot-to-source migration used by Regenerate Architecture.
    const untag=guide=>{const old={...guide};delete old.cascadeWallGuide;return old;};
    const oldPlan={...plan,slots:plan.slots.map(untag)};
    const oldSource=guides.map(untag);
    const fromOld=source=>make(field,identifySavedCascadeCorners(source,oldPlan));
    assert.deepEqual(fromOld(oldSource).officePlan,plan);
    const opened=openCascadeSource(oldSource,oldPlan,field.undulatingCutSeed);
    assert.equal(opened.seed,field.undulatingCutSeed);
    assert.equal(openCascadeSource(oldSource,oldPlan,0).seed,0);
    assert.equal(openCascadeSource(oldSource,oldPlan).seed,field.undulatingCutSeed);
    assert.deepEqual(fromOld(oldSource.slice().reverse()).officePlan,plan);
    assert.throws(()=>bindSavedCascadeGuides(opened.guides.slice(1),opened.guides),/count changed/);
    // Before angled runs, original composition letters had no corresponding stations.
    const oldComposition=oldSource.slice(0,3).map(p=>({...p,cascadeCorner:undefined,cascadeGuideReference:undefined}));
    const first=openCascadeSource(oldComposition,{...oldPlan,plates:[]},17);
    const unchanged=bindSavedCascadeGuides([...oldComposition].reverse(),first.guides);
    assert.deepEqual(make({...field,undulatingCutSeed:first.seed},unchanged).officePlan,make({...field,undulatingCutSeed:17}).officePlan);
    const oldEdit=unchanged.map((p,i)=>i===0?{...p,x:p.x+.125}:p);
    assert.throws(()=>make(field,bindSavedCascadeGuides(oldEdit,first.guides)),/legacy.*no matching guide/);
    const panels=plan.plates.filter(p=>p.cascadeEdgeWall);
    const samples=[panels.find(p=>p.cascadeEdgeWall.receiver==='ground'),panels.find(p=>p.cascadeEdgeWall.datum==='base'),
      panels.find(p=>!p.cascadeEdgeWall.upperReceiver && p.zTop>plan.plates[0].zTop && p.cascadeEdgeWall.datum==='field-floor'),
      panels.find(p=>p.zTop<plan.plates[0].zTop && p.cascadeEdgeWall.datum==='field-floor'),
      panels.find(p=>p.cascadeEdgeWall.datum==='terrace')];
    const owned=[], keep=s=>(owned.push(s),s);
    try {
      const original=buildOfficeWorkspace(wasm,plan,keep).combined;
      for(const wall of samples) for(const index of [...wall.cascadeEdgeWall.guides,...(wall.cascadeEdgeWall.pocketGuides??[])]){
        const corner=guides[index].cascadeWallGuide.corner;
        const angle=guides[index].cascadeWallGuide.heading*Math.PI/180;
        const move=(p,d)=>{
          const inward=corner===1?-d/10:0;
          return {...p,x:p.x+d*Math.cos(angle)-inward*Math.sin(angle),y:p.y+d*Math.sin(angle)+inward*Math.cos(angle)};
        };
        const d=corner===0||corner===3?2.5:-2.5;
        const editedSource=oldSource.map((p,i)=>i===index?move(p,d):p);
        const updated=fromOld(editedSource);
        if(index===wall.cascadeEdgeWall.guides[0])
          assert.deepEqual(fromOld(editedSource.slice().reverse()).officePlan,updated.officePlan);
        const edited=updated.officePlan.plates.find(p=>p.id===wall.id);
        const coverage=updated.officePlan.checks.find(c=>c.label==='Wall edge coverage');
        assert.equal(coverage.status,'fail');
        assert.ok(coverage.detail.includes(wall.id) && coverage.detail.includes('uncovered'),coverage.detail);
        assert.equal(updated.supported,false);
        assert.equal(workspaceDualReports(updated.officePlan).architecturalGeneration.rules.find(r=>r.id==='AG-09').status,'fail');
        assert.notDeepEqual(edited.polygon,wall.polygon);
        require('./source-envelope.cjs').derive({generator:'workspace-ten-rule',workspaceTypology:id,workspacePlan:updated.officePlan,field,source:updated.placements},{lettersOnly:true});
        assert.ok(near(edited.zTop,wall.zTop));
        assert.ok(near(edited.zTop-edited.thickness,wall.zTop-wall.thickness));
        assert.deepEqual(updated.officePlan.plates.filter(p=>p.id!==wall.id),plan.plates.filter(p=>p.id!==wall.id));
        assert.deepEqual(updated.officePlan.voids,plan.voids);
        const belongs=p=>p.cascadeWallGuide?.key===guides[index].cascadeWallGuide.key;
        assert.deepEqual(updated.placements.filter(p=>!belongs(p)),guides.filter(p=>!belongs(p)));
        assert.deepEqual(make(field,[...updated.placements].reverse()).officePlan,updated.officePlan);
        const mate=wall.cascadeEdgeWall.guides[3-corner];
        assert.deepEqual(make(field,updated.placements.map((p,i)=>i===mate?move(p,-d):p)).officePlan,plan);
        const solid=buildOfficeWorkspace(wasm,updated.officePlan,keep).combined;
        assert.ok(Math.abs(solid.volume()-original.volume())>1e-4,'The edited wall changes the exported assembly');
      }
    } finally {for(const part of new Set(owned)) part.delete();}
    const [lower,,,upper]=samples[1].cascadeEdgeWall.guides;
    assert.throws(()=>make(field,guides.map((s,i)=>i===lower?{...s,z:s.z+1}:s)),/reference elevation/);
    assert.throws(()=>make(field,guides.map((s,i)=>i===lower||i===upper?{...s,x:s.x+(i===lower?.25:.75)}:s)),/conflicting positions/);
    assert.throws(()=>make(field,guides.filter((_,i)=>i!==lower)),/all four corner Ls/);
    const legacy=guides.filter(s=>!s.cascadeExtension);
    assert.deepEqual(make(field,legacy).officePlan,plan,'Older studies acquire the same perimeter guides on regeneration');
    const boundaryIndex=guides.findIndex(s=>s.cascadeExtension);
    assert.throws(()=>make(field,guides.map((s,j)=>j===boundaryIndex?{...s,x:s.x+.5}:s)),/extension L must meet/);
    assert.deepEqual(make(field,[...guides].reverse()).officePlan,plan,'Boundary guides retain their contact when the source is reordered');
    const shift=(p,dir,d)=>({...p,x:p.x+dir[0]*d,y:p.y+dir[1]*d});
    const translate=(p,dir,d)=>[p[0]+dir[0]*d,p[1]+dir[1]*d];
    for(const [i,role] of ['rising','descending'].entries()){
      const tier=i*2, key=role+':1/2';
      const angle=plan.cascadeHeadings[i===0?'positive':'negative']*Math.PI/180;
      const dir=[Math.cos(angle),Math.sin(angle)], d=.5;
      const editedIndex=plan.undulatingOffsetGuideGroups[tier][1];
      const moved=guides.map((p,j)=>j===editedIndex?shift(p,dir,d):p).reverse();
      const result=make(field,moved), changed=result.officePlan;
      assert.ok(result.supported);
      const before=tierGuides(plan), after=tierGuides(changed);
      for(const [t,c] of [[tier,1],[tier,2],[tier+1,0],[tier+1,3]])
        assert.ok(distance(after[t][c],translate(before[t][c],dir,d))<1e-7,'Both tier faces follow the same edge');
      const wallId='cascade-wall-'+(tier+2);
      const wall=changed.plates.find(p=>p.id===wallId), oldWall=plan.plates.find(p=>p.id===wallId);
      wall.polygon.forEach((v,j)=>assert.ok(distance(v,translate(oldWall.polygon[j],dir,d))<1e-7));
      assert.deepEqual(changed.plates[0],plan.plates[0]);
      assert.deepEqual(after[2-tier],before[2-tier]);
      assert.deepEqual(make(field,result.placements).officePlan,changed,'Saved edge edit survives a second regeneration');
      const again=result.placements.map((p,j)=>j===editedIndex?shift(p,dir,-d):p);
      assert.ok(distance(tierGuides(make(field,again).officePlan)[tier][1],before[tier][1])<1e-7,'An individual copy can move a previously edited edge back');
      const conflicting=guides.map((p,j)=>p.cascadeCorner?.key===key?shift(p,dir,j===editedIndex ? .5 : .25):p);
      assert.throws(()=>make(field,conflicting),/conflicting positions/);
      assert.throws(()=>make(field,guides.map((p,j)=>j===editedIndex?shift(p,dir,5):p)),/at least 10 ft/);
      const respaced=make({...field,undulatingPlateOffset:2.25},result.placements);
      assert.ok(respaced.supported);
      assert.ok(near(Math.abs(respaced.officePlan.plates.find(p=>p.role==='working').zTop-respaced.officePlan.plates[0].zTop),2.25));
      const resized=make({...field,undulatingPositiveTiers:1},result.placements);
      assert.ok(resized.supported && resized.officePlan.undulatingCutGuideGroups.length===3);
      assert.ok(!resized.placements.some(p=>p.cascadeCorner?.key==='rising:1/2'));
      if(role==='rising') assert.ok(resized.officePlan.cascadeGuideWarnings.some(s=>s.includes('rising:1/2')));
      const owned=[];
      try {
        const mesh=buildOfficeWorkspace(wasm,changed,s=>(owned.push(s),s));
        assert.equal(mesh.combined.status(),'NoError');
      } finally {owned.reverse().forEach(s=>s.delete());}
    }
    const fork=guides.findIndex(p=>p.cascadeCorner?.key==='base:fork-rising');
    const dir=[Math.cos(plan.cascadeHeadings.positive*Math.PI/180),Math.sin(plan.cascadeHeadings.positive*Math.PI/180)];
    const baseEdit=make(field,guides.map((p,i)=>i===fork?shift(p,dir,-.125):p));
    assert.ok(baseEdit.supported);
    assert.ok(distance(baseEdit.officePlan.plates[0].polygon[3],translate(plan.plates[0].polygon[3],dir,-.125))<1e-7);
    const landing=guides.findIndex(p=>p.cascadeCorner?.key==='rising:0/1');
    const joined=make(field,guides.map((p,i)=>i===landing?shift(p,dir,-.125):p));
    assert.ok(joined.supported);
    const start=translate(plan.plates[0].polygon[1],dir,-.125);
    assert.ok(distance(joined.officePlan.plates[0].polygon[1],start)<1e-7 && distance(tierGuides(joined.officePlan)[0][0],start)<1e-7);
    assert.ok(distance(tierGuides(make(field,joined.placements).officePlan)[0][0],start)<1e-7);
  }
  {
    const field={...open,cascadeMinimumGap:4,undulatingPositiveTiers:2,undulatingNegativeTiers:2,undulatingCutSeed:2622915982};
    const {placements,officePlan:original}=make(field);
    const heading=original.cascadeHeadings.negative*Math.PI/180;
    const tooShort=placements.map(p=>p.cascadeRunGuide?.run==='descending'?
      {...p,x:p.x-.25*Math.cos(heading),y:p.y-.25*Math.sin(heading)}:p);
    assert.throws(()=>make(field,tooShort),/descending landing.*wall thickness/);
    const shift=[-.10*Math.cos(heading),-.10*Math.sin(heading)];
    const shifted=placements.map(p=>p.cascadeRunGuide?.run==='descending'?{...p,x:p.x+shift[0],y:p.y+shift[1]}:p).reverse();
    const moved=make(field,shifted);
    assert.ok(moved.supported);
    const [before,after]=[original,moved.officePlan].map(plan=>plan.plates[0].polygon);
    assert.ok(distance(before[1],after[1])<1e-7,'The rising run keeps its start');
    assert.ok(distance(after[6],[before[6][0]+shift[0],before[6][1]+shift[1]])<1e-7,'The descending V moves its landing');
    assert.deepEqual(make(field,moved.placements).officePlan,moved.officePlan);
    const turned=make(field,placements.map(p=>p.cascadeRunGuide?{...p,x:-p.x,y:-p.y,rz:p.rz+180}:p));
    const together=placements.map(p=>p.cascadeRunGuide || p.cascadeCorner?.key.startsWith('rising:') || p.cascadeCorner?.key.startsWith('descending:')
      ?{...p,x:-p.x,y:-p.y,rz:p.rz+180}:p);
    assert.deepEqual(make(field,together.reverse()).officePlan,turned.officePlan);
    assert.ok(turned.supported);
    for(const saved of [moved,turned]){
      const smaller={...field,undulatingDimensions:{mainGuideSize:3}};
      const resized=make(smaller,JSON.parse(JSON.stringify(saved.placements)));
      assert.ok(resized.supported);
      for(const run of ['rising','descending']){
        const v=p=>p.officePlan.slots.find(s=>s.cascadeRunGuide?.run===run);
        const old=v(saved), now=v(resized);
        assert.notEqual(old.scale,now.scale);
        assert.equal(now.scale,3);
        assert.equal(now.rz,old.rz);
        assert.ok(distance(runFromV(now,0,0).start,runFromV(old,0,0).start)<1e-10);
      }
      assert.deepEqual(make(smaller,resized.placements).officePlan,resized.officePlan);
    }
    for(const run of ['positive','negative']) assert.equal(turned.officePlan.cascadeHeadings[run],(original.cascadeHeadings[run]+180)%360);
    assert.deepEqual(make({...field,cascadeBaseAngle:75},placements).officePlan,make({...field,cascadeBaseAngle:75}).officePlan);
    assert.throws(()=>make(field,placements.filter(p=>p.cascadeRunGuide?.run!=='rising')),/one rising V and one descending V/);
  }
  {
    const field={width:60,depth:60,height:40,cascadeBaseAngle:'auto',cascadeMinimumGap:4,undulatingPlateOffset:2,undulatingCutSeed:19};
    const fresh=make(field);
    const moveFork=(p,key,x,y)=>p.cascadeCorner?.key===key?{...p,x:p.x+x,y:p.y+y}:p;
    const edited=make(field,fresh.placements.map(p=>moveFork(p,'base:fork-rising',0,1)));
    for(const study of [edited,make(field,edited.placements)]){
      assert.ok(study.supported);
      const plan=study.officePlan,owned=[],own=s=>(owned.push(s),s);
      try{
        const counted=plan.plates.filter(p=>(p.role==='ground'||p.role==='working')&&p.id!=='cascade-rear-extension');
        const footprint=own(wasm.CrossSection.union(counted.map(p=>own(new wasm.CrossSection([p.polygon]))))).area();
        assert.ok(near(plan.cascadeFit.totalCoverage,100*footprint/(field.width*field.depth)));
        assert.ok(near(footprint,3180.354932));
        assert.ok(near(counted.reduce((sum,p)=>sum+area(p.polygon),0)-footprint,77.980738));
        const mesh=buildOfficeWorkspace(wasm,plan,own).combined;
        assert.ok(checkFinishedCascadeRoof(wasm,plan,mesh,own).every(c=>c.status==='pass'));
        checkWallCoverage(plan,mesh,-field.height/2);
      }finally{for(const s of new Set(owned))s.delete();}
    }
    // These fork edits bring a terrace across the inset line of a thick roof wall.
    assert.deepEqual(cascadeWallRules.roofSpans([[0,0],[16,0]],[
      [[2,-1],[4,-1],[4,1],[2,1]], [[8,-1],[12,-1],[12,1],[8,1]]
    ]),[
      {start:0,end:.125,opening:false},{start:.125,end:.25,opening:true},
      {start:.25,end:.5,opening:false},{start:.5,end:.75,opening:true},{start:.75,end:1,opening:false}
    ]);
    for(const [width,depth,run,dx,dy,seeds] of [
      [60,40,'descending',-.75,.5,[0,3,7,15]], [60,40,'rising',.5,.5,[7,15]],
      [40,60,'descending',.5,.5,[0,3]], [40,60,'descending',.1,.2,[0,3,7,15,19]]
    ]) for(const seed of seeds){
      const f={...field,width,depth,undulatingCutSeed:seed}, original=make(f);
      const moved=make(f,original.placements.map(p=>moveFork(p,'base:fork-'+run,dx,dy)));
      assert.ok(moved.supported);
      const plan=moved.officePlan, roof=plan.plates.find(p=>p.role==='roof');
      assert.deepEqual(make(f,moved.placements).officePlan,plan);
      const split=plan.plates.filter(p=>p.cascadeEdgeWall && plan.slots[p.cascadeEdgeWall.guides[0]].cascadeWallGuide.key.includes('/inset-'));
      assert.equal(split.length,2);
      assert.equal(split.filter(p=>p.cascadeEdgeWall.upperReceiver==='roof').length,1);
      const base=plan.plates.find(p=>p.id==='ground');
      assert.ok(near(split.find(p=>!p.cascadeEdgeWall.upperReceiver).zTop,base.zTop-base.thickness/2));
      const owned=[],own=s=>(owned.push(s),s);
      try{
        const mesh=buildOfficeWorkspace(wasm,plan,own).combined;
        assert.ok(checkFinishedCascadeRoof(wasm,plan,mesh,own).every(c=>c.status==='pass'));
        const roofLoops=own(mesh.slice(roof.zTop-roof.thickness/2)).toPolygons();
        for(const panel of plan.plates.filter(p=>p.cascadeEdgeWall?.upperReceiver==='roof'))
          for(const i of panel.cascadeEdgeWall.guides.slice(2))
            assert.equal(roofLoops.filter(loop=>insideCascadeFace(wallTip(plan.slots[i]),loop)).length%2,1,`Upper L ${i} must meet roof material`);
        checkWallCoverage(plan,mesh,-f.height/2);
      }finally{for(const s of new Set(owned))s.delete();}
      // The twelve previously accepted crossings came from these four split walls.
      const savedCase=[
        [60,40,0,-.75,.5,3], [60,40,7,.5,.5,2], [40,60,0,.5,.5,3], [40,60,7,.1,.2,3]
      ].find(([w,d,s,x,y])=>w===width && d===depth && s===seed && x===dx && y===dy);
      if(savedCase){
        const low=split.find(w=>!w.cascadeEdgeWall.upperReceiver), high=split.find(w=>w!==low);
        const corner=savedCase[5], index=low.cascadeEdgeWall.guides[corner], sign=corner===2?1:-1;
        const angle=moved.placements[index].cascadeWallGuide.heading*Math.PI/180;
        const edit=(slot,along,inward=0)=>moved.placements.map((p,i)=>i!==slot?p:{...p,
          x:p.x+along*Math.cos(angle)-inward*Math.sin(angle), y:p.y+along*Math.sin(angle)+inward*Math.cos(angle)});
        for(const [along,inward] of [[sign*.03,0],[sign*.1,0],sign===1?[.15,-.05]:[-.12,-.02]]){
          for(const c of [corner,3-corner])
            assert.throws(()=>make(f,edit(low.cascadeEdgeWall.guides[c],along,inward).reverse()),
              new RegExp(`lower L ${4-corner} / upper L ${corner+1}.*crosses the roof-opening edge`));
        }
        // Retreating on either side keeps the edited tip and the original full shared face.
        for(const [wall,c,direction] of [[low,corner,-sign],[high,5-corner,sign]]){
          const slot=wall.cascadeEdgeWall.guides[c], source=edit(slot,direction*.1);
          const result=make(f,source), p=result.officePlan;
          assert.ok(result.supported);
          assert.ok(distance(wallTip(result.placements[slot]),wallTip(source[slot]))<1e-7);
          assert.deepEqual(make(f,result.placements).officePlan,p);
          const before=[low,high], after=before.map(w=>p.plates.find(v=>v.id===w.id));
          const owned=[],own=v=>(owned.push(v),v);
          try {
            const footprints=after.map(w=>own(new wasm.CrossSection([w.polygon])));
            assert.ok(own(footprints[0].intersect(footprints[1])).area()<1e-7);
            for(const [i,wall] of before.entries()){
              const original=own(new wasm.CrossSection([wall.polygon]));
              assert.ok(own(original.subtract(footprints[i])).area()+own(footprints[i].subtract(original)).area()<1e-6);
            }
            const contact=after[0].polygon.filter(point=>after[1].polygon.some(other=>distance(point,other)<1e-7));
            assert.ok(contact.length>=2 && contact.some(v=>distance(v,contact[0])>1e-5));
            assert.ok(checkFinishedCascadeRoof(wasm,p,buildOfficeWorkspace(wasm,p,own).combined,own).every(c=>c.status==='pass'));
          } finally {for(const v of new Set(owned))v.delete();}
        }
      }
      if(width===40 && seed===7){
        const index=split.find(w=>w.cascadeEdgeWall.upperReceiver).cascadeEdgeWall.guides[2];
        const outside=moved.placements.map((p,i)=>i===index?{...p,y:p.y-.1}:p);
        assert.throws(()=>make(f,outside),/upper L 3.*cannot meet solid roof.*descending roof opening/);
        const stale={...plan,slots:plan.slots.map((s,i)=>i===index?{...s,y:s.y-.1}:s)};
        const owned=[];
        try {
          assert.throws(()=>buildOfficeWorkspace(wasm,stale,s=>(owned.push(s),s)),/upper L 3.*cannot meet solid roof/);
        } finally {for(const s of new Set(owned))s.delete();}
      }
    }
    for(const isWall of [false,true]){
      const index=fresh.placements.findIndex(p=>isWall?Boolean(p.cascadeWallGuide):p.cascadeCorner?.key==='rising:0/1');
      const source=identifySavedCascadeCorners(fresh.placements,fresh.officePlan), l=source[index], tip=isWall?wallTip:outerCornerTip;
      const before=tip(l),editedL={...l,rz:l.rz+15},after=tip(editedL);
      editedL.x+=before[0]-after[0]; editedL.y+=before[1]-after[1];
      if(isWall) editedL.z+=before[2]-after[2];
      const result=make(field,source.map((p,i)=>i===index?editedL:p).reverse());
      assert.ok(result.supported);
      assert.ok(result.officePlan.cascadeGuideWarnings.some(s=>s.includes('rotation was discarded')));
      assert.deepEqual(result.officePlan.plates,fresh.officePlan.plates);
      assert.equal(make(field,result.placements).officePlan.cascadeGuideWarnings,undefined);
    }
    for(const seed of [0,37]){
      const result=make({...field,undulatingCutSeed:seed}),plan=result.officePlan;
      const side=plan.plates.find(p=>p.id==='cascade-workspace-extension');
      assert.equal(Boolean(side),seed===37);
      const ag=workspaceDualReports(plan).architecturalGeneration;
      assert.ok(ag.rules.find(r=>r.id==='AG-02').requirements.some(s=>s.includes('first largest region')));
    }
  }
  {
    const field={width:60,depth:40,height:40,cascadeBaseAngle:'auto',cascadeMinimumGap:4,undulatingPlateOffset:2,undulatingCutSeed:19};
    const fresh=make(field);
    const reopen=study=>make(field,identifySavedCascadeCorners(study.placements,study.officePlan));
    const turn=p=>p.cascadeRunGuide?{...p,x:-p.x,y:-p.y,rz:p.rz+180}:p;
    const heading=fresh.officePlan.cascadeHeadings.negative*Math.PI/180;
    const retreat=p=>({...p,x:p.x-.15*Math.cos(heading),y:p.y-.15*Math.sin(heading)});
    const slide=p=>p.cascadeRunGuide?.run==='descending'?retreat(p):p;
    const pocket=p=>p.cascadeWallGuide?.key==='base-return/descending-2/180000000/0'
      && p.cascadeWallGuide.face==='pocket' && p.cascadeWallGuide.corner===1;
    function samePlates(actual,expected){
      assert.ok(actual.supported && expected.supported);
      assert.deepEqual(actual.officePlan.plates,expected.officePlan.plates);
      assert.deepEqual(actual.officePlan.voids,expected.officePlan.voids);
    }
    const untagged=fresh.placements.map(p=>p.letter==="L"?{...p,cascadeGuideReference:undefined,
      cascadeCorner:undefined,cascadeWallGuide:undefined,scaleZ:p.scaleZ+5e-8}:p).reverse();
    samePlates(make(field,identifySavedCascadeCorners(untagged,fresh.officePlan)),fresh);
    for(const start of [fresh,reopen(fresh)]){
      const saved=identifySavedCascadeCorners(start.placements,start.officePlan);
      const revised=edit=>make(field,identifySavedCascadeCorners(saved.map(edit).reverse(),start.officePlan));
      const turned=revised(turn);
      // Rigidly turning the two V's and all four fork/rear L's is one move.
      const turnBase=p=>p.cascadeCorner?.key.startsWith('base:')?{...p,x:-p.x,y:-p.y,rz:p.rz+180}:turn(p);
      samePlates(revised(turnBase),turned);
      const fork=p=>p.cascadeCorner?.key==='base:fork-descending';
      const moveFork=p=>fork(p)?{...p,x:p.x+.0625}:p;
      const combinedFork=revised(p=>moveFork(turnBase(p)));
      const separateFork=make(field,identifySavedCascadeCorners(turned.placements.map(moveFork),turned.officePlan));
      assert.ok(combinedFork.supported && separateFork.supported);
      const forkTip=study=>outerCornerTip(study.placements.find(fork));
      assert.ok(near(distance(forkTip(combinedFork),forkTip(turned)),.0625));
      assert.ok(distance(forkTip(combinedFork),forkTip(separateFork))<1e-7);
      samePlates(reopen(combinedFork),combinedFork);
      // Mark the same displacement on both faces of the pocket and on outside walls.
      const wallId=w=>JSON.stringify([w.key,w.corner,w.face]);
      const tips=new Map(turned.placements.filter(p=>p.cascadeWallGuide).map(p=>[wallId(p.cascadeWallGuide),wallTip(p)]));
      const movedFaces=new Set();
      const together=revised(p=>{
        const wall=p.cascadeWallGuide,target=wall && tips.get(wallId(wall));
        if(!target) return turnBase(p);
        const tip=wallTip(p);
        if(Math.hypot(target[0]-tip[0],target[1]-tip[1])>1e-7) movedFaces.add(wall.face??'outer');
        return {...p,x:p.x+target[0]-tip[0],y:p.y+target[1]-tip[1]};
      });
      assert.deepEqual(movedFaces,new Set(['outer','pocket']));
      samePlates(together,turned);
      samePlates(reopen(together),turned);
      // A wall end moving along with its terrace adds zero offset. A further
      // independent end adjustment must match applying that edit on the new wall.
      const tierIndex=saved.findIndex(p=>p.cascadeCorner?.key==='descending:1/2');
      assert.ok(tierIndex>=0);
      const slideTier=(p,i)=>i===tierIndex?retreat(p):p;
      const exterior=p=>p.cascadeWallGuide?.key==='descending-1/0/0' && p.cascadeWallGuide.corner===1;
      for(const movePlate of [slide,slideTier]){
        const shifted=revised(movePlate);
        if(movePlate===slideTier){
          const vs=study=>study.placements.filter(p=>p.cascadeRunGuide);
          assert.deepEqual(vs(shifted),vs(start));
        }
        for(const match of [pocket,exterior]){
          const a=wallTip(saved.find(match)), b=wallTip(shifted.placements.find(match));
          const dx=b[0]-a[0],dy=b[1]-a[1];
          assert.ok(near(Math.hypot(dx,dy),.15));
          const moveEnd=(p,amount)=>({...p,x:p.x+dx*amount,y:p.y+dy*amount});
          const shared=revised((p,i)=>match(p)?moveEnd(p,1):movePlate(p,i));
          samePlates(shared,shifted);
          samePlates(reopen(shared),shifted);
          if(match===pocket){
            const simultaneous=revised((p,i)=>match(p)?moveEnd(p,1.25):movePlate(p,i));
            const sequential=make(field,identifySavedCascadeCorners(shifted.placements.map(p=>match(p)?moveEnd(p,.25):p),shifted.officePlan));
            assert.notDeepEqual(simultaneous.officePlan.plates,shifted.officePlan.plates);
            samePlates(simultaneous,sequential);
            samePlates(reopen(simultaneous),simultaneous);
          }
        }
      }
      for(const match of [p=>p.cascadeCorner?.key==='base:back-rising',pocket]){
        const depth=amount=>revised(p=>match(p)?{...p,scaleZ:p.scaleZ+amount}:p);
        samePlates(depth(5e-8),start);
        for(const value of [2e-7,NaN,Infinity]) assert.throws(()=>depth(value),/depth and rotation order/);
      }
    }
    // A settings change can move a guide even with no V or plate edits.
    function editRefit(start,next,edit=p=>p){
      const saved=identifySavedCascadeCorners(start.placements,start.officePlan);
      return make(next,identifySavedCascadeCorners(saved.map(edit).reverse(),start.officePlan));
    }
    function moveTip(p,from,to,extra=[0,0]){
      return {...p,x:p.x+(to[0]-from[0])+extra[0],y:p.y+(to[1]-from[1])+extra[1],z:p.z+(to[2]-from[2])};
    }
    const baseTip=p=>[...outerCornerTip(p),p.z];
    function compareMeshes(a,b){
      assert.ok(a.supported && b.supported);
      const solids=[], own=s=>(solids.push(s),s);
      try{
        const first=buildOfficeWorkspace(wasm,a.officePlan,own).combined.getMesh();
        const second=buildOfficeWorkspace(wasm,b.officePlan,own).combined.getMesh();
        assert.deepEqual(first.triVerts,second.triVerts);
        assert.deepEqual(first.vertProperties,second.vertProperties);
      }finally{for(const s of new Set(solids))s.delete();}
    }
    for(const start of [fresh,reopen(fresh)]){
      const wider={...field,cascadePlatformWidth:12},thinner={...field,undulatingDimensions:{wallThickness:1}};
      const wide=editRefit(start,wider),thin=editRefit(start,thinner);
      const ground=study=>study.placements.filter(p=>p.undulatingPlateRole==='ground');
      const newBase=ground(wide).map(baseTip);
      assert.equal(newBase.length,8);
      let n=0;
      const allCorners=editRefit(start,wider,p=>p.undulatingPlateRole==='ground'?moveTip(p,baseTip(p),newBase[n++]):p);
      samePlates(allCorners,wide);
      samePlates(editRefit(allCorners,wider),wide);
      // Compare one simultaneous edit to refitting first and then moving only the extra distance.
      const fork=p=>p.cascadeCorner?.key==='base:fork-rising';
      const landing=p=>p.cascadeCorner?.key==='rising:0/1' && p.undulatingPlateRole==='ground';
      const wall=p=>p.cascadeWallGuide?.key==='base/195000000/0' && p.cascadeWallGuide.corner===0;
      for(const [refit,settings,match,tip] of [[wide,wider,fork,baseTip],[wide,wider,landing,baseTip],[thin,thinner,wall,wallTip]]){
        const index=start.placements.findIndex(match),newIndex=refit.placements.findIndex(match);
        const a=tip(start.placements[index]),b=tip(refit.placements[newIndex]);
        assert.ok(distance(a,b)>.1);
        const shared=editRefit(start,settings,(p,i)=>i===index?moveTip(p,a,b):p);
        samePlates(shared,refit);
        compareMeshes(shared,refit);
        const heading=refit.placements[newIndex].cascadeCorner?.heading*Math.PI/180;
        const extra=match===wall?[(b[0]-a[0])/4,(b[1]-a[1])/4]:[.0625*Math.cos(heading),.0625*Math.sin(heading)];
        const together=editRefit(start,settings,(p,i)=>i===index?moveTip(p,a,b,extra):p);
        const after=editRefit(refit,settings,(p,i)=>i===newIndex?moveTip(p,b,b,extra):p);
        assert.ok(distance(tip(together.placements[newIndex]),[b[0]+extra[0],b[1]+extra[1]])<1e-7);
        compareMeshes(together,after);
        compareMeshes(editRefit(together,settings),after);
      }
      const taller={...field,height:60},high=editRefit(start,taller);
      for(const [match,tip] of [[fork,baseTip],[p=>p.cascadeWallGuide?.key==='base/195000000/0' && p.cascadeWallGuide.corner===2,wallTip]]){
        const a=tip(start.placements.find(match)),b=tip(high.placements.find(match));
        assert.ok(Math.abs(b[2]-a[2])>1);
        samePlates(editRefit(start,taller,p=>match(p)?moveTip(p,a,b):p),high);
        assert.throws(()=>editRefit(start,taller,p=>match(p)?moveTip(p,a,[b[0],b[1],b[2]+.1]):p),/elevation|height/);
      }
    }
    // A copied tier L belongs to a rail, a fractional station and one receiving
    // slab. Follow that identity through a refit, including reordered saved guides.
    function stationCopy(study,key){
      const copies=study.placements.filter(p=>p.undulatingPlateRole==='offset' && p.cascadeCorner?.key===key);
      const z=Math.max(...copies.map(p=>p.z));
      const atHeight=copies.filter(p=>p.z===z);
      const heading=atHeight[0].cascadeCorner.heading*Math.PI/180;
      const across=p=>{
        const [x,y]=outerCornerTip(p);
        return -x*Math.sin(heading)+y*Math.cos(heading);
      };
      return atHeight.reduce((a,b)=>across(a)<across(b)?a:b);
    }
    for(const [initial,width,key] of [
      [{...field,depth:60,cascadeBaseAngle:45},14.5,'rising:1/2'],
      [field,12,'descending:1/1'],
    ]){
      const settings={...initial,cascadePlatformWidth:width},design=make(initial);
      for(const start of [design,editRefit(design,initial)]){
        const refit=editRefit(start,settings),old=stationCopy(start,key),target=stationCopy(refit,key);
        const a=baseTip(old),b=baseTip(target),h=target.cascadeCorner.heading*Math.PI/180;
        const oldIndex=start.placements.indexOf(old),newIndex=refit.placements.indexOf(target);
        const fromSaved=(extra)=>editRefit(start,settings,(p,i)=>i===oldIndex?moveTip(p,a,b,extra):p);
        assert.ok(distance(a,b)>.1);
        samePlates(fromSaved(),refit);
        for(const slide of [-.0625,.0625]){
          const extra=[slide*Math.cos(h),slide*Math.sin(h)];
          const combined=fromSaved(extra);
          const sequential=editRefit(refit,settings,(p,i)=>i===newIndex?moveTip(p,b,b,extra):p);
          assert.ok(distance(baseTip(stationCopy(combined,key)),[b[0]+extra[0],b[1]+extra[1]])<1e-7);
          compareMeshes(combined,sequential);
          compareMeshes(editRefit(combined,settings),sequential);
        }
        assert.throws(()=>fromSaved([.0625*Math.sin(h),-.0625*Math.cos(h)]),/slide along their V arm/);
      }
    }
    for(const start of [fresh,reopen(fresh)]){
      const key='descending:1/2';
      const copies=s=>s.placements.filter(p=>p.cascadeCorner?.key===key && p.undulatingPlateRole==='offset');
      const levels=s=>[...new Set(copies(s).map(p=>p.z))].sort((a,b)=>b-a);
      for(const settings of [{...field,undulatingPlateOffset:4},{...field,undulatingNegativeTiers:4}]){
        const refit=editRefit(start,settings),from=levels(start),to=levels(refit);
        assert.equal(from.length,2);
        assert.equal(to.length,2);
        const baseZ=refit.placements.find(p=>p.undulatingPlateRole==='ground').z;
        const seated=editRefit(start,settings,p=>{
          if(p.cascadeCorner?.key!==key) return p;
          return {...p,z:p.undulatingPlateRole==='cut'?baseZ:to[from.indexOf(p.z)]};
        });
        samePlates(seated,refit);
        compareMeshes(editRefit(seated,settings),refit);
        const distalIndex=start.placements.indexOf(copies(start).find(p=>p.z===from[1]));
        assert.throws(()=>editRefit(start,settings,(p,i)=>i===distalIndex?{...p,z:to[0]}:p),/plate L elevation/);
      }
      assert.throws(()=>editRefit(start,{...field,undulatingNegativeTiers:1},
        p=>p.cascadeCorner?.key===key?{...p,z:p.z+.1}:p),/has no station/);
    }
    const square={...field,depth:60,cascadeBaseAngle:45},fitted={...square,cascadePlatformWidth:14.5};
    // Editors can submit final poses from a settings refit and additional edits together.
    for(const settings of [square,{...field,cascadePlatformWidth:14.5},{...field,undulatingDimensions:{floorThickness:.5}}]){
      const fit=editRefit(fresh,settings);
      const pose=(p,q)=>({...p,x:q.x,y:q.y,z:q.z,rz:q.rz,scale:q.scale,scaleZ:q.scaleZ});
      const turns=fit.placements.filter(p=>p.cascadeRunGuide).map(turn);
      const turned=editRefit(fresh,settings,p=>p.cascadeRunGuide
        ?pose(p,turns.find(q=>q.cascadeRunGuide.run===p.cascadeRunGuide.run)):p);
      compareMeshes(turned,editRefit(fit,settings,turn));
      const changeSize=p=>p.cascadeRunGuide?.run==='rising'?{...p,scale:1.75}:p;
      compareMeshes(editRefit(fresh,settings,changeSize),editRefit(fit,settings,changeSize));
      for(const key of ['rising:0/1','descending:1/2']){
        const role=key==='rising:0/1'?'ground':'offset';
        function pick(study){
          const candidates=study.placements.filter(p=>p.cascadeCorner?.key===key && p.undulatingPlateRole===role);
          const lateral=p=>{
            const angle=p.cascadeCorner.heading*Math.PI/180,[x,y]=p.cascadeCorner.tip;
            return -x*Math.sin(angle)+y*Math.cos(angle);
          };
          return candidates.sort((a,b)=>a.z-b.z||lateral(a)-lateral(b))[0];
        }
        const old=pick(fresh),receiver=pick(fit);
        if(!receiver) continue; // The Auto count may remove that fractional station.
        const angle=receiver.cascadeCorner.heading*Math.PI/180,slide=role==='ground'?-.0625:.0625;
        const dest={...receiver,x:receiver.x+slide*Math.cos(angle),y:receiver.y+slide*Math.sin(angle)};
        const edit=g=>p=>p.cascadeCorner?.key===key && p.undulatingPlateRole===role
          && p.x===g.x && p.y===g.y && p.z===g.z?pose(p,dest):p;
        compareMeshes(editRefit(fresh,settings,edit(old)),editRefit(fit,settings,edit(receiver)));
      }
    }
    const squareDesign=make(square);
    for(const start of [squareDesign,editRefit(squareDesign,square)]){
      const target=editRefit(start,fitted);
      for(const run of ['rising','descending']){
        const isV=p=>p.cascadeRunGuide?.run===run;
        const before=runFromV(start.placements.find(isV),0,0),after=runFromV(target.placements.find(isV),0,0);
        const landing=start.placements.findIndex(p=>p.undulatingPlateRole==='ground' &&
          p.cascadeCorner?.key===run+':0/1' && distance(outerCornerTip(p),before.start)<1e-7);
        assert.ok(landing>=0 && distance(before.start,after.start)>.4);
        for(const slide of (run==='rising'?[0,-.0625,.5]:[0,-.0625])){
          const dx=slide*after.direction[0],dy=slide*after.direction[1];
          const end=[after.start[0]+dx,after.start[1]+dy];
          const simultaneous=editRefit(start,fitted,(p,i)=>{
            if(i!==landing && !isV(p)) return p;
            const tip=i===landing?outerCornerTip(p):before.start;
            return {...p,x:p.x+(end[0]-tip[0]),y:p.y+(end[1]-tip[1])};
          });
          const staged=editRefit(target,fitted,p=>isV(p)?{...p,x:p.x+dx,y:p.y+dy}:p);
          assert.ok(distance(runFromV(simultaneous.placements.find(isV),0,0).start,end)<1e-7);
          assert.deepEqual(simultaneous.officePlan.plates.map(p=>p.id),staged.officePlan.plates.map(p=>p.id));
          for(const [i,p] of staged.officePlan.plates.entries()){
            const other=simultaneous.officePlan.plates[i];
            assert.ok(near(p.zTop,other.zTop) && near(p.thickness,other.thickness));
            assert.equal(p.polygon.length,other.polygon.length);
            assert.ok(p.polygon.every((point,k)=>distance(point,other.polygon[k])<1e-7));
          }
          if(!slide) compareMeshes(simultaneous,target);
          compareMeshes(editRefit(simultaneous,fitted),simultaneous);
        }
      }
    }
    for(const start of [fresh,reopen(fresh)]){
      // Reopen before editing so even coincident derived guides retain their identities.
      const guideSizes={...field,undulatingDimensions:{mainGuideSize:2,offsetGuideSize:1,wallGuideSize:1}};
      for(const settings of [guideSizes,{...field,undulatingDimensions:{floorThickness:.5}},
        {...field,undulatingDimensions:{wallThickness:1}},{...field,undulatingPlateOffset:4}]){
        const target=editRefit(start,settings);
        assert.equal(start.placements.length,target.placements.length);
        const seated=editRefit(start,settings,(p,i)=>{
          const {x,y,z,rx,ry,rz,scale,scaleZ}=target.placements[i];
          return {...p,x,y,z,rx,ry,rz,scale,scaleZ};
        });
        compareMeshes(seated,target);
        compareMeshes(editRefit(seated,settings),target);
        assert.ok(seated.placements.every((p,i)=>near(p.scale,target.placements[i].scale) && near(p.scaleZ,target.placements[i].scaleZ)));
      }
      const isV=p=>p.cascadeRunGuide?.run==='rising';
      const fittedV=editRefit(start,guideSizes).placements.find(isV);
      for(const size of [2,1.75]){
        const resized=editRefit(start,guideSizes,p=>isV(p)?{...p,scale:size}:p);
        const v=resized.placements.find(isV);
        assert.ok(near(v.scale,size) && distance(runFromV(v,0,0).start,runFromV(fittedV,0,0).start)<1e-7);
        compareMeshes(editRefit(resized,guideSizes),resized);
      }
      const tier=start.placements.findIndex(p=>p.undulatingPlateRole==='offset' && p.cascadeCorner?.key==='descending:1/2');
      compareMeshes(editRefit(start,guideSizes,(p,i)=>i===tier?{...p,scale:1}:p),editRefit(start,guideSizes));
      const target=editRefit(start,guideSizes).placements[tier];
      assert.throws(()=>editRefit(start,guideSizes,(p,i)=>i===tier?{...p,scale:target.scale+.1}:p),/L size/);
      assert.throws(()=>editRefit(start,guideSizes,(p,i)=>i===tier?{...p,scaleZ:target.scaleZ+.1}:p),/depth and rotation order/);
    }
  }
  const forkQuadrants=new Set();
  {
    const field={width:20,depth:40,height:40,undulatingCutSeed:19,undulatingPlateOffset:2,cascadeMinimumGap:4,
      cascadeBaseAngle:'auto',undulatingDimensions:{mainGuideSize:12}};
    assert.equal(cascadeGuideSizing.settingsError(field.undulatingDimensions),undefined);
    const fresh=make(field);
    assert.ok(fresh.supported && fresh.placements.filter(p=>p.undulatingPlateRole==='ground').every(p=>p.scale<=12));
    assert.deepEqual(make(field,fresh.placements).officePlan,fresh.officePlan);
  }
  {
    const field={...open,width:60,depth:60,undulatingPositiveTiers:2,undulatingNegativeTiers:2,
      undulatingCutSeed:1308897451,cascadeBaseAngle:30};
    const fresh=make(field),p=fresh.officePlan;
    // Reconstruct the two saved transverse landing edges and the old connector’s two unmatched turns.
    const slots=[],source=[];
    function copy(i){
      const slot={...p.slots[i]};delete slot.cascadeCorner;
      const glyph={...fresh.placements[i]};delete glyph.cascadeCorner;delete glyph.cascadeGuideReference;
      source.push(glyph);return slots.push(slot)-1;
    }
    const base=[1,2,3,5,6,4].map(copy);
    const cuts=p.undulatingCutGuideGroups.map(g=>g.map(copy));
    const copies=p.undulatingOffsetGuideGroups.map(g=>g.map(copy));
    const plan={...p,slots,plates:p.plates.filter(s=>s.role!=='wall'),cascadeBaseEndWidth:undefined,
      undulatingCutGuideGroups:cuts,undulatingOffsetGuideGroups:copies};
    const saved=openCascadeSource(source,plan).guides;
    assert.deepEqual(base.map(i=>saved[i].cascadeCorner?.key),['rising:0/1','rising:0/1',undefined,'descending:0/1','descending:0/1',undefined]);
    assert.deepEqual(make(field,saved).officePlan,p);
    for(const [delta,allowed] of [[5e-8,true],[2e-7,false]]){
      const depth=saved.map((s,i)=>i===base[2]?{...s,scaleZ:s.scaleZ+delta}:s);
      if(allowed) assert.deepEqual(make(field,depth).officePlan,p);
      else assert.throws(()=>make(field,depth),/legacy ground L/);
    }
    const i=copies[0][1],direction=p.cascadeHeadings.positive*Math.PI/180;
    const edit=source.map((l,j)=>j===i?{...l,x:l.x-.125*Math.cos(direction),y:l.y-.125*Math.sin(direction)}:l).reverse();
    const moved=make(field,bindSavedCascadeGuides(edit,saved));
    assert.ok(moved.supported);
    for(const id of ['undulating-cut-plate-1','undulating-cut-plate-2','cascade-wall-2'])
      assert.notDeepEqual(moved.officePlan.plates.find(s=>s.id===id).polygon,p.plates.find(s=>s.id===id).polygon);
    assert.deepEqual(make(field,moved.placements).officePlan,moved.officePlan);
    assert.throws(()=>make(field,saved.map((l,i)=>i===base[2]?{...l,x:l.x+.125}:l)),/legacy ground L/);
  }
  for(let seed=0;seed<16;seed++){
    const field={...study,undulatingCutSeed:seed,cascadeMinimumGap:4};
    const result=make(field);
    const plan=result.officePlan, base=plan.plates.find(p=>p.role==='ground');
    const [a,b]=base.polygon.slice(3,5);
    forkQuadrants.add([Math.sign(a[0]+b[0]),Math.sign(a[1]+b[1])].join(','));
    assert.ok(result.supported && plan.cascadeFit.gap>=4-1e-7);
    assert.deepEqual(make(field,result.placements).officePlan,plan);
  }
  assert.equal(forkQuadrants.size,4,'Square fields allow the fork in all four quadrants');
  const {derive}=require('./source-envelope.cjs');
  {
    const plan=make({...open,undulatingCutSeed:19,undulatingPositiveTiers:2,undulatingNegativeTiers:2}).officePlan;
    const base=plan.plates.find(p=>p.id==='ground');
    const tiers=plan.plates.filter(p=>p.role==='working');
    const fills=plan.plates.filter(p=>p.role==='ground' && p.id!==base.id);
    const baseLoop=plan.slots.flatMap((s,i)=>s.undulatingPlateRole==='ground'?[i]:[]);
    function resolve(slots) {
      const read=(plate,indices)=>cascadeWallRules.readPlate(slots,plate,indices);
      const ground=read(base,baseLoop);
      const tierFaces=tiers.map((p,i)=>read(p,plan.undulatingOffsetGuideGroups[i]));
      const shared=cascadeWallRules.sharedSteps(ground,tierFaces);
      const finished=tiers.map((p,i)=>plan.cascadeExtensionLoops[p.id]?read(p,plan.cascadeExtensionLoops[p.id]):tierFaces[i]);
      const roof=plan.plates.find(p=>p.role==='roof');
      const roofLoop=plan.slots.flatMap((s,i)=>s.undulatingPlateRole==='roof'?[i]:[]).slice(0,roof.polygon.length);
      const panels=cascadeWallRules.edgeSeats(ground,finished,fills.map(p=>read(p,plan.cascadeExtensionLoops[p.id])),read(roof,roofLoop),shared,plan.cascadeHeadings);
      return {ground,tierFaces,shared,panels};
    }
    const original=resolve(plan.slots);
    const seamIds=seams=>seams.map(s=>s.lower.id+'/'+s.higher.id).sort();
    assert.deepEqual(seamIds(cascadeWallRules.sharedSteps(original.ground,[...original.tierFaces].reverse())),seamIds(original.shared));
    const detached=plan.slots.map(s=>({...s,x:s.x+1}));
    const end=original.tierFaces.length-1;
    const detachedTier=cascadeWallRules.readPlate(detached,tiers[end],plan.undulatingOffsetGuideGroups[end]);
    assert.throws(()=>cascadeWallRules.sharedSteps(original.ground,[...original.tierFaces.slice(0,end),detachedTier]),/shared plate-L edge/);
    // Vary only the L elevations passed to the wall rules; the prior plate solids stay fixed.
    const floor=Math.min(...original.tierFaces.map(p=>p.midplane));
    for(const level of [original.ground.midplane,...original.tierFaces.map(p=>p.midplane)]) {
      const delta=.25;
      const revised=resolve(plan.slots.map(s=>near(s.z,level)?{...s,z:s.z+delta}:s));
      assert.deepEqual(revised.panels.map(p=>p.key),original.panels.map(p=>p.key));
      for(const [i,p] of revised.panels.entries()){
        const prior=original.panels[i];
        const bottomLevel=prior.datum==='field-floor'?floor:prior.datum==='base'?original.ground.midplane:
          original.tierFaces.find(t=>t.id===prior.lowerReceiver).midplane;
        assert.ok(near(p.top,prior.top+(near(prior.top,level)?delta:0)));
        assert.ok(near(p.bottom,prior.bottom+(near(bottomLevel,level)?delta:0)));
        assert.deepEqual(p.edge,prior.edge);
      }
      for(const [i,s] of revised.shared.entries()) for(const side of ['higher','lower']){
        const prev=original.shared[i][side].midplane;
        assert.ok(near(s[side].midplane,prev+(near(prev,level)?delta:0)));
      }
    }
  }
  {
    const field={...open,cascadeBaseAngle:'auto',cascadeMinimumGap:4,undulatingPositiveTiers:2,undulatingNegativeTiers:2,undulatingCutSeed:19};
    const {placements}=make(field);
    const fork=placements.findIndex(p=>p.cascadeCorner?.key==='base:fork-rising');
    const moved=make(field,placements.map((p,i)=>i===fork?{...p,x:p.x+.125}:p));
    const share=moved.officePlan.checks.find(c=>c.label==='Base plate retained area');
    assert.equal(share.status,'fail');
    assert.match(share.detail,/40\.00213%.*above the maximum of 40%/);
    const mixed=moved.officePlan.plates.filter(w=>w.cascadeEdgeWall &&
      moved.placements[w.cascadeEdgeWall.guides[0]].cascadeWallGuide.key.includes('/span-'));
    assert.deepEqual(mixed.map(w=>w.cascadeEdgeWall.datum).sort(),['base','field-floor']);
    assert.deepEqual(make(field,moved.placements).officePlan,moved.officePlan);
    const owned=[];
    try{
      const mesh=buildOfficeWorkspace(wasm,moved.officePlan,s=>(owned.push(s),s)).combined;
      checkWallCoverage(moved.officePlan,mesh,-field.height/2);
    }finally{for(const s of new Set(owned))s.delete();}
  }
  {
    const field={width:40,depth:60,height:40,undulatingPlateOffset:4,undulatingCutSeed:19,cascadeBaseAngle:'auto',cascadeMinimumGap:4};
    const fresh=make(field);
    const restored=make(field,JSON.parse(JSON.stringify(fresh.placements)));
    for(const {placements,officePlan} of [fresh,restored]){
      const exported=derive({generator:'workspace-ten-rule',workspaceTypology:id,workspacePlan:officePlan,field,source:placements},{lettersOnly:true});
      assert.equal(exported.letters.length,placements.length);
      const roof=officePlan.plates.find(p=>p.role==='roof');
      const firstCorner=officePlan.slots.find(s=>s.undulatingPlateRole==='roof');
      assert.equal(firstCorner.scale,6);
      assert.ok(distance(outerCornerTip(firstCorner),[-19.9999,27.158810358909605])<1e-8);
      assert.deepEqual(roof.polygon[0],outerCornerTip(firstCorner));
      checkRoof(officePlan);
    }
    assert.deepEqual(restored.officePlan,fresh.officePlan);
  }
  for(const seed of [0,19]) for(const wallThickness of [2.25,3]){
    const field={...open,height:40,undulatingPlateOffset:4,undulatingCutSeed:seed,undulatingDimensions:{wallGuideSize:3,wallThickness}};
    const result=make(field);
    const request={generator:'workspace-ten-rule',workspaceTypology:id,workspacePlan:result.officePlan,field,source:result.placements};
    assert.equal(derive(request,{lettersOnly:true}).letters.length,result.placements.length);
    const exterior={...result.placements[0],x:field.width};
    assert.throws(()=>derive({...request,source:[exterior]},{lettersOnly:true}),/outside the selected field/);
  }
  for(const gap of [-1,null,"2",NaN,Infinity]) assert.throws(()=>make({...open,cascadeMinimumGap:gap}),/minimum gap/);
  assert.throws(()=>make({...study,cascadeMinimumGap:100}),/any of the five base angles with a minimum gap of 100 ft/);
  console.log(`Passed ${layouts} acute wedge layouts and ${solidCount} solid assemblies, tier counts, guide regeneration and report checks.`);
};

