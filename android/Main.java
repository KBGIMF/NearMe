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
    private Position position;
    private static final boolean ASSISTED = false;

    private static String message(Intent intent) {
        StringBuilder result=new StringBuilder();
        Set<String> parts=new LinkedHashSet<>();
        for(String key:new String[]{Intent.EXTRA_SUBJECT,Intent.EXTRA_TITLE,Intent.EXTRA_TEXT,Intent.EXTRA_PROCESS_TEXT}){
            CharSequence value=intent.getCharSequenceExtra(key);
            if(value!=null)parts.add(value.toString().trim());
        }
        if(parts.isEmpty() && intent.getStringExtra(Intent.EXTRA_HTML_TEXT)!=null)
            parts.add(android.text.Html.fromHtml(intent.getStringExtra(Intent.EXTRA_HTML_TEXT),0).toString());
        ClipData clip=intent.getClipData();
        if(clip!=null)for(int i=0;i<clip.getItemCount();i++){
            ClipData.Item item=clip.getItemAt(i);
            if(item.getText()!=null)parts.add(item.getText().toString().trim());
            if(item.getUri()!=null && ("https".equals(item.getUri().getScheme()) || "http".equals(item.getUri().getScheme())))
                parts.add(item.getUri().toString());
        }
        for(String part:parts)if(!part.isEmpty() && result.indexOf(part)<0){
            if(result.length()>0)result.append("\n");
            result.append(part);
            if(result.length()>12000)throw new IllegalArgumentException();
        }
        return result.toString();
    }

    private void readShare(Intent intent) {
        text = message(intent);
        ClipData clip = intent.getClipData();
        if (clip != null) {
            for (int i=0; i<clip.getItemCount(); i++) {
                Uri uri = clip.getItemAt(i).getUri();
                if (uri != null && "content".equals(uri.getScheme())) images.add(uri);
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
        boolean share = Intent.ACTION_PROCESS_TEXT.equals(input.getAction()) || Intent.ACTION_SEND.equals(input.getAction()) || Intent.ACTION_SEND_MULTIPLE.equals(input.getAction());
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
        position=new Position(this,web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setGeolocationEnabled(false); // Only the explicit foreground position bridge may locate.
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
        });
        web.addJavascriptInterface(new Object(){
            @JavascriptInterface public String paste(){
                try {
                    ClipboardManager clipboard=getSystemService(ClipboardManager.class);
                    ClipData clip=clipboard.getPrimaryClip();
                    if(clip==null)return "";
                    Intent data=new Intent();data.setClipData(clip);return message(data);
                } catch(RuntimeException ignored){return "";}
            }
            @JavascriptInterface public boolean supportsAMap(){return ASSISTED;}
            @JavascriptInterface public void locate(int id,int limit,boolean assisted){
                runOnUiThread(()->{
                    if(isFinishing()||isDestroyed())return;
                    if(!hasWindowFocus()){cancelPrompt(id);return;}
                    if(assisted && ASSISTED){
                        new android.app.AlertDialog.Builder(Main.this)
                            .setTitle("使用高德辅助定位？")
                            .setMessage("本次将由高德定位 SDK 联网处理位置、设备及网络信息（包括 IP、基站和 Wi-Fi 信息），用于获取高德坐标。仅用于本次查看附近，不写入收藏。可改用系统定位。")
                            .setPositiveButton("同意本次定位",(d,w)->position.request(id,limit,true))
                            .setNegativeButton("取消",(d,w)->cancelPrompt(id))
                            .setNeutralButton("隐私政策",(d,w)->{cancelPrompt(id);external(Uri.parse("https://lbs.amap.com/pages/privacy/"));})
                            .setOnCancelListener(d->cancelPrompt(id)).show();
                    }else position.request(id,limit,false);
                });
            }
            @JavascriptInterface public void cancel(int id){runOnUiThread(()->position.cancel(id));}
            @JavascriptInterface public void settings(boolean system){
                runOnUiThread(()->{
                    Intent intent=system?new Intent(android.provider.Settings.ACTION_LOCATION_SOURCE_SETTINGS)
                        :new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+getPackageName()));
                    try{startActivity(intent);}catch(ActivityNotFoundException e){toast("请在系统设置中检查定位权限");}
                });
            }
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
    private void cancelPrompt(int id){
        web.evaluateJavascript("window.dispatchEvent(new CustomEvent('near-position',{detail:{id:"+id+",result:{error:'cancelled'}}}))",null);
    }
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] results){
        super.onRequestPermissionsResult(code,permissions,results);
        if(code==3)position.begin();
    }
    @Override protected void onStop(){position.stop();super.onStop();}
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
