!macro customInstallMode
  StrCpy $isForceCurrentInstall "1"
!macroend

; A linha 2.x registrava um auxiliar para a extensão do Chrome. A 3.x não tem esse auxiliar:
; ao atualizar por cima, tira o registro que apontava para esta pasta e deixa qualquer outro intacto.
!macro customInstall
  ReadRegStr $0 HKCU "Software\Google\Chrome\NativeMessagingHosts\com.iapro.aioffice" ""
  StrCmp $0 "$INSTDIR\resources\aioffice-native-host.json" 0 +2
    DeleteRegKey HKCU "Software\Google\Chrome\NativeMessagingHosts\com.iapro.aioffice"
  Delete "$INSTDIR\resources\aioffice-native-host.json"
!macroend
