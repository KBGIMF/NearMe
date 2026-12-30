package io.github.kbgimf.nearme;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.location.*;
import android.os.*;
import android.webkit.WebView;
import org.json.JSONObject;

/** All request state and callbacks live on the main thread. */
final class Position {
    interface Online {
        void start(Activity activity, Position owner, int id) throws Exception;
        void stop();
    }
    private final Activity activity;
    private final WebView web;
    private final LocationManager manager;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private int request;
    private boolean assisted;
    private int limit;
    private LocationListener listener;
    private Location best;
    private Online online;

    Position(Activity activity, WebView web) {
        this.activity = activity;
        this.web = web;
        manager = activity.getSystemService(LocationManager.class);
    }
    private boolean granted(String permission) {
        return activity.checkSelfPermission(permission)==PackageManager.PERMISSION_GRANTED;
    }
    void request(int id, int accuracy, boolean useOnline) {
        cancel(request);
        request=id;
        limit=accuracy;
        assisted=useOnline;
        if (!granted(Manifest.permission.ACCESS_COARSE_LOCATION) ||
            (limit<=100 && !granted(Manifest.permission.ACCESS_FINE_LOCATION))) {
            activity.requestPermissions(new String[]{Manifest.permission.ACCESS_COARSE_LOCATION,
                Manifest.permission.ACCESS_FINE_LOCATION},3);
        } else begin();
    }
    void begin() {
        final int id=request;
        if(id==0)return;
        if(!granted(Manifest.permission.ACCESS_COARSE_LOCATION)){fail(id,"denied");return;}
        boolean precise=granted(Manifest.permission.ACCESS_FINE_LOCATION);
        if(!precise && limit<=100){fail(id,"approximate");return;}
        if(manager==null || (Build.VERSION.SDK_INT>=28 && !manager.isLocationEnabled())){
            fail(id,"disabled");return;
        }
        handler.postDelayed(()->{
            if(request!=id)return;
            if(best!=null) deliver(id,best,"WGS84");
            else fail(id,precise?"timeout":"approximate");
        },25000);
        if(assisted){
            try{
                online=(Online)Class.forName("io.github.kbgimf.nearme.Assisted").getDeclaredConstructor().newInstance();
                online.start(activity,this,id);
            } catch(Exception | LinkageError error){fail(id,"sdk");}
            return;
        }
        listener=new LocationListener(){
            @Override public void onLocationChanged(Location point){
                if(request!=id || !valid(point))return;
                long age=SystemClock.elapsedRealtimeNanos()-point.getElapsedRealtimeNanos();
                if(age<0 || age>30000000000L)return;
                if(best==null || point.getAccuracy()<best.getAccuracy())best=point;
                if(point.getAccuracy()<=Math.min(limit,100))deliver(id,point,"WGS84");
                else if(point.getAccuracy()<=limit)handler.postDelayed(()->{
                    if(request==id)deliver(id,best,"WGS84");
                },2500);
            }
            @Override public void onProviderDisabled(String name){}
            @Override public void onProviderEnabled(String name){}
            @Override public void onStatusChanged(String name,int status,Bundle extras){}
        };
        int active=0;
        for(String name:new String[]{"fused",LocationManager.NETWORK_PROVIDER,LocationManager.GPS_PROVIDER}){
            if(!precise && name.equals(LocationManager.GPS_PROVIDER))continue;
            try{
                if(!manager.isProviderEnabled(name))continue;
                manager.requestLocationUpdates(name,1000,0,listener,Looper.getMainLooper());
                active++;
            }catch(SecurityException | IllegalArgumentException ignored){}
        }
        if(active==0)fail(id,precise?"unavailable":"approximate");
    }
    private static boolean valid(Location p){
        return p!=null && p.hasAccuracy() && Float.isFinite(p.getAccuracy()) && p.getAccuracy()>0
            && Math.abs(p.getLatitude())<=90 && Math.abs(p.getLongitude())<=180;
    }
    void deliver(int id,Location point,String crs){
        if(request!=id)return;
        if(!valid(point)){fail(id,"unavailable");return;}
        try{
            finish(id,new JSONObject().put("x",point.getLongitude()).put("y",point.getLatitude())
                .put("accuracy",point.getAccuracy()).put("crs",crs).put("origin",assisted?"amap":"own"));
        }catch(Exception error){fail(id,"unavailable");}
    }
    void fail(int id,String reason){
        if(request!=id || id==0)return;
        try{finish(id,new JSONObject().put("error",reason));}catch(Exception ignored){cancel(id);}
    }
    private void finish(int id,JSONObject result){
        cancel(id);
        web.evaluateJavascript("window.dispatchEvent(new CustomEvent('near-position',{detail:{id:"+id+",result:"+result+"}}))",null);
    }
    void cancel(int id){
        if(request!=id)return;
        request=0;
        handler.removeCallbacksAndMessages(null);
        if(listener!=null)manager.removeUpdates(listener);
        if(online!=null)online.stop();
        listener=null;
        online=null;
        best=null;
    }
    void stop(){fail(request,"cancelled");}
}
