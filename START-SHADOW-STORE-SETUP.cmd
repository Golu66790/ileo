@echo off
setlocal
set "SHADOW_SETUP_DIR=%~dp0"
set "SHADOW_ZIP_ARG=%~1"
echo SHADOW STORE V3.2 - Extract and publish to GitHub
echo Keep this launcher and the official V3.2 ZIP in the same Downloads folder.
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $expected='3DBEFE8FF5C648A6994B06D24DFAC1CDB80C3EFBDCC0565F2DBEF88C3B9125DE'; $zip=$null; if($env:SHADOW_ZIP_ARG){$zip=Get-Item -LiteralPath $env:SHADOW_ZIP_ARG} else {$zip=Get-ChildItem -LiteralPath $env:SHADOW_SETUP_DIR -Filter 'Shadow-Store-Railway-FIXED-V3.2*.zip' -File | Where-Object {(Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash -eq $expected} | Select-Object -First 1}; if(-not $zip){throw 'Download the matching V3.2 ZIP into the same folder or drag the ZIP onto this launcher.'}; if((Get-FileHash -LiteralPath $zip.FullName -Algorithm SHA256).Hash -ne $expected){throw 'Unexpected ZIP content. Use the original downloaded V3.2 package.'}; $destination=Join-Path $env:LOCALAPPDATA ('ShadowStoreSetup\V3.2-'+[Guid]::NewGuid().ToString('N')); New-Item -ItemType Directory -Path $destination -Force | Out-Null; Expand-Archive -LiteralPath $zip.FullName -DestinationPath $destination; if(-not (Test-Path -LiteralPath (Join-Path $destination 'package.json'))){throw 'package.json missing after extraction'}; Write-Host ('Extracted to: '+$destination); Push-Location $destination; try { & (Join-Path $destination 'UPLOAD-TO-GITHUB.cmd'); $result=$LASTEXITCODE; if($result -eq 0){$answer=Read-Host 'NEW store only: generate required Railway secrets now? (Y/N)'; if($answer -match '^[Yy]$'){& (Join-Path $destination 'GENERATE-RAILWAY-SECRETS.cmd')}}; exit $result } finally {Pop-Location}"
set "RESULT=%ERRORLEVEL%"
if not "%RESULT%"=="0" (
  echo Setup stopped. Review the message above and run again.
  pause
)
exit /b %RESULT%
