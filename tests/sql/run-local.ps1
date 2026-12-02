param([string]$PgBin='C:\Program Files\PostgreSQL\16\bin',[int]$Port=55439)
$ErrorActionPreference='Stop'
$env:PGHOST='127.0.0.1';$env:PGPORT=[string]$Port;$env:PGUSER='quiver_test';$env:PGDATABASE='postgres'
$project=Split-Path (Split-Path $PSScriptRoot)
& "$PgBin\psql.exe" -X -v ON_ERROR_STOP=1 -f "$PSScriptRoot\bootstrap-local.sql"
if($LASTEXITCODE){throw 'Bootstrap failed'}
& "$PgBin\psql.exe" -X -v ON_ERROR_STOP=1 -f "$PSScriptRoot\bootstrap-source-fixture.sql"
if($LASTEXITCODE){throw 'Source fixture bootstrap failed'}
foreach($migration in Get-ChildItem -LiteralPath "$project\supabase\migrations" -Filter *.sql | Sort-Object Name){
 & "$PgBin\psql.exe" -X -v ON_ERROR_STOP=1 -f $migration.FullName
 if($LASTEXITCODE){throw "Migration failed: $($migration.Name)"}
}
& "$PgBin\psql.exe" -X -v ON_ERROR_STOP=1 -f "$PSScriptRoot\intelligence-regression.sql"
if($LASTEXITCODE){throw 'Regression failed'}
& "$PgBin\psql.exe" -X -v ON_ERROR_STOP=1 -f "$PSScriptRoot\source-updater-regression.sql"
if($LASTEXITCODE){throw 'Regression failed'}
& "$PgBin\psql.exe" -X -v ON_ERROR_STOP=1 -f "$PSScriptRoot\access-source-regression.sql"
if($LASTEXITCODE){throw 'Access/source regression failed'}
