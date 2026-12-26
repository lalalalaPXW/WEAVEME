@echo off
setlocal
cd /d "%~dp0" || exit /b 1
node.exe -e "process.exit(Number(process.versions.node.split('.')[0])>=24?0:1)"
if errorlevel 1 goto missing
python.exe -c "import sys;sys.exit(sys.version_info[:2] < (3,11))"
if errorlevel 1 goto fallback
python.exe -X utf8 reconstruction\launch.py %*
goto done
:fallback
py.exe -3 -X utf8 reconstruction\launch.py %*
:done
if errorlevel 1 goto missing
exit /b 0
:missing
echo Check Node.js 24 and Python 3.12. See START-HERE.txt for setup.
if /i "%~1" NEQ "--no-open" pause
exit /b 1
