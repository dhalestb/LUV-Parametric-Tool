const fs=require('node:fs'),sharp=require('sharp'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process')
const out='output/Miami Site Typologies/',dir='public/presentation-assets/',manifest=dir+'index.json'
const list=fs.readdirSync(out).filter(f=>/^0\d - .*\.pdf$/.test(f)).sort()
assert.equal(list.length,7)
async function run(){
 const additions=[]
 for(const pdf of list){
  const name=pdf.slice(5,-4),slug=name.toLowerCase().replaceAll(' ','-')
  const web='miami-site-'+slug+'.webp'
  const ppm=execFileSync(process.argv[2],['-r','72','-singlefile',out+pdf],{maxBuffer:70000000})
  const header=ppm.subarray(0,70).toString('ascii').match(/^P6\s+7407\s+2160\s+255\s/)
  assert(header)
  const raster=sharp(ppm.subarray(header[0].length),{raw:{width:7407,height:2160,channels:3}})
  const jpg=await raster.clone().withMetadata({density:300}).jpeg({quality:97,chromaSubsampling:'4:4:4'}).toFile(out+pdf.slice(0,-4)+'.jpg')
  const site=await raster.clone().resize(3200,933,{fit:'fill'}).webp({lossless:true,effort:3}).toFile(out+web)
  console.log(name,jpg.width,jpg.height,site.width,site.height)
  if(pdf.startsWith('01'))continue
  fs.copyFileSync(out+web,dir+web)
  additions.push({id:'pdf-miami-site-'+slug,title:name+' · Miami Site Rules',url:'/presentation-assets/'+web})
 }
 const original=fs.readFileSync(manifest,'utf8'),a=JSON.parse(original)
 const after='pdf-stepped-amphitheater-site'
 for(const [arr,format] of [[a.boards,({id,title})=>({id,title})],[a.pdfs,({id,url})=>({id,url})],[a.tabOrder,o=>o.id],[a.tabGroups[2],o=>o.id]]){
  const key=o=>o.id||o,idx=arr.findIndex(o=>key(o)===after)
  assert(idx>=0)
  const extra=additions.filter(o=>!arr.some(x=>key(x)===o.id))
  arr.splice(idx+1,0,...extra.map(format))
 }
 fs.writeFileSync(manifest,JSON.stringify(a)+(original.endsWith('\n')?'\n':''))
}
run()
