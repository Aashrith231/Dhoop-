# Builds and verifies the same bundle used by the SAM demo, without AWS credentials.
$ErrorActionPreference='Stop'
$env:SAM_CLI_TELEMETRY='0'
$env:AWS_EC2_METADATA_DISABLED='true'
$env:__SAM_CLI_APP_DIR=Join-Path (Get-Location) 'tmp/sam-home'
$cli=if(Test-Path './tmp/sam-venv/Scripts/sam.exe'){'./tmp/sam-venv/Scripts/sam.exe'}else{'sam'}
node aws/bundle.mjs
if($LASTEXITCODE){throw 'Lambda bundle failed'}
& $cli validate --lint --template-file aws/template.yaml --region ap-south-1
if($LASTEXITCODE){throw 'AWS SAM validation failed'}
& $cli build --template-file aws/template.yaml --region ap-south-1
if($LASTEXITCODE){throw 'AWS SAM build failed'}
