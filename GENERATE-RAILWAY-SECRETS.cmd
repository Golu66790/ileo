@echo off
setlocal
echo ====================================================
echo SHADOW STORE - NEW INSTALLATION SECRET GENERATOR
echo ====================================================
echo ONLY for a NEW installation with no previous database.
echo If the bot has an existing database, KEEP its existing STOCK_KEY.
echo This never uploads or saves any secrets to GitHub.
choice /C YN /M "Generate new secrets and copy them to the clipboard"
if errorlevel 2 exit /b 0
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $r=[System.Security.Cryptography.RandomNumberGenerator]::Create(); try { $a=New-Object byte[] 32; $b=New-Object byte[] 32; $r.GetBytes($a); $r.GetBytes($b); $password=[BitConverter]::ToString($a).Replace('-','').ToLowerInvariant(); $key=[BitConverter]::ToString($b).Replace('-','').ToLowerInvariant(); $text=('ADMIN_PASSWORD='+$password+[Environment]::NewLine+'STOCK_KEY='+$key); Set-Clipboard -Value $text; Write-Host 'Secrets copied. Open Railway > service > Variables > Raw Editor and paste. Save the values in your private password manager before clearing clipboard. Do NOT paste them in GitHub or chat.' } finally { $r.Dispose() }"
if errorlevel 1 echo Secret generation failed. Read the error above.
pause
