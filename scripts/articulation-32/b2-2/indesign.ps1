$ErrorActionPreference='Stop'
$base = (Resolve-Path 'tmp/b2-2/package').Path.Replace('\','/')
$js = Get-Content -Raw -LiteralPath 'scripts/articulation-32/b2-1/Open-local.jsx'
$js = $js.Replace('#target indesign','').Replace('File($.fileName).parent', ('Folder("'+$base+'")')).Replace('app.open(files[h],true)','app.open(files[h],false)').Replace('alert(log.join','return log.join')

$app=New-Object -ComObject InDesign.Application.2027
Write-Output $app.Version
$app.DoScript('try{'+$js+'}catch(err){"Error "+err.line+" "+err.message}',1246973031)
Get-Content -LiteralPath (Join-Path $base 'check.txt')

