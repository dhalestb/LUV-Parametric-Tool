$ErrorActionPreference='Stop'
$verify=$args[0] -eq 'verify'
$dir=if($verify){'tmp/s015-stair-review/test/S015'}else{'tmp/s015-stair-review/layout'}
$base=(Resolve-Path $dir).Path.Replace('\','/')
$scriptText=Get-Content 'scripts/articulation-32/s015-coordination/layout.jsx' -Raw
$code=$scriptText+'("'+$base+'",'+$verify.ToString().ToLowerInvariant()+');'
$app=New-Object -ComObject InDesign.Application.2027
Write-Output $app.Version
$local=(Resolve-Path 'tmp/s015-stair-review/layout/Links').Path
$parent=(Resolve-Path 'tmp/s015-stair-review/layout').Path
if ($verify -and ($local -ne (Join-Path $parent 'Links') -or (Test-Path (Join-Path $parent 'Links.off')))) {throw 'Unexpected location'}
if ($verify) { Rename-Item -LiteralPath $local -NewName 'Links.off' }
try {
 if ($verify -and (Test-Path -LiteralPath $local)) {throw 'Original links still accessible'}
 $answer=$app.DoScript($code,1246973031)
 Write-Output $answer
 if ($answer -notmatch 'PASS') {throw 'Preflight needs attention'}
} finally {
 if ($verify) { Rename-Item -LiteralPath (Join-Path $parent 'Links.off') -NewName 'Links' }
}
