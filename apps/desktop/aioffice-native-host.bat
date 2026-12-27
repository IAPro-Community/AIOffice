@echo off
rem Ajudante do AIOffice para a extensao do Chrome: roda o proprio aplicativo em modo Node, sem janela.
set ELECTRON_RUN_AS_NODE=1
"%~dp0..\AIOffice.exe" "%~dp0app.asar.unpacked\apps\desktop\native-host.mjs" %*
