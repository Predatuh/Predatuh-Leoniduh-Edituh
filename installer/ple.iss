; Predatuh's Leoniduh Edituh installer (Inno Setup 6). Built by scripts\build_windows.bat and by GitHub Actions:
;   ISCC /DAppVersion=1.0.0 /DSourceDir=<build_out\dist\PredatuhLeoniduhEdituh> /DOutDir=<folder> installer\ple.iss
; Installs for the current user only (no admin prompt), into %LOCALAPPDATA%\Programs, so the app can update itself
; silently: the updater runs this setup with /VERYSILENT and it closes the app, replaces it and starts it again.

#ifndef AppVersion
  #define AppVersion "1.0.0"
#endif
#ifndef SourceDir
  #define SourceDir "..\build_out\dist\PredatuhLeoniduhEdituh"
#endif
#ifndef OutDir
  #define OutDir "..\build_out\installer"
#endif
#define AppName "Predatuh's Leoniduh Edituh"
#define AppExe "PredatuhLeoniduhEdituh.exe"

[Setup]
AppId={{8E3C5B71-4A2D-4F6B-9C1E-7D0A52B6E4F3}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher=Predatuh
DefaultDirName={localappdata}\Programs\PredatuhLeoniduhEdituh
DefaultGroupName={#AppName}
DisableProgramGroupPage=yes
DisableDirPage=yes
PrivilegesRequired=lowest
OutputDir={#OutDir}
OutputBaseFilename=PredatuhLeoniduhEdituh-{#AppVersion}-Setup
SetupIconFile=..\assets\icon.ico
UninstallDisplayIcon={app}\{#AppExe}
UninstallDisplayName={#AppName}
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
CloseApplications=force
RestartApplications=no
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible

[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"; GroupDescription: "Shortcuts:"

[InstallDelete]
; a clean copy every time: files an older version had and this one doesn't must not linger in _internal
Type: filesandordirs; Name: "{app}\_internal"

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\{#AppName}"; Filename: "{app}\{#AppExe}"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\{#AppExe}"; Tasks: desktopicon

[Run]
; after a normal install: offer to start it
Filename: "{app}\{#AppExe}"; Description: "Start {#AppName}"; Flags: nowait postinstall skipifsilent
; after a silent update: start it again by itself
Filename: "{app}\{#AppExe}"; Flags: nowait; Check: WizardSilent
