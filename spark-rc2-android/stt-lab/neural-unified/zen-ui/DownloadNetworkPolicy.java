package ro.spark.memory;
final class DownloadNetworkPolicy {
 enum Mode { WIFI_ONLY, WIFI_OR_MOBILE }
 private DownloadNetworkPolicy(){}
 static boolean allowed(Mode mode,boolean validated,boolean wifi,boolean mobile,boolean unmetered,boolean vpn){
   if(mode==null||!validated||vpn||wifi==mobile)return false;
   return mode==Mode.WIFI_ONLY?wifi&&unmetered:(wifi||mobile);
 }
}
