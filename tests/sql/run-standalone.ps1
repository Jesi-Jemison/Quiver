param([string]$PgBin='C:\Program Files\PostgreSQL\16\bin',[Parameter(Mandatory=$true)][string]$Cluster,[switch]$ApplyMigrations)
$ErrorActionPreference='Stop'
$project=Split-Path (Split-Path $PSScriptRoot)
if(-not (Test-Path (Join-Path $Cluster 'PG_VERSION'))){throw 'Initialize a disposable local PostgreSQL cluster first.'}
if(Test-Path (Join-Path $Cluster 'postmaster.pid')){throw 'Stop the disposable cluster before using standalone mode.'}
$scripts=@()
if($ApplyMigrations){$scripts+=Join-Path $PSScriptRoot 'bootstrap-local.sql';$scripts+=Join-Path $PSScriptRoot 'bootstrap-source-fixture.sql';$scripts+=(Get-ChildItem "$project\supabase\migrations\*.sql" | Sort-Object Name).FullName}
$scripts+=Join-Path $PSScriptRoot 'intelligence-regression.sql'
$scripts+=Join-Path $PSScriptRoot 'guarded-admin-regression.sql'
$scripts+=Join-Path $PSScriptRoot 'lab-regression.sql'
$scripts+=Join-Path $PSScriptRoot 'source-updater-regression.sql'
$scripts+=Join-Path $PSScriptRoot 'swfa-rating-regression.sql'
$scripts+=Join-Path $PSScriptRoot 'access-source-regression.sql'
foreach($script in $scripts){
 # Standalone -j uses a blank line as a statement delimiter, even inside a
 # dollar-quoted function. Remove blank lines while retaining line comments.
 $sql=Get-Content -LiteralPath $script -Raw
 if((Split-Path $script -Leaf) -eq 'guarded-admin-regression.sql'){
  $startAt=$sql.IndexOf('begin;')+6
  $sql=$sql.Substring(0,$startAt)+"`n"+(Get-Content (Join-Path $PSScriptRoot 'guarded-admin-fixture-data.sql') -Raw)+$sql.Substring($startAt)
 }
 $sql=$sql -replace '\r?\n(?:[\t ]*\r?\n)+',"`n"
 $result=$sql | & "$PgBin\postgres.exe" --single -j -D $Cluster postgres 2>&1
 if($result | Select-String 'ERROR:|FATAL:|PANIC:'){$result | Select-String 'ERROR:|FATAL:|PANIC:|DETAIL:|CONTEXT:|QUERY:';throw "SQL validation failed: $script"}
 Write-Output ('PASS '+(Split-Path $script -Leaf))
}
