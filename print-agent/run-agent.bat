@echo off
echo Lancement de l'Agent d'Impression Eclipse...
cd /d %~dp0
if not exist node_modules (
    echo Installation des dependances...
    npm install
)
npm start
pause
