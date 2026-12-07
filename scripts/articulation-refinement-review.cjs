const {digest}=require('./articulation-refinement-solids.cjs');
// The approved evaluators and the review receive the very same Boolean
// boundary. Re-unioning later may retriangulate coplanar faces differently.
function reviewTopology(meshes,boundary){
 const coords=new Map();let offset=0;
 for(const m of meshes){const p=m.positions;for(let i=0;i<p.length;i+=3)coords.set(p.slice(i,i+3).map(Math.fround).join('/'),offset++);}
 const refs=[],extra=[],p=boundary.positions;
 for(let i=0;i<p.length;i+=3){const xyz=p.slice(i,i+3).map(Math.fround),v=coords.get(xyz.join('/'));refs.push(v===undefined?-1-extra.length/3:v);if(v===undefined)extra.push(...xyz);}
 const hash=digest(Buffer.concat([Buffer.from(Float32Array.from(p).buffer),Buffer.from(Uint32Array.from(boundary.indices).buffer)]));
 return {refs,extra,indices:boundary.indices,hash};
}
module.exports={reviewTopology};
