// The Interface - Assignment 4 presentation packages.
// Run in InDesign: Window > Utilities > Scripts, right-click a folder > Reveal in Explorer, copy this file there, double-click it.
// (Or File > Scripts > Other Script... in recent versions.)
// For every .idml under public/architectural-articulation/presentation/v1 it opens the package, updates and re-finds links,
// records missing fonts and links, saves the native .indd beside it and exports <name>-indesign.pdf at the physical page size.
// Nothing outside that folder is written. The report is presentation/v1/indesign-report.txt.
#target indesign
(function () {
    var root = File($.fileName).parent.parent.parent.parent;
    var base = Folder(root.fsName + "/public/architectural-articulation/presentation/v1");
    if (!base.exists) { base = Folder.selectDialog("Select presentation/v1"); if (!base) return; }
    var old = app.scriptPreferences.userInteractionLevel; app.scriptPreferences.userInteractionLevel = UserInteractionLevels.NEVER_INTERACT;
    var lines = ["InDesign " + app.version + "  " + new Date()];
    var folders = base.getFiles(function (f) { return f instanceof Folder; });
    for (var i = 0; i < folders.length; i++) {
        var files = folders[i].getFiles("*.idml");
        for (var j = 0; j < files.length; j++) {
            var name = decodeURI(files[j].name).replace(/\.idml$/i, "");
            try {
                var doc = app.open(files[j], true), missingLinks = [], missingFonts = [], k;
                for (k = 0; k < doc.links.length; k++) {
                    var l = doc.links[k];
                    if (l.status == LinkStatus.LINK_MISSING) {            // look beside the package before giving up
                        var tries = [folders[i].fsName + "/links/" + l.name, base.parent.parent.fsName + "/production-3.2/v1/illustrations/" + l.name];
                        for (var t = 0; t < tries.length; t++) { if (File(tries[t]).exists) { l.relink(File(tries[t])); break; } }
                    }
                    l = doc.links[k];
                    if (l.status == LinkStatus.LINK_OUT_OF_DATE) l.update();
                    if (doc.links[k].status == LinkStatus.LINK_MISSING) missingLinks.push(doc.links[k].name);
                }
                for (k = 0; k < doc.fonts.length; k++) if (doc.fonts[k].status != FontStatus.INSTALLED) missingFonts.push(doc.fonts[k].name);
                var p = doc.pages[0].bounds;
                doc.save(File(folders[i].fsName + "/" + name + ".indd"));
                var pdf = "not exported";
                try { doc.exportFile(ExportFormat.PDF_TYPE, File(folders[i].fsName + "/" + name + "-indesign.pdf"), false, app.pdfExportPresets.itemByName("[High Quality Print]")); pdf = "exported"; } catch (e2) { pdf = "PDF export failed: " + e2; }
                lines.push(name + " | page " + (p[3] - p[1]) + " x " + (p[2] - p[0]) + " pt | links " + doc.links.length + ", missing " + missingLinks.length + (missingLinks.length ? " (" + missingLinks.join(", ") + ")" : "")
                    + " | fonts missing " + missingFonts.length + (missingFonts.length ? " (" + missingFonts.join(", ") + ")" : "") + " | text frames " + doc.textFrames.length + " | paragraph styles " + doc.paragraphStyles.length + " | swatches " + doc.swatches.length + " | indd saved | pdf " + pdf);
                doc.close(SaveOptions.YES);
            } catch (e) { lines.push(name + " | FAILED: " + e); }
        }
    }
    app.scriptPreferences.userInteractionLevel = old;
    var rep = File(base.fsName + "/indesign-report.txt"); rep.encoding = "UTF-8"; rep.open("w"); rep.write(lines.join("\n")); rep.close();
    alert(lines.join("\n"));
})();
