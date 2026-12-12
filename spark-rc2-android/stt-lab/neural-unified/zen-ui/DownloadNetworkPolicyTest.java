package ro.spark.memory;
public final class DownloadNetworkPolicyTest{
 public static void main(String[] args){
  int checks=0;
  for(DownloadNetworkPolicy.Mode mode:DownloadNetworkPolicy.Mode.values())
   for(int bits=0;bits<32;bits++){
    boolean v=(bits&1)!=0,w=(bits&2)!=0,c=(bits&4)!=0,u=(bits&8)!=0,vpn=(bits&16)!=0;
    boolean expected=v&&!vpn&&(mode==DownloadNetworkPolicy.Mode.WIFI_ONLY?w&&!c&&u:w!=c);
    if(DownloadNetworkPolicy.allowed(mode,v,w,c,u,vpn)!=expected)throw new AssertionError(mode+" "+bits);
    checks++;
   }
  if(DownloadNetworkPolicy.allowed(null,true,true,false,true,false))throw new AssertionError("no selection");
  System.out.println("DOWNLOAD_POLICY="+(checks+1)+"/"+(checks+1)+" PASS");
 }
}
