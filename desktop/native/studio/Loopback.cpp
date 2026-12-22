// Windows playback capture. Pipe 48 kHz stereo PCM to the recording process.
#include <windows.h>
#include <mmdeviceapi.h>
#include <audioclient.h>
#include <wrl/client.h>
#include <vector>
#include <cstdio>
#include <algorithm>
using Microsoft::WRL::ComPtr;
#define CHECK(call) do { HRESULT hr=(call); if(FAILED(hr)){fprintf(stderr,"WASAPI %lx at %d\n",hr,__LINE__);return 1;} } while(0)
int main(){
  CHECK(CoInitializeEx(nullptr,COINIT_MULTITHREADED));
  ComPtr<IMMDeviceEnumerator> devices;
  ComPtr<IMMDevice> device;
  ComPtr<IAudioClient> client;
  ComPtr<IAudioCaptureClient> capture;
  CHECK(CoCreateInstance(__uuidof(MMDeviceEnumerator),nullptr,CLSCTX_ALL,IID_PPV_ARGS(&devices)));
  CHECK(devices->GetDefaultAudioEndpoint(eRender,eConsole,&device));
  CHECK(device->Activate(__uuidof(IAudioClient),CLSCTX_ALL,nullptr,(void**)client.GetAddressOf()));
  WAVEFORMATEX fmt={WAVE_FORMAT_PCM,2,48000,192000,4,16,0};
  DWORD flags=AUDCLNT_STREAMFLAGS_LOOPBACK|AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM|AUDCLNT_STREAMFLAGS_SRC_DEFAULT_QUALITY;
  CHECK(client->Initialize(AUDCLNT_SHAREMODE_SHARED,flags,3000000,0,&fmt,nullptr));
  CHECK(client->GetService(IID_PPV_ARGS(&capture)));
  CHECK(client->Start());
  HANDLE out=GetStdHandle(STD_OUTPUT_HANDLE);
  LARGE_INTEGER freq,start,now;
  QueryPerformanceFrequency(&freq); QueryPerformanceCounter(&start);
  long long sent=0;
  BYTE silence[19200]={};
  auto emit=[&](BYTE* data,DWORD n){
    DWORD written=0;
    if(!WriteFile(out,data,n*4,&written,nullptr)||written!=n*4) ExitProcess(0);
    sent+=n;
  };
  auto pad=[&](long long until){
    while(sent<until)emit(silence,(DWORD)(std::min)(4800LL,until-sent));
  };
  for(;;){
    UINT32 available=0;
    CHECK(capture->GetNextPacketSize(&available));
    if(!available){
      // Loopback supplies no packets during silence. Preserve timeline gaps.
      QueryPerformanceCounter(&now);
      pad((now.QuadPart-start.QuadPart)*48000/freq.QuadPart-3840);
      Sleep(5); continue;
    }
    BYTE* data=nullptr; UINT32 frames=0; DWORD status=0; UINT64 pos=0,qpc=0;
    CHECK(capture->GetBuffer(&data,&frames,&status,&pos,&qpc));
    if(!(status&AUDCLNT_BUFFERFLAGS_TIMESTAMP_ERROR)){
      long long first=(long long)((qpc/1e7-start.QuadPart/(double)freq.QuadPart)*48000);
      if(first>sent+48 && first-sent<480000)pad(first);
    }
    if(status&AUDCLNT_BUFFERFLAGS_SILENT)pad(sent+frames);
    else emit(data,frames);
    CHECK(capture->ReleaseBuffer(frames));
  }
}
