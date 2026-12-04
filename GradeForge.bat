@echo off
setlocal
cd /d "%~dp0"
title GradeForge
echo.
echo  GradeForge is starting. Your browser will open in a few seconds.
echo  Leave this window open while you use GradeForge. Close it to stop.
echo.
start "" cmd /c "timeout /t 6 >nul & start http://localhost:8000"
"python\python.exe" -m uvicorn gradeforge.app:app --port 8000
echo.
echo  GradeForge stopped. If it showed an error, take a screenshot of this window and send it to Claude.
pause
