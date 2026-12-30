package io.github.kbgimf.nearme;

import android.app.Activity;
import com.amap.api.location.*;

public final class Assisted implements Position.Online {
    private AMapLocationClient client;
    @Override public void start(Activity activity, Position owner, int id) throws Exception {
        // Only reached after the separate native privacy prompt and Android permission.
        AMapLocationClient.updatePrivacyShow(activity,true,true);
        AMapLocationClient.updatePrivacyAgree(activity,true);
        AMapLocationClientOption.setLocationProtocol(AMapLocationClientOption.AMapLocationProtocol.HTTPS);
        client=new AMapLocationClient(activity.getApplicationContext());
        client.setLocationOption(new AMapLocationClientOption().setOnceLocation(true)
            .setNeedAddress(false).setLocationCacheEnable(false).setHttpTimeOut(10000)
            .setLocationMode(AMapLocationClientOption.AMapLocationMode.Hight_Accuracy));
        client.setLocationListener(p->activity.runOnUiThread(()->{
            if(p==null || p.getErrorCode()!=0){
                owner.fail(id,p!=null && p.getErrorCode()==7?"key":"sdk");
            }else if("GCJ02".equalsIgnoreCase(p.getCoordType()))owner.deliver(id,p,"GCJ02");
            else owner.fail(id,"crs");
        }));
        client.startLocation();
    }
    @Override public void stop(){
        if(client!=null){client.stopLocation();client.onDestroy();client=null;}
    }
}
