$ErrorActionPreference='Stop'
$verify=$args[0] -eq 'verify'
$rel=if ($verify) {'tmp/s015-review/extracted/S015'} else {'tmp/s015-review/package'}
$base=(Resolve-Path $rel).Path.Replace('\','/')
$js=Get-Content -Raw -LiteralPath 'scripts/articulation-32/b2-1/Open-local.jsx'
$js=$js.Replace('#target indesign','').Replace('File($.fileName).parent',('Folder("'+$base+'")')).Replace('app.open(files[h],true)','app.open(files[h],false)').Replace('alert(log.join','return log.join')
if ($verify){
 $js=$js.Replace('files=dir.getFiles("*.idml")','files=dir.getFiles("*.indd").concat(dir.getFiles("*.idml"))')
 $js=$js.Replace('if(l.status==LinkStatus.LINK_MISSING','if(l.status==LinkStatus.LINK_MISSING')
 $js=$js.Replace('l.relink(f);','{a.push("relinked "+l.name); l.relink(f);}')
 $js=$js.Replace('doc.save(File(dir.fsName+"/"+name+".indd")); doc.exportFile(ExportFormat.PDF_TYPE, File(dir.fsName+"/"+name+"-indesign.pdf"), false, app.pdfExportPresets.itemByName("[High Quality Print]"));','a.push("checked "+files[h].name);')
 $js=$js.Replace('if(doc.links[i].status!=LinkStatus.NORMAL)','if(File(doc.links[i].filePath).fsName!==f.fsName || doc.links[i].status!=LinkStatus.NORMAL)')
}
$js=$js.Replace('return log.join("\n"));','return log.join("\n");')
$app=New-Object -ComObject InDesign.Application.2027
Write-Output $app.Version
$app.DoScript('try{'+$js+'}catch(err){"Error "+err.line+" "+err.message}',1246973031)
