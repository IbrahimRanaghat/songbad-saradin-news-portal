@echo off
title Songbad Saradin News Portal Server
if not exist "server.exe" (
    echo Compiling Server.cs ...
    "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /out:server.exe /r:System.Web.Extensions.dll Server.cs
)
echo Starting Songbad Saradin Server on http://localhost:5000/ ...
start "" "http://localhost:5000/"
server.exe
pause
