(function(root,verify){
    var log=[], dir=Folder(root), names=dir.getFiles("*.idml");
    if(verify) names=names.concat(dir.getFiles("*.indd"));
    var old=app.scriptPreferences.userInteractionLevel,doc=null;
    app.scriptPreferences.userInteractionLevel=UserInteractionLevels.NEVER_INTERACT;
    var result=File(root+"/check.txt");
    function check(b,txt){if(!b)throw Error(txt);}
    function isNone(v){return v.name=="None" || v.name=="[None]" || v.id==doc.swatches[0].id;}
    function noEffect(obj) {
        var tr=obj.transparencySettings;
        check(!tr.outerGlowSettings.applied && !tr.innerGlowSettings.applied,"glow");
        check(tr.dropShadowSettings.mode===ShadowMode.NONE,"shadow");
        check(tr.blendingSettings.opacity===100,"opacity");
    }
    function out(file){
        doc.exportFile(ExportFormat.PDF_TYPE,File(root+"/"+file+".pdf"),false,app.pdfExportPresets.itemByName("[High Quality Print]"));
    }
    try{
        check(names.length==(verify?6:3),"wrong layout count");
        for(var h=0;h<names.length;h++){
            doc=app.open(names[h],false);
            check(doc.pages.length==1,"pages");
            log.push(names[h].name+"   "+doc.documentPreferences.pageWidth+" x "+doc.documentPreferences.pageHeight+" pt");
            var i,l,f,a=[],fix=0;
            for(i=0;i<doc.links.length;i++){
                l=doc.links[i]; f=File(root+"/Links/"+l.name);check(f.exists,"missing "+l.name);
                if(l.status==LinkStatus.LINK_MISSING || File(l.filePath).fsName!=f.fsName){
                    if(verify) throw Error("Not portable "+l.name);
                    l.relink(f);fix++;
                }
                if(doc.links[i].status==LinkStatus.LINK_OUT_OF_DATE)doc.links[i].update();
                check(doc.links[i].status==LinkStatus.NORMAL,"bad link "+l.name);
            }
            for(i=0;i<doc.fonts.length;i++){
                var font=doc.fonts[i];check(font.status==FontStatus.INSTALLED,"font missing "+font.name);
                if(a.join(" ").indexOf(font.name)<0)a.push(font.name);
            }
            log.push(a.join(", ")+" installed");
            doc.recompose();
            var paraCount=0;
            for(i=0;i<doc.textFrames.length;i++){
                var fr=doc.textFrames[i],story=fr.parentStory;
                check(!fr.overflows,"overset "+fr.contents);
                check(isNone(fr.fillColor)&&isNone(fr.strokeColor)&&fr.strokeWeight==0,"frame paint "+fr.contents);
                noEffect(fr);
                for(var q=0;q<story.paragraphs.length;q++){
                    var pa=story.paragraphs[q];
                    check(pa.paragraphShadingOn===false && !pa.paragraphBorderOn,"paragraph background "+pa.contents);paraCount++;
                }
            }
            var ppi=[];
            for(i=0;i<doc.allGraphics.length;i++){
                var g=doc.allGraphics[i];
                if(g.constructor.name=="Image"){ppi.push(g.effectivePpi[0]);check(g.effectivePpi[0]>=300,"resolution");}
                else if(g.constructor.name=="PDF"){check(g.pdfAttributes.transparentBackground,"PDF background");}
            }
            log.push(doc.links.length+" links local, "+fix+" relinked. Effective ppi "+ppi.join(", "));
            log.push(doc.textFrames.length+" live frames, 0 overset, all unfilled, stroke None, no shadows or glow, "+paraCount+" paragraphs without shading");
            if(!verify)doc.save(File(root+"/"+names[h].name.replace(".idml",".indd")));
            var target=(verify?"test":"build")+names[h].name.slice(5,7)+names[h].name.slice(-4);
            out(target);
            if(verify){
                var layer=doc.layers.itemByName("Text");
                check(layer.isValid,"Missing text layer");
                layer.visible=false;out(target+"-underlay");
            }
            doc.close(SaveOptions.NO);doc=null;
        }
        log.push("PASS");
    }catch(err){log.push("ERROR line "+err.line+" "+err.message);}
    finally{
        if(doc)doc.close(SaveOptions.NO);
        app.scriptPreferences.userInteractionLevel=old;
        result.encoding="UTF-8";result.open("w");result.write(log.join("\n"));result.close();
    }
    return log.join("\n");
})
