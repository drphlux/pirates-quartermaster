@echo off
setlocal
cd /d "%~dp0"
set "csc=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if not exist "%csc%" set "csc=%WINDIR%\Microsoft.NET\Framework\v4.0.30319\csc.exe"
set "meta=%WINDIR%\System32\WinMetadata"
set "refs="
for %%A in (System.Runtime System.Runtime.WindowsRuntime System.Runtime.InteropServices.WindowsRuntime System.ObjectModel) do call :reference %%A
"%csc%" /nologo /target:exe /out:ScreenReader.exe /reference:System.Web.Extensions.dll %refs% /reference:"%meta%\Windows.Foundation.winmd" /reference:"%meta%\Windows.Media.winmd" /reference:"%meta%\Windows.Graphics.winmd" /reference:"%meta%\Windows.Globalization.winmd" /reference:"%meta%\Windows.Storage.winmd" ScreenReader.cs
exit /b %errorlevel%
:reference
for /d %%V in ("%WINDIR%\Microsoft.NET\assembly\GAC_MSIL\%1\v4*") do set refs=%refs% /reference:"%%~fV\%1.dll"
exit /b 0
