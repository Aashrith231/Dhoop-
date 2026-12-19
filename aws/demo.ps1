$ErrorActionPreference='Stop'
& ./aws/start-local-db.ps1
& ./aws/sam-build.ps1
npm run build
if($LASTEXITCODE){throw 'Frontend build failed'}
$env:DHOOP_SAM='1'
node node_modules/vite/bin/vite.js preview --host localhost --port 4173 --strictPort
