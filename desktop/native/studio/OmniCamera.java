import android.content.Context;
import android.hardware.camera2.*;
import android.hardware.camera2.params.StreamConfigurationMap;
import android.media.*;
import android.net.*;
import android.os.*;
import android.util.*;
import android.view.Surface;
import java.io.*;
import java.nio.ByteBuffer;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;

// Runs under the existing authorized ADB shell alongside scrcpy 3.3.4.
// No APK, storage, microphone or persistent background service.
public final class OmniCamera {
  static CameraManager manager;
  static CameraCharacteristics caps;
  static Handler handler;
  static String id;
  static int number(String value) { return Integer.parseInt(value); }
  static boolean has(int[] values,int n) {
    if(values!=null) for(int v:values) if(v==n) return true;
    return false;
  }
  static void report() throws Exception {
    JSONObject data=new JSONObject();
    Float near=caps.get(CameraCharacteristics.LENS_INFO_MINIMUM_FOCUS_DISTANCE);
    data.put("focus",has(caps.get(CameraCharacteristics.CONTROL_AF_AVAILABLE_MODES),0) && near!=null ? near : 0);
    Range<Integer> iso=caps.get(CameraCharacteristics.SENSOR_INFO_SENSITIVITY_RANGE);
    Range<Long> exp=caps.get(CameraCharacteristics.SENSOR_INFO_EXPOSURE_TIME_RANGE);
    if(has(caps.get(CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES),1) && iso!=null && exp!=null) {
      data.put("isoMin",iso.getLower()).put("isoMax",iso.getUpper());
      data.put("expMin",exp.getLower()/1e6).put("expMax",exp.getUpper()/1e6);
    }
    JSONArray wb=new JSONArray(), sizes=new JSONArray(), rates=new JSONArray();
    for(int n:caps.get(CameraCharacteristics.CONTROL_AWB_AVAILABLE_MODES)) wb.put(n);
    for(Range<Integer> r:caps.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES))
      if(r.getLower().equals(r.getUpper())) rates.put(r.getUpper());
    StreamConfigurationMap map=caps.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP);
    MediaCodec codec=MediaCodec.createEncoderByType("video/avc");
    MediaCodecInfo.VideoCapabilities video=codec.getCodecInfo().getCapabilitiesForType("video/avc").getVideoCapabilities();
    for(Size s:map.getOutputSizes(MediaCodec.class)) {
      int w=s.getWidth(), h=s.getHeight();
      if(!video.isSizeSupported(w,h)) continue;
      long t=map.getOutputMinFrameDuration(MediaCodec.class,s);
      double max=video.getSupportedFrameRatesFor(w,h).getUpper();
      sizes.put(new JSONObject().put("size",s.toString()).put("fps",Math.floor(Math.min(t>0?1e9/t:30,max)+.05)));
    }
    codec.release();
    System.out.println("OMNI_CAPS "+data.put("wb",wb).put("rates",rates).put("sizes",sizes));
  }
  static void camera(Surface target,int rate,String[] args) throws Exception {
    HandlerThread t=new HandlerThread("Camera2"); t.start(); handler=new Handler(t.getLooper());
    CompletableFuture<CameraDevice> opened=new CompletableFuture<>();
    manager.openCamera(id,new CameraDevice.StateCallback(){
      public void onOpened(CameraDevice c){opened.complete(c);}
      public void onDisconnected(CameraDevice c){c.close(); System.exit(3);}
      public void onError(CameraDevice c,int code){System.err.println("Camera error "+code);c.close();System.exit(4);}
    },handler);
    CameraDevice cam=opened.get(4,TimeUnit.SECONDS);
    CompletableFuture<CameraCaptureSession> ready=new CompletableFuture<>();
    cam.createCaptureSession(Collections.singletonList(target),new CameraCaptureSession.StateCallback(){
      public void onConfigured(CameraCaptureSession s){ready.complete(s);}
      public void onConfigureFailed(CameraCaptureSession s){ready.completeExceptionally(new IOException("Unsupported session"));}
    },handler);
    CameraCaptureSession session=ready.get(4,TimeUnit.SECONDS);
    CaptureRequest.Builder b=cam.createCaptureRequest(CameraDevice.TEMPLATE_RECORD);
    b.addTarget(target);
    b.set(CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE,new Range<Integer>(rate,rate));
    float focus=Float.parseFloat(args[6]);
    if(focus>=0) {
      Float max=caps.get(CameraCharacteristics.LENS_INFO_MINIMUM_FOCUS_DISTANCE);
      if(max==null || focus>max || !has(caps.get(CameraCharacteristics.CONTROL_AF_AVAILABLE_MODES),0)) throw new IOException("Unsupported focus");
      b.set(CaptureRequest.CONTROL_AF_MODE,0);
      b.set(CaptureRequest.LENS_FOCUS_DISTANCE,focus);
    }
    int iso=number(args[7]);
    if(iso>0) {
      long exposure=Long.parseLong(args[8]);
      if(!has(caps.get(CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES),1) ||
         !caps.get(CameraCharacteristics.SENSOR_INFO_SENSITIVITY_RANGE).contains(iso) ||
         !caps.get(CameraCharacteristics.SENSOR_INFO_EXPOSURE_TIME_RANGE).contains(exposure) ||
         exposure>1000000000L/rate) throw new IOException("Unsupported exposure");
      b.set(CaptureRequest.CONTROL_AE_MODE,0);
      b.set(CaptureRequest.SENSOR_FRAME_DURATION,1000000000L/rate);
      b.set(CaptureRequest.SENSOR_EXPOSURE_TIME,exposure);
      b.set(CaptureRequest.SENSOR_SENSITIVITY,iso);
    }
    int wb=number(args[9]);
    if(!has(caps.get(CameraCharacteristics.CONTROL_AWB_AVAILABLE_MODES),wb)) throw new IOException("Unsupported white balance");
    b.set(CaptureRequest.CONTROL_AWB_MODE,wb);
    session.setRepeatingRequest(b.build(),null,handler);
  }
  static void stream(String[] args) throws Exception {
    int w=number(args[2]),h=number(args[3]),fps=number(args[4]);
    LocalServerSocket srv=new LocalServerSocket("scrcpy_"+args[1]);
    LocalSocket socket=srv.accept();
    srv.close();
    DataOutputStream out=new DataOutputStream(new BufferedOutputStream(socket.getOutputStream()));
    out.write(0); out.flush();
    MediaFormat f=MediaFormat.createVideoFormat("video/avc",w,h);
    f.setInteger(MediaFormat.KEY_COLOR_FORMAT,MediaCodecInfo.CodecCapabilities.COLOR_FormatSurface);
    f.setInteger(MediaFormat.KEY_BIT_RATE,number(args[5]));
    f.setInteger(MediaFormat.KEY_FRAME_RATE,fps);
    f.setFloat(MediaFormat.KEY_I_FRAME_INTERVAL,0.33f);
    MediaCodec encoder=MediaCodec.createEncoderByType("video/avc");
    encoder.configure(f,null,null,MediaCodec.CONFIGURE_FLAG_ENCODE);
    Surface surface=encoder.createInputSurface();
    encoder.start();
    camera(surface,fps,args);
    out.write(new byte[64]); out.writeInt(0x68323634); out.writeInt(w); out.writeInt(h); out.flush();
    MediaCodec.BufferInfo info=new MediaCodec.BufferInfo();
    byte[] buffer=new byte[65536];
    long last=SystemClock.elapsedRealtime();
    while(true){
      int i=encoder.dequeueOutputBuffer(info,250000);
      if(i<0){
        if(SystemClock.elapsedRealtime()-last>5000)throw new IOException("Camera stalled");
        continue;
      }
      last=SystemClock.elapsedRealtime();
      ByteBuffer frame=encoder.getOutputBuffer(i);
      if(info.size>0){
        long pts=(info.flags&2)!=0 ? Long.MIN_VALUE : info.presentationTimeUs | ((info.flags&1)!=0 ? 1L<<62 : 0);
        out.writeLong(pts); out.writeInt(info.size);
        while(frame.hasRemaining()){
          int n=Math.min(frame.remaining(),buffer.length);
          frame.get(buffer,0,n); out.write(buffer,0,n);
        }
        out.flush();
      }
      encoder.releaseOutputBuffer(i,false);
    }
  }
  public static void main(String[] args) {
    try {
      Looper.prepareMainLooper();
      Class.forName("com.genymobile.scrcpy.Workarounds").getMethod("apply").invoke(null);
      manager=(CameraManager)Class.forName("com.genymobile.scrcpy.wrappers.ServiceManager").getMethod("getCameraManager").invoke(null);
      for(String candidate:manager.getCameraIdList()){
        CameraCharacteristics c=manager.getCameraCharacteristics(candidate);
        if(c.get(CameraCharacteristics.LENS_FACING)==(args[0].equals("front")?0:1)){id=candidate;caps=c;break;}
      }
      if(id==null)throw new IOException("Lens unavailable");
      if(args.length==1)report(); else stream(args);
      System.exit(0);
    }catch(Throwable e){e.printStackTrace();System.exit(1);}
  }
}


