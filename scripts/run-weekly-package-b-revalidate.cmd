@echo off
setlocal
set "LOCALAPPDATA=F:\HakkutsuLAB\workspace\Users\DELL\AppData\Local"
set "TEMP=F:\HakkutsuLAB\migration\tmp"
set "TMP=F:\HakkutsuLAB\migration\tmp"
cd /d "F:\HakkutsuLAB\workspace\Users\DELL\projects\amateur-lab"
"F:\HakkutsuLAB\runtime\nodejs\node.exe" "F:\HakkutsuLAB\migration\scripts\package-b-revalidate.mjs" full
exit /b %errorlevel%
