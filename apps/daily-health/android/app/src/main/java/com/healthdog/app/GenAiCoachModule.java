package com.healthdog.app;

import android.os.Build;
import androidx.annotation.NonNull;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.modules.core.DeviceEventManagerModule;
import com.google.common.util.concurrent.Futures;
import com.google.common.util.concurrent.MoreExecutors;
import com.google.mlkit.genai.common.FeatureStatus;
import com.google.mlkit.genai.common.DownloadCallback;
import com.google.mlkit.genai.common.GenAiException;
import com.google.mlkit.genai.prompt.GenerateContentRequest;
import com.google.mlkit.genai.prompt.Generation;
import com.google.mlkit.genai.prompt.TextPart;
import com.google.mlkit.genai.prompt.java.GenerativeModelFutures;

public class GenAiCoachModule extends ReactContextBaseJavaModule {
  private final GenerativeModelFutures model = GenerativeModelFutures.from(Generation.INSTANCE.getClient());
  GenAiCoachModule(ReactApplicationContext context) { super(context); }
  @NonNull @Override public String getName() { return "GenAiCoach"; }
  private void emitDownloadProgress(String state, long bytesDownloaded, long bytesTotal) {
    WritableMap payload = Arguments.createMap();
    payload.putString("state", state);
    payload.putDouble("bytesDownloaded", bytesDownloaded);
    payload.putDouble("bytesTotal", bytesTotal);
    getReactApplicationContext().getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class)
      .emit("GenAiCoachDownloadProgress", payload);
  }
  @ReactMethod public void getStatus(Promise promise) {
    if (Build.VERSION.SDK_INT < 26) { promise.resolve("UNAVAILABLE"); return; }
    Futures.addCallback(model.checkStatus(), new com.google.common.util.concurrent.FutureCallback<Integer>() {
      public void onSuccess(Integer status) { promise.resolve(status == FeatureStatus.AVAILABLE ? "AVAILABLE" : status == FeatureStatus.DOWNLOADABLE ? "DOWNLOADABLE" : status == FeatureStatus.DOWNLOADING ? "DOWNLOADING" : "UNAVAILABLE"); }
      public void onFailure(@NonNull Throwable error) {
        if (error instanceof GenAiException && ((GenAiException) error).getErrorCode() == 606) {
          promise.resolve("PREPARING");
          return;
        }
        promise.resolve("UNAVAILABLE");
      }
    }, MoreExecutors.directExecutor());
  }
  @ReactMethod public void generate(String prompt, Promise promise) {
    if (Build.VERSION.SDK_INT < 26) { promise.reject("UNAVAILABLE", "온디바이스 AI를 지원하지 않습니다."); return; }
    Futures.addCallback(model.generateContent(new GenerateContentRequest.Builder(new TextPart(prompt)).build()), new com.google.common.util.concurrent.FutureCallback<com.google.mlkit.genai.prompt.GenerateContentResponse>() {
      public void onSuccess(com.google.mlkit.genai.prompt.GenerateContentResponse response) { promise.resolve(response.getCandidates().isEmpty() ? "" : response.getCandidates().get(0).getText()); }
      public void onFailure(@NonNull Throwable error) { promise.reject("GENERATION_FAILED", error); }
    }, MoreExecutors.directExecutor());
  }
  @ReactMethod public void download(Promise promise) {
    if (Build.VERSION.SDK_INT < 26) { promise.reject("UNAVAILABLE", "온디바이스 AI를 지원하지 않습니다."); return; }
    model.download(new DownloadCallback() {
      private long bytesToDownload;
      @Override public void onDownloadStarted(long totalBytes) {
        bytesToDownload = totalBytes;
        emitDownloadProgress("STARTED", 0, totalBytes);
      }
      @Override public void onDownloadProgress(long bytesDownloaded) {
        emitDownloadProgress("PROGRESS", bytesDownloaded, bytesToDownload);
      }
      @Override public void onDownloadCompleted() {
        emitDownloadProgress("COMPLETED", bytesToDownload, bytesToDownload);
        promise.resolve(null);
      }
      @Override public void onDownloadFailed(@NonNull GenAiException error) {
        emitDownloadProgress("FAILED", 0, bytesToDownload);
        promise.reject("DOWNLOAD_FAILED", error);
      }
    });
  }
}
