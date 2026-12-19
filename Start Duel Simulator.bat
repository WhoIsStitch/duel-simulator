@echo off
cd /d "%~dp0"
echo Keep this window open while you play. Close it to stop.
start "" http://localhost:8790
python tools\serve.py --lan
pause
