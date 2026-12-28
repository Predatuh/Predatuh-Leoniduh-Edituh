; Pred's Mod Garage installer (Inno Setup 6). Built by scripts\build_windows.bat and by GitHub Actions:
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
#define AppName "Pred's Mod Garage"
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
OutputBaseFilename=PredsModGarage-{#AppVersion}-Setup
SetupIconFile=..\assets\icon.ico
UninstallDisplayIcon={app}\{#AppExe}
UninstallDisplayName={#AppName}
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
CloseApplications=force
RestartApplications=no
; 1.4.16: one setup at a time (the auto-updater's silent one and one run by hand must not replace the same files at once);
; a second one says "Setup is already running" (a silent one just ends)
SetupMutex=PredatuhLeoniduhEdituhSetup,Global\PredatuhLeoniduhEdituhSetup
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible

[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"; GroupDescription: "Shortcuts:"

[InstallDelete]
; a clean copy every time: files an older version had and this one doesn't must not linger in _internal
Type: filesandordirs; Name: "{app}\_internal"
; 1.6.32: the app was called Predatuh's Leoniduh Edituh. Its old shortcuts go (the new name's are made below); the exe,
; the install folder, the AppId and the data folder keep the old name on purpose: updates, saves, pairing, taskbar pins
; and firewall / antivirus permissions all hang on them
Type: files; Name: "{autoprograms}\Predatuh's Leoniduh Edituh.lnk"
Type: files; Name: "{autodesktop}\Predatuh's Leoniduh Edituh.lnk"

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

[Messages]
; 1.4.16: the "replace the existing file" error (DeleteFile failed; code 5. Access is denied.) says what to do about it
ErrorReplacingExistingFile=Setup couldn't replace this file. Usually the app is still open, or your antivirus is checking or holding the file. Close the app (Task Manager > Details > PredatuhLeoniduhEdituh.exe > End task). If Windows Security > Protection history lists the app, allow it. Then press Try again. Windows said:

[Code]
// 1.4.16 (Dec 17, a user got "DeleteFile failed; code 5. Access is denied." on PredatuhLeoniduhEdituh.exe): Windows'
// own app-closer (CloseApplications) misses a copy with no window: one running in the browser (when its window can't
// start it waits in the background, and closing the browser tab doesn't end it), one left behind by a crash, or the
// engine's helpers. So before any file is copied, every PredatuhLeoniduhEdituh.exe is ended and setup waits until
// they're gone. By image name only, never with /T: the auto-updater starts this setup from inside the app, so ending
// the app's process tree would end this setup too. The helpers run as the same exe, so the name catches them.

function PleRunning(): Boolean;
var
  Code: Integer;
  ListFile: String;
  Text: AnsiString;
begin
  Result := False;
  ListFile := ExpandConstant('{tmp}\ple-tasks.txt');
  DeleteFile(ListFile);
  if Exec(ExpandConstant('{cmd}'), '/C tasklist /FI "IMAGENAME eq {#AppExe}" /NH /FO CSV > "' + ListFile + '"',
          '', SW_HIDE, ewWaitUntilTerminated, Code) then
    if LoadStringFromFile(ListFile, Text) then
      Result := Pos(Lowercase('{#AppExe}'), Lowercase(String(Text))) > 0;
end;

procedure PleEnd();
var
  Code, Tries: Integer;
begin
  Exec(ExpandConstant('{sys}\taskkill.exe'), '/F /IM {#AppExe}', '', SW_HIDE, ewWaitUntilTerminated, Code);
  Tries := 0;
  while PleRunning() and (Tries < 30) do
  begin
    Sleep(500);
    if Tries mod 6 = 5 then
      Exec(ExpandConstant('{sys}\taskkill.exe'), '/F /IM {#AppExe}', '', SW_HIDE, ewWaitUntilTerminated, Code);
    Tries := Tries + 1;
  end;
  Sleep(700);   // Windows lets go of the exe file a moment after the process ends
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  Result := '';
  if not PleRunning() then
    Exit;
  // run by hand: say so first (a save may be on its way to the PS5); the auto-updater's silent run just closes it
  if not WizardSilent() then
    if MsgBox('Pred''s Mod Garage is still running, maybe in the background. Setup will close it now.' + #13#10#13#10 +
              'If a save is being sent to your PS5 right now, press Cancel, let it finish, then run Setup again.',
              mbConfirmation, MB_OKCANCEL) = IDCANCEL then
    begin
      Result := 'Setup stopped so Pred''s Mod Garage can keep running. Run Setup again when it''s done.';
      Exit;
    end;
  Log('PLE: the app is running; closing it before the files are copied');
  PleEnd();
  if PleRunning() then
  begin
    Log('PLE: the app is still running after taskkill');
    Result := 'Pred''s Mod Garage is still running and Windows won''t let Setup close it. ' +
              'Close it in Task Manager (Details > PredatuhLeoniduhEdituh.exe > End task), then run Setup again.';
  end
  else
    Log('PLE: the app is closed');
end;
