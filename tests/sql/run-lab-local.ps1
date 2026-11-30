param([string]$PgBin='C:\Program Files\PostgreSQL\18\bin',[int]$Port=55443,[string]$User='postgres')
$ErrorActionPreference='Stop'
# Existing disposable local database with migrations applied. Never use hosted data.
& "$PgBin\psql.exe" -X -h 127.0.0.1 -p $Port -U $User -d postgres -v ON_ERROR_STOP=1 -f "$PSScriptRoot\lab-regression.sql"
if($LASTEXITCODE){throw 'Lab security and workflow regression failed'}
