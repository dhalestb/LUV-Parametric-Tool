import {evidence,profiles,globalPriorities,type Field} from './investigation';
import {limitsAt,type Inheritance} from './inheritance';

const operations=[
 {goal:'Controlled modular lab suites',cut:'Test openings at controlled thresholds along the gallery. Keep the lab and public paths separate.',add:'Fit demountable lab partitions, an access-controlled collaboration room and a dedicated service route.',test:'Measure continuous suite area, bench aisles, service access and the number of uncontrolled entries. Resolve specialty services with the operator.'},
 {goal:'Secure suites around a shared meeting node',cut:'Test one controlled connection from each private group to a central meeting room.',add:'Enclose private offices, acoustic meeting rooms and a supervised threshold for visitors.',test:'Trace secure and public approach graphs independently. Measure the accessible suite area served by the confirmed meeting node.'},
 {goal:'Connected technology workplaces',cut:'Test selective openings in staggered plates where neighbouring occupied levels can share a void.',add:'Fit collaborative work floors, bridges, landings and an accessible vertical route.',test:'Measure connected levels, visible occupied floor pairs, route lengths and remaining continuous suite area.'},
 {goal:'An uninterrupted fabrication bay',cut:'Identify interior obstructions within a continuous ground field. Test removal only after tracing their support and enclosure roles.',add:'Develop a continuous load-bearing floor, a clear-span frame, a segregated loading route and shared prototyping support.',test:'Measure usable clear span, uninterrupted area and headroom. Trace a freight route with equipment dimensions and test vibration and floor loads.'},
 {goal:'Layered studios with shared presentation space',cut:'Test passages between studios and a common presentation node while retaining layered boundaries.',add:'Fit daylit studios, model storage, a material gallery and a shaded presentation threshold.',test:'Measure studio area, display sightlines, daylight control, material-delivery clearances and accessible routes.'},
 {goal:'A shared innovation forum',cut:'Test a multi-level opening at the edge of the gathering field; retain gallery walls and the neighbouring stepped landings.',add:'Fit a continuous gathering floor, reception and exhibition thresholds, a visible stair, an accessible vertical route and a secondary gathering node.',test:'Verify access from all five sector thresholds, continuous walkable floor area, eye-level views, inter-floor routes and convergence from independent approaches.'}
];
const unresolved={goal:'Unassigned architectural field',cut:'Map the contributing obstructions before selecting anything to remove.',add:'Test a route and enclosure in section before assigning a suite.',test:'Verify clear floor, level access and a functional brief before assigning this region.'};
const sharedThreshold={goal:'Shared arrival and collaboration',cut:'Test a passage at a confirmed adjacent threshold, leaving the exterior terrace and its daylight open.',add:'Test a shaded landing, a weather-protected reception threshold and an accessible connection to a sheltered floor.',test:'Measure the traversable connection, threshold gradient and sheltered area independently of the open terrace.'};
export const protections:Record<string,string>={
 'linear-edge-gallery':'Longitudinal gallery, source-edge rhythm and daylight gaps',
 'vertical-walls':'Stepped gathering surfaces and directional openings',
 'flat-deep-plan-plate':'Continuous working field, mezzanine edge and L-support joints',
 'room-within-volume':'Suspended-room hierarchy and both independent letter-edge supports',
 'linear-gallery-lobby':'Straight gallery pairs, roof openings and the formed perimeter',
 'compressed-sequential-lobby':'Compression and release through the letter sequence',
 'vertical-void-lobby':'Open atrium, stacked landings and circulation clearances',
 'void-field':'Source-derived voids, inclined perimeter faces and floor-facing atrium openings'
};
const interventions:Record<string,string>={
 N001:'Test a gallery-to-amphitheater gathering threshold. Locate the atrium at the side of the continuous ground field and measure the loss of gathering area before cutting a plate.',
 S001:'Test the widest unbroken floor strip against a specific robotics layout. Locate loading and heavy services at a separate ground approach before setting the bay or frame dimensions.',
 N008:'Test a controlled studio/meeting threshold between the Flat-Deep field and suspended room. Survey a route to N001 before proposing that the two function as one interior.',
 N072:'Treat the small waterfront field as a sheltered threshold to a shared presentation terrace. Check shading, flood exposure and service access before extending occupancy.',
 S015:'Keep the exposed corner terrace available for arrival. Test reception against the stepped and vertical-void edges and establish an accessible transition to a sheltered floor.'
};
export function developmentStage(f:Field,sector:number){
 if(!f.r.covered)return 'Exterior opportunity';
 if(sector===6)return 'Further floor investigation';
 if(f.r.area>=300&&f.r.minHead!==null&&f.r.minHead>=7.5&&(sector===5||f.r.area>=profiles[sector].goal))return 'Test existing floor';
 return 'Interior reconstruction study';
}
export function developmentRecord(f:Field,s:Inheritance,sector:number){
 const {r,c}=f,op=sector===6?unresolved:sector===5&&r.id!=='N001'?sharedThreshold:operations[sector],anchors=limitsAt(s,r.center[0],r.center[2]);
 const localCaps=new Set(r.cells.flatMap(([x,z])=>limitsAt(s,x*5,z*5).map(b=>b.cap)));
 return {region:r.id,cluster:c.id,geometryHash:c.hash,orientationHash:c.orientationHash,zoneId:s.zoneId,savedZoneOrder:s.zoneOrder,
  sourceTerritory:s.zoneId+':area:'+r.typology,primary:r.typology,adjacent:r.nearby,componentIds:r.sources,adjacentComponentIds:r.nearbyForms,letterIds:r.letters,
  sourceDatumFeet:s.datum,worldCenter:r.center,physicalField:{cellSizeFeet:5,cellIndicesXZ:r.cells,gridOriginXZ:[0,0],measuredElevationFeet:r.center[1],areaFeet2:r.area,minClearHeightFeet:r.minHead,meanSightFeet:r.meanSight,sheltered:r.covered},
  constraintRegister:'/architectural-articulation/inherited-heights.json',constraintGeometryKey:[c.id,c.hash,s.zoneId],centerLimits:anchors.map(b=>[b.role,b.cap]),sampledCellCapsFeet:[...localCaps].sort(),
  sector:sector===6?'Unassigned':sector===5?op.goal:profiles[sector].name,clientPriorities:sector===6?null:sector===5?globalPriorities:profiles[sector].values,
  geometryEvidence:sector>=5?'Continuous field, neighbouring types and access hypothesis':evidence(r,sector,c.datum),
  phase1aAssessment:developmentStage(f,sector),objective:op.goal,subtractive:op.cut,additive:op.add,
  protectedCharacteristics:[...new Set([r.typology,...r.nearby])].map(t=>protections[t]??t),
  prerequisites:sector===6?'Verify a continuous occupied field and select a program.':sector===5?'Confirm a public entrance, two occupied levels, structure and accessible approach.':profiles[sector].gate,
  specificTest:interventions[r.id]??'Locate supporting source faces and field edges in section before selecting an intervention.',
  proposedLevelsFeetAboveDatum:r.id==='N001'?[r.center[1]-c.datum,15]:[r.center[1]-c.datum],
  levelRole:r.id==='N001'?'Ground forum and an optional edge landing at the 15 ft study level; preserve double-height clear space.':r.id==='S001'?'Ground fabrication bay with overhead clearance reserved for equipment, frame and services.':'Existing floor elevation is the first test level. Confirm access and construction depth before adding an occupied level.',
  levelStudy:'Start at the measured world floor elevation. Retain existing levels until slab, structure and service depth are resolved in section.',
  clearanceTest:'Test 7.5 ft minimum clear height and approximately 10 ft clear width for the client open-field study. Obtain program-specific equipment and service clearances separately.',
  validateAfter:[op.test,'Compare actual floor and void geometry, source protections, all regional envelopes, original polygon and parcel. Re-evaluate the derivative independently; register a new version and its parent hash.'],
  postDevelopmentMeasurements:null};
}
