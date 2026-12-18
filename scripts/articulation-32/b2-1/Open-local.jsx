#target indesign
// Open the N072 IDMLs in this extracted folder, bind their graphics to ./Links, save INDD beside them and export PDF; writes check.txt.
(function(){
 var dir=File($.fileName).parent, files=dir.getFiles("*.idml"), log=[];
 var old=app.scriptPreferences.userInteractionLevel; app.scriptPreferences.userInteractionLevel=UserInteractionLevels.NEVER_INTERACT;
 try{ for(var h=0;h<files.length;h++){ var doc=app.open(files[h],true), name=decodeURI(files[h].name).replace(/\.idml$/i,""), a=[name];
  for(var i=0;i<doc.links.length;i++){ var l=doc.links[i], f=File(dir.fsName+"/Links/"+l.name); if(!f.exists){a.push("MISSING "+l.name);continue;}
   if(l.status==LinkStatus.LINK_MISSING||File(l.filePath).fsName!==f.fsName) l.relink(f); l=doc.links[i]; if(l.status==LinkStatus.LINK_OUT_OF_DATE) l.update();
   if(doc.links[i].status!=LinkStatus.NORMAL) a.push("LINK "+l.name+" "+doc.links[i].status); }
  for(i=0;i<doc.fonts.length;i++) a.push(doc.fonts[i].name+" "+(doc.fonts[i].status==FontStatus.INSTALLED?"installed":"MISSING"));
  doc.recompose(); var over=0; for(i=0;i<doc.textFrames.length;i++) if(doc.textFrames[i].overflows) over++;
  a.push(doc.links.length+" links"); a.push(doc.textFrames.length+" frames, "+over+" overset"); a.push(doc.paragraphStyles.length+" paragraph styles");
  for(i=0;i<doc.allGraphics.length;i++){var g=doc.allGraphics[i]; if(g.constructor.name=="Image") a.push("ppi "+g.effectivePpi);}
  doc.save(File(dir.fsName+"/"+name+".indd")); doc.exportFile(ExportFormat.PDF_TYPE, File(dir.fsName+"/"+name+"-indesign.pdf"), false, app.pdfExportPresets.itemByName("[High Quality Print]"));
  doc.close(SaveOptions.NO); log.push(a.join(" | ")); } }
 finally{ app.scriptPreferences.userInteractionLevel=old; }
 var r=File(dir.fsName+"/check.txt"); r.encoding="UTF-8"; r.open("w"); r.write(log.join("\n")); r.close(); alert(log.join("\n"));
})();
