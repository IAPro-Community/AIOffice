!macro customInstallMode
  StrCpy $isForceCurrentInstall "1"
!macroend

; Ajudante da extensão do Chrome, como na linha 2.x: é por ele que o painel liga o AIOffice em segundo
; plano, abre a janela e para o aplicativo. O registro vale só para este usuário e só para a extensão oficial.
; O arquivo aioffice-native-host.bat vem junto na pasta resources e roda o próprio AIOffice.exe, sem janela.
!macro customInstall
  CreateDirectory "$INSTDIR\resources"
  FileOpen $0 "$INSTDIR\resources\aioffice-native-host.json" w
  FileWrite $0 "{$\"name$\":$\"com.iapro.aioffice$\",$\"description$\":$\"AIOffice Chrome companion$\",$\"path$\":$\"aioffice-native-host.bat$\",$\"type$\":$\"stdio$\",$\"allowed_origins$\":[$\"chrome-extension://kcapmchomgbpjgdfdijhlnnjehmhdfdc/$\"]}"
  FileClose $0
  WriteRegStr HKCU "Software\Google\Chrome\NativeMessagingHosts\com.iapro.aioffice" "" "$INSTDIR\resources\aioffice-native-host.json"
  ; Sobra da 2.x: o ajudante antigo era um programa à parte, que a 3.x não usa.
  Delete "$INSTDIR\AIOffice Native Host.exe"
!macroend

; Ao desinstalar, tira só o registro que aponta para esta pasta e deixa qualquer outro intacto.
!macro customUnInstall
  ReadRegStr $0 HKCU "Software\Google\Chrome\NativeMessagingHosts\com.iapro.aioffice" ""
  StrCmp $0 "$INSTDIR\resources\aioffice-native-host.json" 0 +2
    DeleteRegKey HKCU "Software\Google\Chrome\NativeMessagingHosts\com.iapro.aioffice"
  Delete "$INSTDIR\resources\aioffice-native-host.json"
!macroend
