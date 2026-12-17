<#
 api_regen.ps1 - regenerate the L2Swarm scripting API reference from the installed L2Swarm.exe.
 READ-ONLY: loads L2Swarm.exe via reflection in a CHILD powershell.exe (never runs its UI/main),
 writes NEW files only (existing outputs for the same version are not overwritten unless -Force).
 Usage:  powershell -NoProfile -File docs\plan\tools\api_regen.ps1 [-Dir C:\RainbowControl\l2\L2Swarm] [-Out <docs\js-api>] [-Force]
 Outputs (in docs\js-api\):
   help_<ver>\*.html + *.txt   embedded help pages (L2Swarm.Resources.JsApiDocs.*), plus Frame.js / FrameGlobal.js / Events.js
   host-methods_<ver>.html/.txt  JsHostMethodReference.Html (the official method index)
   globalscript-api_<ver>.html/.txt  GlobalScriptApiReference.Html
   types_<ver>.txt             full public member dump (methods, props, fields, events) of every JS-visible type
 Then diff against the previous host-methods_<oldver>.txt / host-methods.txt and update docs\requirements\api.md.
#>
param([string]$Dir='C:\RainbowControl\l2\L2Swarm',[string]$Out='',[switch]$Force,[switch]$Child)
if(-not $Out){$Out=Join-Path $Dir 'docs\js-api'}
if(-not $Child){
  & powershell.exe -NoProfile -File $PSCommandPath -Dir $Dir -Out $Out -Child $(if($Force){'-Force'})
  exit $LASTEXITCODE
}
$ErrorActionPreference='Continue'
$ver=(Get-Item (Join-Path $Dir 'L2Swarm.exe')).VersionInfo.FileVersion -replace '\.0$',''
# the exe's binding redirects are not honoured by powershell.exe: resolve any version of a sibling dll by simple name
$script:resolving=@{}
[AppDomain]::CurrentDomain.add_AssemblyResolve([ResolveEventHandler]{param($s,$a)
  $n=($a.Name -split ',')[0]; if($n -eq 'L2Swarm' -or $script:resolving[$n]){return $null}
  $p=Join-Path $Dir ($n+'.dll'); if(-not (Test-Path $p)){return $null}
  $script:resolving[$n]=$true; try{return [Reflection.Assembly]::LoadFrom($p)}finally{$script:resolving[$n]=$false} })
$asm=[Reflection.Assembly]::LoadFrom((Join-Path $Dir 'L2Swarm.exe'))
$types=try{$asm.GetTypes()}catch{$_.Exception.Types|?{$_}}
function Save($path,$text){ if((Test-Path $path) -and -not $Force){Write-Host "skip (exists) $path";return}; New-Item -ItemType Directory -Force (Split-Path $path) | Out-Null; [IO.File]::WriteAllText($path,$text,(New-Object Text.UTF8Encoding $false)); Write-Host "wrote $path" }
function Strip($h){ $h=[regex]::Replace($h,'(?is)<(script|style).*?</\1>',''); $h=[regex]::Replace($h,'(?i)<br\s*/?>|</(p|div|tr|h\d|li|pre|table)>',"`n"); $h=[regex]::Replace($h,'(?i)</t[dh]>',' | '); $h=[regex]::Replace($h,'<[^>]+>',''); $h=[System.Net.WebUtility]::HtmlDecode($h); [regex]::Replace($h,"\n\s*\n+","`n") }
# 1. embedded resources
$hd=Join-Path $Out "help_$ver"
foreach($n in $asm.GetManifestResourceNames()){
  if($n -match '^L2Swarm\.Resources\.JsApiDocs\.(.+)$'){
    $sr=New-Object IO.StreamReader($asm.GetManifestResourceStream($n),[Text.Encoding]::UTF8); $t=$sr.ReadToEnd(); $sr.Close()
    Save (Join-Path $hd $Matches[1]) $t
    Save (Join-Path $hd (($Matches[1] -replace '\.html$','')+'.txt')) (Strip $t)
  } elseif($n -in 'L2Swarm.Frame.js','L2Swarm.FrameGlobal.js','L2Swarm.Events.js'){
    $sr=New-Object IO.StreamReader($asm.GetManifestResourceStream($n),[Text.Encoding]::UTF8); $t=$sr.ReadToEnd(); $sr.Close()
    Save (Join-Path $hd ($n -replace '^L2Swarm\.','')) $t
  }
}
# 2. generated references (static Html properties)
foreach($tn in 'L2Swarm.JavaScript.JsHostMethodReference','L2Swarm.GlobalScripts.GlobalScriptApiReference'){
  $t=$asm.GetType($tn); if(-not $t){Write-Host "missing $tn";continue}
  try{ $pr=$t.GetProperty('Html',[Reflection.BindingFlags]'Static,Public,NonPublic'); $h=$pr.GetValue($null)
       $base=if($tn -like '*HostMethod*'){'host-methods'}else{'globalscript-api'}
       Save (Join-Path $Out "${base}_$ver.html") $h
       Save (Join-Path $Out "${base}_$ver.txt") ("(Generated "+(Get-Date -f yyyy-MM-dd)+" from $tn in L2Swarm.exe $ver)`n"+(Strip $h))
  }catch{Write-Host "FAILED $tn : $($_.Exception.InnerException.Message)"}
}
# 3. full member dump of JS-visible types (everything public in L2Swarm.* that is not compiler generated, plus ClearScript-relevant host types)
$bf=[Reflection.BindingFlags]'Public,Instance,Static,DeclaredOnly'
$sb=New-Object Text.StringBuilder
function TN($t){ if($t.IsGenericType){ ($t.Name -replace '`.*','')+'<'+(($t.GetGenericArguments()|%{TN $_}) -join ',')+'>' } else {$t.Name} }
foreach($t in ($types|?{$_.IsPublic -and $_.FullName -notmatch '[<>+]' -and $_.FullName -match '^L2Swarm\.(JavaScript|Scripting|Entities|Lineage|Core|Network|Packets|GlobalScripts|Mcp)?'}|sort FullName)){
  $kind=if($t.IsEnum){'enum'}elseif($t.IsInterface){'interface'}elseif($t.IsValueType){'struct'}else{'class'}
  [void]$sb.AppendLine("## $kind $($t.FullName)"+$(if($t.BaseType -and $t.BaseType.FullName -ne 'System.Object'){" : "+$t.BaseType.Name}))
  if($t.IsEnum){ [void]$sb.AppendLine('   '+(([Enum]::GetNames($t)|%{ "$_="+[int][Enum]::Parse($t,$_) }) -join ', ')); continue }
  foreach($m in $t.GetConstructors($bf)){ [void]$sb.AppendLine("   new($(($m.GetParameters()|%{ (TN $_.ParameterType)+' '+$_.Name }) -join ', '))") }
  foreach($m in $t.GetFields($bf)){ [void]$sb.AppendLine("   field $(TN $m.FieldType) $($m.Name)") }
  foreach($m in $t.GetProperties($bf)){ [void]$sb.AppendLine("   prop  $(TN $m.PropertyType) $($m.Name) {"+$(if($m.CanRead){'get;'})+$(if($m.CanWrite){'set;'})+'}') }
  foreach($m in $t.GetEvents($bf)){ [void]$sb.AppendLine("   event $(TN $m.EventHandlerType) $($m.Name)") }
  foreach($m in ($t.GetMethods($bf)|?{-not $_.IsSpecialName}|sort Name)){ [void]$sb.AppendLine("   $(if($m.IsStatic){'static '})$(TN $m.ReturnType) $($m.Name)($(($m.GetParameters()|%{ (TN $_.ParameterType)+' '+$_.Name+$(if($_.HasDefaultValue){' = '+$_.DefaultValue}) }) -join ', '))") }
}
Save (Join-Path $Out "types_$ver.txt") $sb.ToString()

