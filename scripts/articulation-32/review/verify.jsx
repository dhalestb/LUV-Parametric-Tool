function verifyProduction32(base,check){
 var old=app.scriptPreferences.userInteractionLevel,units=app.scriptPreferences.measurementUnit,log=[];
 try{
 app.scriptPreferences.userInteractionLevel=UserInteractionLevels.NEVER_INTERACT;
 app.scriptPreferences.measurementUnit=MeasurementUnits.POINTS;
 for(var j=0;j<2;j++){
 var dir=Folder(base+(j?'/posters':'/packet')), files=dir.getFiles('*.idml'), doc=null;
 if(files.length!==1 || (check && dir.getFiles('*.indd').length!==1))throw Error('Check the files in '+dir.fsName);
 if(check)files=files.concat(dir.getFiles('*.indd'));
 for(var h=0;h<files.length;h++){
 try{
 var file=files[h],name=decodeURI(file.name).replace(/\.[^.]+$/,'');
 doc=null;
 if(!check && (File(dir.fsName+'/'+name+'.indd').exists || File(dir.fsName+'/'+name+'.pdf').exists))throw Error('Use a fresh package folder');
 doc=app.open(file,false);
 var a=[file.name,doc.pages[0].bounds,doc.paragraphStyles.length+' styles',doc.swatches.length+' swatches',doc.textFrames.length+' frames',doc.links.length+' links'];
 for(var k=0;k<doc.links.length;k++){
 var l=doc.links[k], asset=File(dir.fsName+'/Links/'+l.name);
 if(!asset.exists)throw Error(l.name);
 if(l.status==LinkStatus.LINK_MISSING||File(l.filePath).fsName!==asset.fsName){
 l.relink(asset);}
 if(doc.links[k].status==LinkStatus.LINK_OUT_OF_DATE)doc.links[k].update();
 if(File(doc.links[k].filePath).fsName!==asset.fsName||doc.links[k].status!=LinkStatus.NORMAL)a.push('LINK ERROR '+l.name);
 }
 for(k=0;k<doc.fonts.length;k++)a.push(doc.fonts[k].name+' '+(doc.fonts[k].status==FontStatus.INSTALLED?'installed':'MISSING'));
 doc.recompose();
 for(k=0;k<doc.allGraphics.length;k++){var gr=doc.allGraphics[k];if(gr.constructor.name=='Image')a.push('ppi '+gr.effectivePpi);}

 for(k=0;k<doc.textFrames.length;k++){
 var f=doc.textFrames[k];if(f.overflows)a.push('OVERFLOW '+f.contents.slice(0,28));
 if(f.lines.length&&f.characters.length&&f.characters[0].appliedFont.fontFamily=='Changeling Neo')a.push(f.contents.slice(0,10)+' '+f.lines[0].baseline+' '+f.characters[0].pointSize);
 }
 if(!check){
 doc.save(File(dir.fsName+'/'+name+'.indd'));
 doc.exportFile(ExportFormat.PDF_TYPE,File(dir.fsName+'/'+name+'.pdf'),false,app.pdfExportPresets.itemByName('[High Quality Print]'));
 }
 log.push(a.join(' | '));
 }catch(e){log.push('FAILED '+e+' at '+e.line)}finally{if(doc&&doc.isValid)doc.close(SaveOptions.NO)}
 }
 }
 }finally{app.scriptPreferences.measurementUnit=units;app.scriptPreferences.userInteractionLevel=old}
 return log.join('\n');
}
var reviewBase=Folder.selectDialog("Select the folder containing packet and posters");
if(reviewBase){
 var makeNative=confirm("Create native INDD and PDF files from IDML in a fresh folder? Choose No for verification only.",true);
 alert(verifyProduction32(reviewBase.fsName,!makeNative));
}
