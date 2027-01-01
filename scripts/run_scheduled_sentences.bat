@echo off
rem =============================================================
rem Генератор студийного аудио 2 688 предложений Gemini TTS
rem Трехмодельный каскад: 3.8-lite + 3.8-flash + 3.1 (до 300 фраз/сутки)
rem =============================================================
cd /d "c:\Users\azrie\Documents\antigravity\goofy-maxwell"
if not exist "logs" mkdir "logs"

rem =============================================================
rem Генерация оставшихся несгенерированных фраз (до 300/сутки).
rem Принудительный --force-water убран (исправление "майим" уже в HEAD, коммит b3904b7b;
rem повторный синтез нарушал R-27 Zero-Waste Quota Policy).
rem =============================================================
echo [%date% %time%] === Генерация оставшихся фраз (до 300) === >> "logs\gemini_tts_batch.log" 2>&1
"C:\Users\azrie\scoop\apps\nodejs-lts\current\node.exe" scripts\generate_all_gemini_sentences.cjs --limit=300 >> "logs\gemini_tts_batch.log" 2>&1
echo [%date% %time%] === Завершение работы батча === >> "logs\gemini_tts_batch.log" 2>&1
echo. >> "logs\gemini_tts_batch.log" 2>&1
