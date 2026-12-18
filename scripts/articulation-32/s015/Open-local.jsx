#target indesign
// Open a portable layout beside its local graphics. Leave saving to the designer.
(function() {
    var root=File($.fileName).parent, files=root.getFiles("*.indd");
    for(var k=0;k<files.length;k++){
        var d=app.open(files[k]);
        for(var i=0;i<d.links.length;i++){
            var l=d.links[i],local=File(root.fsName+"/Links/"+l.name);
            if(!local.exists) throw Error("Missing "+l.name);
            if(l.status==LinkStatus.LINK_MISSING || File(l.filePath).fsName!==local.fsName)l.relink(local);
            if(d.links[i].status==LinkStatus.LINK_OUT_OF_DATE)d.links[i].update();
            if(d.links[i].status!=LinkStatus.NORMAL)throw Error(l.name);
        }
    }
})();
