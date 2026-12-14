#target indesign
// Open the document in this extraction and bind only its own illustrations.
(function(){
 var dir=File($.fileName).parent, files=dir.getFiles("*.indd");
 if(files.length!=1)throw Error("Extract one package into its own folder.");
 var doc=app.open(files[0]);
 for(var i=0;i<doc.links.length;i++){
  var f=File(dir.fsName+"/Links/"+doc.links[i].name);
  if(!f.exists)throw Error(f.name);
  if(doc.links[i].status===LinkStatus.LINK_MISSING||File(doc.links[i].filePath).fsName!==f.fsName)doc.links[i].relink(f);
  if(doc.links[i].status===LinkStatus.LINK_OUT_OF_DATE)doc.links[i].update();
  if(doc.links[i].status!==LinkStatus.NORMAL||File(doc.links[i].filePath).fsName!==f.fsName)throw Error("Check "+f.name);
 }
})();
