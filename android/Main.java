package io.github.kbgimf.nearme;

import android.app.Activity;
import android.os.*;
import android.net.Uri;
import android.content.*;
import android.content.pm.PackageManager;
import android.webkit.*;
import android.widget.Toast;
import android.Manifest;
import java.io.*;
import java.util.*;
import org.json.JSONObject;

public final class Main extends Activity {
    private static final String ROOT = "https://appassets.androidplatform.net/";
    private WebView web;
    private final List<Uri> images = new ArrayList<>();
    private String text = "", backup;
    private ValueCallback<Uri[]> chooser;
    private GeolocationPermissions.Callback gps;
    private String gpsOrigin;

    private void readShare(Intent intent) {
        CharSequence value = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        if (value != null) text = value.toString();
        if (text.length() > 12000) throw new IllegalArgumentException();
        ClipData clip = intent.getClipData();
        if (clip != null) {
            for (int i=0; i<clip.getItemCount(); i++) {
                Uri uri = clip.getItemAt(i).getUri();
                if (uri != null) images.add(uri);
            }
        }
        if (images.isEmpty()) {
            if (Intent.ACTION_SEND_MULTIPLE.equals(intent.getAction())) {
                ArrayList<Uri> list = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
                if (list != null) images.addAll(list);
            } else {
                Uri uri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
                if (uri != null) images.add(uri);
            }
        }
        if (images.size()>6) throw new IllegalArgumentException();
        for (Uri uri: images)
            if (!"content".equals(uri.getScheme()) || checkUriPermission(uri,android.os.Process.myPid(),android.os.Process.myUid(),
                    Intent.FLAG_GRANT_READ_URI_PERMISSION)!=PackageManager.PERMISSION_GRANTED)
                throw new SecurityException();
    }

    private WebResourceResponse local(Uri url) throws Exception {
        if (!url.toString().startsWith(ROOT)) throw new IOException();
        String path = url.getPath().substring(1);
        if (path.contains("..")) throw new IOException();
        if (path.equals("incoming")) {
            JSONObject info = new JSONObject().put("text",text).put("count",images.size());
            text = "";
            return new WebResourceResponse("application/json","UTF-8",
                    new ByteArrayInputStream(info.toString().getBytes("UTF-8")));
        }
        if (path.startsWith("incoming/")) {
            Uri uri = images.set(Integer.parseInt(path.substring(9)),null);
            String type = getContentResolver().getType(uri);
            if (!Arrays.asList("image/png","image/jpeg","image/webp").contains(type)) throw new IOException();
            try (InputStream in = getContentResolver().openInputStream(uri)) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[16384];
                for (int n;(n=in.read(buf))!=-1;) {
                    if (out.size()+n>12582912) throw new IOException();
                    out.write(buf,0,n);
                }
                return new WebResourceResponse(type,null,new ByteArrayInputStream(out.toByteArray()));
            }
        }
        if (path.isEmpty()) path = "index.html";
        // aapt expands .gz assets. Tesseract detects compression from the bytes.
        if (path.equals("ocr/chi_sim.traineddata.gz")) path = "ocr/chi_sim.traineddata";
        String type = MimeTypeMap.getSingleton().getMimeTypeFromExtension(MimeTypeMap.getFileExtensionFromUrl(path));
        if (path.endsWith(".js")) type="application/javascript";
        if (path.endsWith(".css")) type="text/css";
        if (path.endsWith(".svg")) type="image/svg+xml";
        return new WebResourceResponse(type,null,getAssets().open(path));
    }

    private void external(Uri link) {
        if (!"https".equals(link.getScheme()) && !"http".equals(link.getScheme())) return;
        if ("uri.amap.com".equals(link.getHost()) && "1".equals(link.getQueryParameter("callnative"))) {
            String pair = link.getQueryParameter("position");
            boolean gpsPoint = pair!=null;
            if (!gpsPoint) pair = link.getQueryParameter("to");
            if (pair!=null && pair.matches("[-0-9.]+,[-0-9.]+")) {
                String[] xy=pair.split(",");
                Uri dest = Uri.parse("androidamap://viewMap").buildUpon().appendQueryParameter("sourceApplication","NearMe")
                    .appendQueryParameter("lat",xy[1]).appendQueryParameter("lon",xy[0])
                    .appendQueryParameter("dev",gpsPoint?"1":"0").build();
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW,dest).setPackage("com.autonavi.minimap"));
                    return;
                } catch (ActivityNotFoundException ignored) {}
            }
        }
        try { startActivity(new Intent(Intent.ACTION_VIEW,link)); }
        catch (ActivityNotFoundException e) { toast("没有可用的地图或浏览器，请复制地址"); }
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        Intent input = getIntent();
        boolean share = Intent.ACTION_SEND.equals(input.getAction()) || Intent.ACTION_SEND_MULTIPLE.equals(input.getAction());
        if (share) {
            try { readShare(input); }
            catch (RuntimeException e) { images.clear(); text=""; }
            setIntent(new Intent());
        }
        web = new WebView(this);
        web.setOnApplyWindowInsetsListener((v,w)->{
            v.setPadding(w.getSystemWindowInsetLeft(),w.getSystemWindowInsetTop(),w.getSystemWindowInsetRight(),w.getSystemWindowInsetBottom());
            return w.consumeSystemWindowInsets();
        });
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowContentAccess(false);
        s.setAllowFileAccess(false);
        s.setBlockNetworkLoads(true);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        web.setWebViewClient(new WebViewClient(){
            @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest req){
                try {
                    WebResourceResponse res = local(req.getUrl());
                    res.setResponseHeaders(Collections.singletonMap("Cache-Control","no-store"));
                    return res;
                } catch(Exception ex) { return new WebResourceResponse("text/plain","UTF-8",404,"Missing",null,null); }
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest req){
                if(req.isForMainFrame() && req.hasGesture()) external(req.getUrl());
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> callback,FileChooserParams params){
                if (chooser!=null) chooser.onReceiveValue(null);
                chooser=callback;
                boolean json=Arrays.toString(params.getAcceptTypes()).contains("json");
                startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(json?"application/json":"image/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE,params.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE),1);
                return true;
            }
            @Override public void onGeolocationPermissionsShowPrompt(String origin,GeolocationPermissions.Callback callback){
                gpsOrigin=origin;
                gps=callback;
                requestPermissions(new String[]{Manifest.permission.ACCESS_COARSE_LOCATION,Manifest.permission.ACCESS_FINE_LOCATION},3);
            }
        });
        web.addJavascriptInterface(new Object(){
            @JavascriptInterface public void save(String json){
                runOnUiThread(()->{
                    if(backup!=null)return;
                    backup=json;
                    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("application/json").putExtra(Intent.EXTRA_TITLE,"NearMe.json"),2);
                });
            }
        },"NearMe");
        web.loadUrl(ROOT+(share?"#share":""));
    }
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] results){
        if(code==3 && gps!=null){
            gps.invoke(gpsOrigin,checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)==0,false);
            gps=null;
        }
    }
    private void toast(String msg){ Toast.makeText(this,msg,Toast.LENGTH_LONG).show(); }
    @Override protected void onActivityResult(int code,int result,Intent data){
        super.onActivityResult(code,result,data);
        if(code==1 && chooser!=null){
            List<Uri> selected=new ArrayList<>();
            if(result==RESULT_OK && data!=null){
                ClipData clip=data.getClipData();
                if(clip!=null)for(int i=0;i<clip.getItemCount();i++)selected.add(clip.getItemAt(i).getUri());
                else if(data.getData()!=null)selected.add(data.getData());
            }
            selected.removeIf(uri->uri==null||!"content".equals(uri.getScheme()));
            chooser.onReceiveValue(selected.isEmpty()?null:selected.toArray(new Uri[0]));
            chooser=null;
        }
        if(code==2 && backup!=null){
            String json=backup; backup=null;
            if(result==RESULT_OK && data!=null && data.getData()!=null){
                Uri dest=data.getData();
                new Thread(()->{
                    try(OutputStream stream=getContentResolver().openOutputStream(dest,"wt")){
                        stream.write(json.getBytes("UTF-8"));
                    } catch(Exception e){runOnUiThread(()->toast("导出失败，请检查存储空间"));return;}
                    runOnUiThread(()->toast("已导出备份"));
                }).start();
            }
        }
    }
    @Override protected void onDestroy(){web.destroy();super.onDestroy();}
}
