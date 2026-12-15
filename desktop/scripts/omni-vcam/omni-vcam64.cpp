#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <dshow.h>
#include <dvdmedia.h>
#include <initguid.h>
#include <stdint.h>
#include <string.h>
#include <stdio.h>

// {E6F29A10-4D3C-4B2E-9F1A-8D2C6E4B1001}
DEFINE_GUID(CLSID_OmniCaptureCamera,
    0xE6F29A10, 0x4D3C, 0x4B2E, 0x9F, 0x1A, 0x8D, 0x2C, 0x6E, 0x4B, 0x10, 0x01);

#ifndef MEDIASUBTYPE_NV12
DEFINE_GUID(MEDIASUBTYPE_NV12,
    0x3231564E, 0x0000, 0x0010, 0x80, 0x00, 0x00, 0xAA, 0x00, 0x38, 0x9B, 0x71);
#endif
#ifndef MEDIASUBTYPE_I420
DEFINE_GUID(MEDIASUBTYPE_I420,
    0x30323449, 0x0000, 0x0010, 0x80, 0x00, 0x00, 0xAA, 0x00, 0x38, 0x9B, 0x71);
#endif
#ifndef MEDIASUBTYPE_YUY2
DEFINE_GUID(MEDIASUBTYPE_YUY2,
    0x32595559, 0x0000, 0x0010, 0x80, 0x00, 0x00, 0xAA, 0x00, 0x38, 0x9B, 0x71);
#endif

enum OmniPixelFmt {
    FMT_NV12 = 0,
    FMT_I420 = 1,
    FMT_YUY2 = 2,
    FMT_RGB32 = 3,
    FMT_COUNT = 4
};

struct VcamPreset {
    int w;
    int h;
};

static const VcamPreset VCAM_PRESETS[] = {
    { 1280, 720 },
    { 640, 480 },
    { 640, 360 },
    { 1920, 1080 },
};
static const int PRESET_COUNT = (int)(sizeof(VCAM_PRESETS) / sizeof(VCAM_PRESETS[0]));
static const int CAP_COUNT = PRESET_COUNT * FMT_COUNT;

static const uint32_t OMNI_VCAM_MAGIC = 0x43564D4F;
static const int VCAM_W = 1280;
static const int VCAM_H = 720;
static const int VCAM_MAX_W = 1920;
static const int VCAM_MAX_H = 1080;
static const int VCAM_FPS = 30;
static const LONGLONG FRAME_DURATION = 10000000LL / VCAM_FPS;
static const int NV12_BYTES = VCAM_W * VCAM_H * 3 / 2;
static const int NUM_SLOTS = 3;

static DWORD CalcSampleBytes(int fmt, int w, int h) {
    if (fmt == FMT_RGB32) return (DWORD)(w * h * 4);
    if (fmt == FMT_YUY2) return (DWORD)(w * h * 2);
    return (DWORD)(w * h * 3 / 2);
}

#pragma pack(push, 1)
struct OmniVcamHeader {
    uint32_t magic;
    uint32_t version;
    uint32_t width;
    uint32_t height;
    uint32_t frameBytes;
    uint32_t numSlots;
    volatile int64_t writeSeq;
    uint64_t timestamp100ns;
    uint32_t reserved[6];
};
#pragma pack(pop)

static LONG g_dllRefCount = 0;
static HMODULE g_hModule = NULL;

static void DllAddRef() { InterlockedIncrement(&g_dllRefCount); }
static void DllRelease() { InterlockedDecrement(&g_dllRefCount); }

static void CopyMediaType(AM_MEDIA_TYPE* dst, const AM_MEDIA_TYPE* src) {
    *dst = *src;
    if (src->cbFormat > 0 && src->pbFormat) {
        dst->pbFormat = (BYTE*)CoTaskMemAlloc(src->cbFormat);
        if (dst->pbFormat) memcpy(dst->pbFormat, src->pbFormat, src->cbFormat);
        else dst->cbFormat = 0;
    } else {
        dst->pbFormat = NULL;
    }
    if (src->pUnk) src->pUnk->AddRef();
}

static void FreeMediaTypeFields(AM_MEDIA_TYPE* mt) {
    if (mt->cbFormat > 0 && mt->pbFormat) {
        CoTaskMemFree(mt->pbFormat);
        mt->pbFormat = NULL;
        mt->cbFormat = 0;
    }
    if (mt->pUnk) {
        mt->pUnk->Release();
        mt->pUnk = NULL;
    }
}

static int SubtypeToFmt(const GUID& g) {
    if (g == MEDIASUBTYPE_NV12) return FMT_NV12;
    if (g == MEDIASUBTYPE_I420) return FMT_I420;
    if (g == MEDIASUBTYPE_YUY2) return FMT_YUY2;
    if (g == MEDIASUBTYPE_RGB32) return FMT_RGB32;
    return -1;
}

static AM_MEDIA_TYPE* CreateVideoMediaType(int capIdx) {
    int presetIdx = (capIdx >= 0 && capIdx < CAP_COUNT) ? (capIdx / FMT_COUNT) : 0;
    int fmt = (capIdx >= 0) ? (capIdx % FMT_COUNT) : FMT_NV12;
    int w = VCAM_PRESETS[presetIdx].w;
    int h = VCAM_PRESETS[presetIdx].h;

    AM_MEDIA_TYPE* mt = (AM_MEDIA_TYPE*)CoTaskMemAlloc(sizeof(AM_MEDIA_TYPE));
    if (!mt) return NULL;
    ZeroMemory(mt, sizeof(AM_MEDIA_TYPE));

    VIDEOINFOHEADER* vih = (VIDEOINFOHEADER*)CoTaskMemAlloc(sizeof(VIDEOINFOHEADER));
    if (!vih) {
        CoTaskMemFree(mt);
        return NULL;
    }
    ZeroMemory(vih, sizeof(VIDEOINFOHEADER));

    mt->majortype = MEDIATYPE_Video;
    mt->bFixedSizeSamples = TRUE;
    mt->bTemporalCompression = FALSE;
    mt->formattype = FORMAT_VideoInfo;
    mt->cbFormat = sizeof(VIDEOINFOHEADER);
    mt->pbFormat = (BYTE*)vih;

    vih->AvgTimePerFrame = FRAME_DURATION;
    vih->bmiHeader.biSize = sizeof(BITMAPINFOHEADER);
    vih->bmiHeader.biWidth = w;
    vih->bmiHeader.biPlanes = 1;

    DWORD bytes = CalcSampleBytes(fmt, w, h);
    mt->lSampleSize = bytes;

    if (fmt == FMT_RGB32) {
        mt->subtype = MEDIASUBTYPE_RGB32;
        vih->bmiHeader.biHeight = -h;
        vih->bmiHeader.biBitCount = 32;
        vih->bmiHeader.biCompression = BI_RGB;
    } else if (fmt == FMT_YUY2) {
        mt->subtype = MEDIASUBTYPE_YUY2;
        vih->bmiHeader.biHeight = h;
        vih->bmiHeader.biBitCount = 16;
        vih->bmiHeader.biCompression = MAKEFOURCC('Y', 'U', 'Y', '2');
    } else if (fmt == FMT_I420) {
        mt->subtype = MEDIASUBTYPE_I420;
        vih->bmiHeader.biHeight = h;
        vih->bmiHeader.biBitCount = 12;
        vih->bmiHeader.biCompression = MAKEFOURCC('I', '4', '2', '0');
    } else {
        mt->subtype = MEDIASUBTYPE_NV12;
        vih->bmiHeader.biHeight = h;
        vih->bmiHeader.biBitCount = 12;
        vih->bmiHeader.biCompression = MAKEFOURCC('N', 'V', '1', '2');
    }

    vih->dwBitRate = (DWORD)((int64_t)mt->lSampleSize * 8LL * VCAM_FPS);
    vih->bmiHeader.biSizeImage = mt->lSampleSize;
    return mt;
}

class COmniMediaTypesEnum : public IEnumMediaTypes {
    LONG m_ref = 1;
    ULONG m_pos = 0;
public:
    COmniMediaTypesEnum(ULONG pos = 0) : m_pos(pos) { DllAddRef(); }
    ~COmniMediaTypesEnum() { DllRelease(); }

    HRESULT STDMETHODCALLTYPE QueryInterface(REFIID riid, void** ppv) override {
        if (!ppv) return E_POINTER;
        if (riid == IID_IUnknown || riid == IID_IEnumMediaTypes) {
            *ppv = static_cast<IEnumMediaTypes*>(this);
            AddRef();
            return S_OK;
        }
        *ppv = NULL;
        return E_NOINTERFACE;
    }
    ULONG STDMETHODCALLTYPE AddRef() override { return InterlockedIncrement(&m_ref); }
    ULONG STDMETHODCALLTYPE Release() override {
        LONG r = InterlockedDecrement(&m_ref);
        if (r == 0) delete this;
        return r;
    }

    HRESULT STDMETHODCALLTYPE Next(ULONG cMediaTypes, AM_MEDIA_TYPE** ppMediaTypes, ULONG* pcFetched) override {
        if (!ppMediaTypes) return E_POINTER;
        ULONG fetched = 0;
        while (fetched < cMediaTypes && m_pos < CAP_COUNT) {
            ppMediaTypes[fetched] = CreateVideoMediaType((int)m_pos);
            if (!ppMediaTypes[fetched]) return E_OUTOFMEMORY;
            m_pos++;
            fetched++;
        }
        if (pcFetched) *pcFetched = fetched;
        return (fetched == cMediaTypes) ? S_OK : S_FALSE;
    }
    HRESULT STDMETHODCALLTYPE Skip(ULONG c) override {
        m_pos += c;
        return (m_pos <= CAP_COUNT) ? S_OK : S_FALSE;
    }
    HRESULT STDMETHODCALLTYPE Reset() override {
        m_pos = 0;
        return S_OK;
    }
    HRESULT STDMETHODCALLTYPE Clone(IEnumMediaTypes** ppEnum) override {
        if (!ppEnum) return E_POINTER;
        *ppEnum = new COmniMediaTypesEnum(m_pos);
        return S_OK;
    }
};

class COmniFilter;

class COmniOutputPin : public IPin, public IAMStreamConfig, public IKsPropertySet, public IQualityControl {
    COmniFilter* m_filter;
    CRITICAL_SECTION m_cs;
    IPin* m_connectedTo = NULL;
    IMemInputPin* m_inputPin = NULL;
    IMemAllocator* m_allocator = NULL;
    AM_MEDIA_TYPE m_mt{};
    int m_fmt = FMT_NV12;
    int m_outW = VCAM_W;
    int m_outH = VCAM_H;
    bool m_bottomUpRgb = false;
    HANDLE m_thread = NULL;
    HANDLE m_stopEvt = NULL;

    void ApplyMediaTypeLocked();
    static DWORD WINAPI ThreadProc(LPVOID param);
    void WorkerLoop(HANDLE stopEvt);

public:
    COmniOutputPin(COmniFilter* filter);
    ~COmniOutputPin();

    HRESULT StartStreaming();
    void StopStreaming();

    // IUnknown (delegated to filter lifetime)
    HRESULT STDMETHODCALLTYPE QueryInterface(REFIID riid, void** ppv) override;
    ULONG STDMETHODCALLTYPE AddRef() override;
    ULONG STDMETHODCALLTYPE Release() override;

    // IPin
    HRESULT STDMETHODCALLTYPE Connect(IPin* pReceivePin, const AM_MEDIA_TYPE* pmt) override;
    HRESULT STDMETHODCALLTYPE ReceiveConnection(IPin*, const AM_MEDIA_TYPE*) override { return E_UNEXPECTED; }
    HRESULT STDMETHODCALLTYPE Disconnect() override;
    HRESULT STDMETHODCALLTYPE ConnectedTo(IPin** pPin) override;
    HRESULT STDMETHODCALLTYPE ConnectionMediaType(AM_MEDIA_TYPE* pmt) override;
    HRESULT STDMETHODCALLTYPE QueryPinInfo(PIN_INFO* pInfo) override;
    HRESULT STDMETHODCALLTYPE QueryDirection(PIN_DIRECTION* pPinDir) override;
    HRESULT STDMETHODCALLTYPE QueryId(LPWSTR* Id) override;
    HRESULT STDMETHODCALLTYPE QueryAccept(const AM_MEDIA_TYPE* pmt) override;
    HRESULT STDMETHODCALLTYPE EnumMediaTypes(IEnumMediaTypes** ppEnum) override;
    HRESULT STDMETHODCALLTYPE QueryInternalConnections(IPin**, ULONG* nPin) override { if (nPin) *nPin = 0; return E_NOTIMPL; }
    HRESULT STDMETHODCALLTYPE EndOfStream() override { return E_UNEXPECTED; }
    HRESULT STDMETHODCALLTYPE BeginFlush() override { return E_UNEXPECTED; }
    HRESULT STDMETHODCALLTYPE EndFlush() override { return E_UNEXPECTED; }
    HRESULT STDMETHODCALLTYPE NewSegment(REFERENCE_TIME, REFERENCE_TIME, double) override { return S_OK; }

    // IAMStreamConfig
    HRESULT STDMETHODCALLTYPE SetFormat(AM_MEDIA_TYPE* pmt) override;
    HRESULT STDMETHODCALLTYPE GetFormat(AM_MEDIA_TYPE** ppmt) override;
    HRESULT STDMETHODCALLTYPE GetNumberOfCapabilities(int* piCount, int* piSize) override;
    HRESULT STDMETHODCALLTYPE GetStreamCaps(int iIndex, AM_MEDIA_TYPE** ppmt, BYTE* pSCC) override;

    // IKsPropertySet
    HRESULT STDMETHODCALLTYPE Set(REFGUID, DWORD, LPVOID, DWORD, LPVOID, DWORD) override { return E_NOTIMPL; }
    HRESULT STDMETHODCALLTYPE Get(REFGUID guidPropSet, DWORD dwPropID, LPVOID, DWORD, LPVOID pPropData, DWORD cbPropData, DWORD* pcbReturned) override;
    HRESULT STDMETHODCALLTYPE QuerySupported(REFGUID guidPropSet, DWORD dwPropID, DWORD* pTypeSupport) override;

    // IQualityControl
    HRESULT STDMETHODCALLTYPE Notify(IBaseFilter*, Quality) override { return S_OK; }
    HRESULT STDMETHODCALLTYPE SetSink(IQualityControl*) override { return S_OK; }
};

class COmniPinEnum : public IEnumPins {
    LONG m_ref = 1;
    IPin* m_pin;
    ULONG m_pos = 0;
public:
    COmniPinEnum(IPin* pin, ULONG pos = 0) : m_pin(pin), m_pos(pos) {
        m_pin->AddRef();
        DllAddRef();
    }
    ~COmniPinEnum() {
        m_pin->Release();
        DllRelease();
    }
    HRESULT STDMETHODCALLTYPE QueryInterface(REFIID riid, void** ppv) override {
        if (!ppv) return E_POINTER;
        if (riid == IID_IUnknown || riid == IID_IEnumPins) {
            *ppv = static_cast<IEnumPins*>(this);
            AddRef();
            return S_OK;
        }
        *ppv = NULL;
        return E_NOINTERFACE;
    }
    ULONG STDMETHODCALLTYPE AddRef() override { return InterlockedIncrement(&m_ref); }
    ULONG STDMETHODCALLTYPE Release() override {
        LONG r = InterlockedDecrement(&m_ref);
        if (r == 0) delete this;
        return r;
    }
    HRESULT STDMETHODCALLTYPE Next(ULONG cPins, IPin** ppPins, ULONG* pcFetched) override {
        if (!ppPins) return E_POINTER;
        ULONG fetched = 0;
        if (cPins > 0 && m_pos == 0) {
            ppPins[0] = m_pin;
            m_pin->AddRef();
            m_pos = 1;
            fetched = 1;
        }
        if (pcFetched) *pcFetched = fetched;
        return (fetched == cPins) ? S_OK : S_FALSE;
    }
    HRESULT STDMETHODCALLTYPE Skip(ULONG c) override { m_pos += c; return (m_pos <= 1) ? S_OK : S_FALSE; }
    HRESULT STDMETHODCALLTYPE Reset() override { m_pos = 0; return S_OK; }
    HRESULT STDMETHODCALLTYPE Clone(IEnumPins** ppEnum) override {
        if (!ppEnum) return E_POINTER;
        *ppEnum = new COmniPinEnum(m_pin, m_pos);
        return S_OK;
    }
};

class COmniFilter : public IBaseFilter, public IAMFilterMiscFlags {
    LONG m_ref = 1;
    CRITICAL_SECTION m_cs;
    FILTER_STATE m_state = State_Stopped;
    IFilterGraph* m_graph = NULL;
    IReferenceClock* m_clock = NULL;
    WCHAR m_name[128] = L"OmniCapture Camera";
    COmniOutputPin* m_pin = NULL;

public:
    COmniFilter() {
        InitializeCriticalSection(&m_cs);
        DllAddRef();
        m_pin = new COmniOutputPin(this);
    }
    ~COmniFilter() {
        m_pin->StopStreaming();
        delete m_pin;
        if (m_clock) m_clock->Release();
        DeleteCriticalSection(&m_cs);
        DllRelease();
    }

    HRESULT STDMETHODCALLTYPE QueryInterface(REFIID riid, void** ppv) override {
        if (!ppv) return E_POINTER;
        if (riid == IID_IUnknown || riid == IID_IPersist || riid == IID_IMediaFilter || riid == IID_IBaseFilter) {
            *ppv = static_cast<IBaseFilter*>(this);
            AddRef();
            return S_OK;
        }
        if (riid == IID_IAMFilterMiscFlags) {
            *ppv = static_cast<IAMFilterMiscFlags*>(this);
            AddRef();
            return S_OK;
        }
        *ppv = NULL;
        return E_NOINTERFACE;
    }
    ULONG STDMETHODCALLTYPE AddRef() override { return InterlockedIncrement(&m_ref); }
    ULONG STDMETHODCALLTYPE Release() override {
        LONG r = InterlockedDecrement(&m_ref);
        if (r == 0) delete this;
        return r;
    }

    // IPersist
    HRESULT STDMETHODCALLTYPE GetClassID(CLSID* pClsID) override {
        if (!pClsID) return E_POINTER;
        *pClsID = CLSID_OmniCaptureCamera;
        return S_OK;
    }

    // IMediaFilter
    HRESULT STDMETHODCALLTYPE Stop() override {
        EnterCriticalSection(&m_cs);
        m_state = State_Stopped;
        LeaveCriticalSection(&m_cs);
        m_pin->StopStreaming();
        return S_OK;
    }
    HRESULT STDMETHODCALLTYPE Pause() override {
        EnterCriticalSection(&m_cs);
        FILTER_STATE prev = m_state;
        m_state = State_Paused;
        LeaveCriticalSection(&m_cs);
        if (prev == State_Stopped) return m_pin->StartStreaming();
        return S_OK;
    }
    HRESULT STDMETHODCALLTYPE Run(REFERENCE_TIME) override {
        EnterCriticalSection(&m_cs);
        FILTER_STATE prev = m_state;
        m_state = State_Running;
        LeaveCriticalSection(&m_cs);
        if (prev == State_Stopped) return m_pin->StartStreaming();
        return S_OK;
    }
    HRESULT STDMETHODCALLTYPE GetState(DWORD, FILTER_STATE* State) override {
        if (!State) return E_POINTER;
        EnterCriticalSection(&m_cs);
        *State = m_state;
        LeaveCriticalSection(&m_cs);
        return S_OK;
    }
    HRESULT STDMETHODCALLTYPE SetSyncSource(IReferenceClock* pClock) override {
        EnterCriticalSection(&m_cs);
        if (m_clock) m_clock->Release();
        m_clock = pClock;
        if (m_clock) m_clock->AddRef();
        LeaveCriticalSection(&m_cs);
        return S_OK;
    }
    HRESULT STDMETHODCALLTYPE GetSyncSource(IReferenceClock** pClock) override {
        if (!pClock) return E_POINTER;
        EnterCriticalSection(&m_cs);
        *pClock = m_clock;
        if (m_clock) m_clock->AddRef();
        LeaveCriticalSection(&m_cs);
        return S_OK;
    }

    // IBaseFilter
    HRESULT STDMETHODCALLTYPE EnumPins(IEnumPins** ppEnum) override {
        if (!ppEnum) return E_POINTER;
        *ppEnum = new COmniPinEnum(m_pin);
        return S_OK;
    }
    HRESULT STDMETHODCALLTYPE FindPin(LPCWSTR Id, IPin** ppPin) override {
        if (!ppPin) return E_POINTER;
        if (Id && lstrcmpW(Id, L"Capture") == 0) {
            *ppPin = m_pin;
            m_pin->AddRef();
            return S_OK;
        }
        *ppPin = NULL;
        return VFW_E_NOT_FOUND;
    }
    HRESULT STDMETHODCALLTYPE QueryFilterInfo(FILTER_INFO* pInfo) override {
        if (!pInfo) return E_POINTER;
        wcsncpy_s(pInfo->achName, m_name, 127);
        pInfo->pGraph = m_graph;
        if (m_graph) m_graph->AddRef();
        return S_OK;
    }
    HRESULT STDMETHODCALLTYPE JoinFilterGraph(IFilterGraph* pGraph, LPCWSTR pName) override {
        EnterCriticalSection(&m_cs);
        m_graph = pGraph;
        if (pName && pName[0]) wcsncpy_s(m_name, pName, 127);
        LeaveCriticalSection(&m_cs);
        return S_OK;
    }
    HRESULT STDMETHODCALLTYPE QueryVendorInfo(LPWSTR* pVendorInfo) override {
        if (!pVendorInfo) return E_POINTER;
        *pVendorInfo = (LPWSTR)CoTaskMemAlloc(64);
        if (*pVendorInfo) wcscpy_s(*pVendorInfo, 32, L"OmniCapture Desktop");
        return S_OK;
    }

    // IAMFilterMiscFlags
    ULONG STDMETHODCALLTYPE GetMiscFlags() override {
        return AM_FILTER_MISC_FLAGS_IS_SOURCE;
    }

    FILTER_STATE GetStateInternal() {
        EnterCriticalSection(&m_cs);
        FILTER_STATE st = m_state;
        LeaveCriticalSection(&m_cs);
        return st;
    }
};

// Pin implementation
COmniOutputPin::COmniOutputPin(COmniFilter* filter) : m_filter(filter) {
    InitializeCriticalSection(&m_cs);
    AM_MEDIA_TYPE* def = CreateVideoMediaType(FMT_NV12);
    if (def) {
        CopyMediaType(&m_mt, def);
        FreeMediaTypeFields(def);
        CoTaskMemFree(def);
    }
}

COmniOutputPin::~COmniOutputPin() {
    StopStreaming();
    Disconnect();
    FreeMediaTypeFields(&m_mt);
    DeleteCriticalSection(&m_cs);
}

HRESULT COmniOutputPin::QueryInterface(REFIID riid, void** ppv) {
    if (!ppv) return E_POINTER;
    if (riid == IID_IUnknown || riid == IID_IPin) {
        *ppv = static_cast<IPin*>(this);
        AddRef();
        return S_OK;
    }
    if (riid == IID_IAMStreamConfig) {
        *ppv = static_cast<IAMStreamConfig*>(this);
        AddRef();
        return S_OK;
    }
    if (riid == IID_IKsPropertySet) {
        *ppv = static_cast<IKsPropertySet*>(this);
        AddRef();
        return S_OK;
    }
    if (riid == IID_IQualityControl) {
        *ppv = static_cast<IQualityControl*>(this);
        AddRef();
        return S_OK;
    }
    *ppv = NULL;
    return E_NOINTERFACE;
}
ULONG COmniOutputPin::AddRef() { return m_filter->AddRef(); }
ULONG COmniOutputPin::Release() { return m_filter->Release(); }

void COmniOutputPin::ApplyMediaTypeLocked() {
    int fmt = SubtypeToFmt(m_mt.subtype);
    m_fmt = (fmt >= 0) ? fmt : FMT_NV12;
    m_outW = VCAM_W;
    m_outH = VCAM_H;
    m_bottomUpRgb = false;
    if (m_mt.formattype == FORMAT_VideoInfo && m_mt.pbFormat && m_mt.cbFormat >= sizeof(VIDEOINFOHEADER)) {
        const VIDEOINFOHEADER* vih = (const VIDEOINFOHEADER*)m_mt.pbFormat;
        int w = vih->bmiHeader.biWidth;
        int bh = vih->bmiHeader.biHeight;
        int absH = (bh < 0) ? -bh : bh;
        if (w >= 160 && w <= VCAM_MAX_W && absH >= 120 && absH <= VCAM_MAX_H) {
            m_outW = w;
            m_outH = absH;
        }
        m_bottomUpRgb = (m_fmt == FMT_RGB32 && bh > 0);
    }
}

HRESULT COmniOutputPin::QueryAccept(const AM_MEDIA_TYPE* pmt) {
    if (!pmt) return E_POINTER;
    if (pmt->majortype != MEDIATYPE_Video) return S_FALSE;
    if (SubtypeToFmt(pmt->subtype) < 0) return S_FALSE;
    if (pmt->formattype != FORMAT_VideoInfo || !pmt->pbFormat || pmt->cbFormat < sizeof(VIDEOINFOHEADER)) return S_FALSE;
    const VIDEOINFOHEADER* vih = (const VIDEOINFOHEADER*)pmt->pbFormat;
    int w = vih->bmiHeader.biWidth;
    int absH = vih->bmiHeader.biHeight < 0 ? -vih->bmiHeader.biHeight : vih->bmiHeader.biHeight;
    if (w < 160 || w > VCAM_MAX_W || absH < 120 || absH > VCAM_MAX_H) return S_FALSE;
    if ((w & 1) != 0 || (absH & 1) != 0) return S_FALSE;
    return S_OK;
}

HRESULT COmniOutputPin::Connect(IPin* pReceivePin, const AM_MEDIA_TYPE* pmt) {
    if (!pReceivePin) return E_POINTER;
    EnterCriticalSection(&m_cs);
    if (m_connectedTo) {
        LeaveCriticalSection(&m_cs);
        return VFW_E_ALREADY_CONNECTED;
    }

    AM_MEDIA_TYPE chosen{};
    bool found = false;
    bool alreadyReceived = false;
    if (pmt && QueryAccept(pmt) == S_OK) {
        CopyMediaType(&chosen, pmt);
        found = true;
    } else {
        for (int idx = 0; idx < CAP_COUNT; idx++) {
            AM_MEDIA_TYPE* cand = CreateVideoMediaType(idx);
            if (!cand) continue;
            if (pReceivePin->ReceiveConnection(this, cand) == S_OK) {
                CopyMediaType(&chosen, cand);
                FreeMediaTypeFields(cand);
                CoTaskMemFree(cand);
                found = true;
                alreadyReceived = true;
                break;
            }
            FreeMediaTypeFields(cand);
            CoTaskMemFree(cand);
        }
    }

    if (!found) {
        LeaveCriticalSection(&m_cs);
        return VFW_E_NO_ACCEPTABLE_TYPES;
    }

    if (!alreadyReceived && FAILED(pReceivePin->ReceiveConnection(this, &chosen))) {
        FreeMediaTypeFields(&chosen);
        LeaveCriticalSection(&m_cs);
        return VFW_E_TYPE_NOT_ACCEPTED;
    }

    const VIDEOINFOHEADER* vih = (const VIDEOINFOHEADER*)chosen.pbFormat;
    int chosenFmt = SubtypeToFmt(chosen.subtype);
    if (chosenFmt < 0) chosenFmt = FMT_NV12;
    int chosenW = vih ? vih->bmiHeader.biWidth : VCAM_W;
    int chosenH = vih ? (vih->bmiHeader.biHeight < 0 ? -vih->bmiHeader.biHeight : vih->bmiHeader.biHeight) : VCAM_H;
    DWORD neededBytes = CalcSampleBytes(chosenFmt, chosenW, chosenH);
    if (chosen.lSampleSize < neededBytes) chosen.lSampleSize = neededBytes;

    IMemInputPin* inp = NULL;
    if (FAILED(pReceivePin->QueryInterface(IID_IMemInputPin, (void**)&inp)) || !inp) {
        FreeMediaTypeFields(&chosen);
        LeaveCriticalSection(&m_cs);
        return VFW_E_NO_TRANSPORT;
    }
    IMemAllocator* alloc = NULL;
    ALLOCATOR_PROPERTIES req{}, actual{};
    req.cBuffers = 3;
    req.cbBuffer = chosen.lSampleSize;
    req.cbAlign = 16;
    if (FAILED(inp->GetAllocator(&alloc)) || !alloc) {
        CoCreateInstance(CLSID_MemoryAllocator, NULL, CLSCTX_INPROC_SERVER, IID_IMemAllocator, (void**)&alloc);
    }
    if (!alloc || FAILED(alloc->SetProperties(&req, &actual)) || FAILED(inp->NotifyAllocator(alloc, FALSE))) {
        if (alloc) alloc->Release();
        inp->Release();
        FreeMediaTypeFields(&chosen);
        LeaveCriticalSection(&m_cs);
        return VFW_E_NO_TRANSPORT;
    }

    FreeMediaTypeFields(&m_mt);
    CopyMediaType(&m_mt, &chosen);
    FreeMediaTypeFields(&chosen);
    ApplyMediaTypeLocked();
    m_connectedTo = pReceivePin;
    m_connectedTo->AddRef();
    m_inputPin = inp;
    m_allocator = alloc;
    LeaveCriticalSection(&m_cs);
    return S_OK;
}

HRESULT COmniOutputPin::Disconnect() {
    StopStreaming();
    EnterCriticalSection(&m_cs);
    if (m_allocator) { m_allocator->Decommit(); m_allocator->Release(); m_allocator = NULL; }
    if (m_inputPin) { m_inputPin->Release(); m_inputPin = NULL; }
    if (m_connectedTo) { m_connectedTo->Release(); m_connectedTo = NULL; }
    LeaveCriticalSection(&m_cs);
    return S_OK;
}

HRESULT COmniOutputPin::ConnectedTo(IPin** pPin) {
    if (!pPin) return E_POINTER;
    EnterCriticalSection(&m_cs);
    *pPin = m_connectedTo;
    if (*pPin) (*pPin)->AddRef();
    LeaveCriticalSection(&m_cs);
    return *pPin ? S_OK : VFW_E_NOT_CONNECTED;
}

HRESULT COmniOutputPin::ConnectionMediaType(AM_MEDIA_TYPE* pmt) {
    if (!pmt) return E_POINTER;
    EnterCriticalSection(&m_cs);
    if (!m_connectedTo) { LeaveCriticalSection(&m_cs); return VFW_E_NOT_CONNECTED; }
    CopyMediaType(pmt, &m_mt);
    LeaveCriticalSection(&m_cs);
    return S_OK;
}

HRESULT COmniOutputPin::QueryPinInfo(PIN_INFO* pInfo) {
    if (!pInfo) return E_POINTER;
    pInfo->pFilter = m_filter;
    m_filter->AddRef();
    pInfo->dir = PINDIR_OUTPUT;
    wcscpy_s(pInfo->achName, L"Capture");
    return S_OK;
}

HRESULT COmniOutputPin::QueryDirection(PIN_DIRECTION* pPinDir) {
    if (!pPinDir) return E_POINTER;
    *pPinDir = PINDIR_OUTPUT;
    return S_OK;
}

HRESULT COmniOutputPin::QueryId(LPWSTR* Id) {
    if (!Id) return E_POINTER;
    *Id = (LPWSTR)CoTaskMemAlloc(32);
    if (!*Id) return E_OUTOFMEMORY;
    wcscpy_s(*Id, 16, L"Capture");
    return S_OK;
}

HRESULT COmniOutputPin::EnumMediaTypes(IEnumMediaTypes** ppEnum) {
    if (!ppEnum) return E_POINTER;
    *ppEnum = new COmniMediaTypesEnum();
    return S_OK;
}

// IAMStreamConfig
HRESULT COmniOutputPin::SetFormat(AM_MEDIA_TYPE* pmt) {
    if (!pmt) return E_POINTER;
    if (QueryAccept(pmt) != S_OK) return VFW_E_INVALIDMEDIATYPE;
    EnterCriticalSection(&m_cs);
    if (m_connectedTo) { LeaveCriticalSection(&m_cs); return VFW_E_ALREADY_CONNECTED; }
    FreeMediaTypeFields(&m_mt);
    CopyMediaType(&m_mt, pmt);
    ApplyMediaTypeLocked();
    LeaveCriticalSection(&m_cs);
    return S_OK;
}

HRESULT COmniOutputPin::GetFormat(AM_MEDIA_TYPE** ppmt) {
    if (!ppmt) return E_POINTER;
    EnterCriticalSection(&m_cs);
    *ppmt = (AM_MEDIA_TYPE*)CoTaskMemAlloc(sizeof(AM_MEDIA_TYPE));
    if (!*ppmt) { LeaveCriticalSection(&m_cs); return E_OUTOFMEMORY; }
    CopyMediaType(*ppmt, &m_mt);
    LeaveCriticalSection(&m_cs);
    return S_OK;
}

HRESULT COmniOutputPin::GetNumberOfCapabilities(int* piCount, int* piSize) {
    if (!piCount || !piSize) return E_POINTER;
    *piCount = CAP_COUNT;
    *piSize = sizeof(VIDEO_STREAM_CONFIG_CAPS);
    return S_OK;
}

HRESULT COmniOutputPin::GetStreamCaps(int iIndex, AM_MEDIA_TYPE** ppmt, BYTE* pSCC) {
    if (!ppmt || !pSCC) return E_POINTER;
    if (iIndex < 0 || iIndex >= CAP_COUNT) return S_FALSE;
    *ppmt = CreateVideoMediaType(iIndex);
    if (!*ppmt) return E_OUTOFMEMORY;
    int w = VCAM_PRESETS[iIndex / FMT_COUNT].w;
    int h = VCAM_PRESETS[iIndex / FMT_COUNT].h;
    int fmt = iIndex % FMT_COUNT;
    VIDEO_STREAM_CONFIG_CAPS* scc = (VIDEO_STREAM_CONFIG_CAPS*)pSCC;
    ZeroMemory(scc, sizeof(VIDEO_STREAM_CONFIG_CAPS));
    scc->guid = FORMAT_VideoInfo;
    scc->VideoStandard = AnalogVideo_None;
    scc->InputSize.cx = w;
    scc->InputSize.cy = h;
    scc->MinOutputSize.cx = 160;
    scc->MinOutputSize.cy = 120;
    scc->MaxOutputSize.cx = VCAM_MAX_W;
    scc->MaxOutputSize.cy = VCAM_MAX_H;
    scc->OutputGranularityX = 2;
    scc->OutputGranularityY = 2;
    scc->MinFrameInterval = 10000000LL / 60;
    scc->MaxFrameInterval = 10000000LL / 15;
    scc->MinBitsPerSecond = CalcSampleBytes(fmt, 160, 120) * 8 * 15;
    scc->MaxBitsPerSecond = CalcSampleBytes(fmt, VCAM_MAX_W, VCAM_MAX_H) * 8 * 60;
    return S_OK;
}

// IKsPropertySet
HRESULT COmniOutputPin::Get(REFGUID guidPropSet, DWORD dwPropID, LPVOID, DWORD, LPVOID pPropData, DWORD cbPropData, DWORD* pcbReturned) {
    if (guidPropSet != AMPROPSETID_Pin) return E_PROP_SET_UNSUPPORTED;
    if (dwPropID != AMPROPERTY_PIN_CATEGORY) return E_PROP_ID_UNSUPPORTED;
    if (pcbReturned) *pcbReturned = sizeof(GUID);
    if (!pPropData) return S_OK;
    if (cbPropData < sizeof(GUID)) return E_UNEXPECTED;
    *(GUID*)pPropData = PIN_CATEGORY_CAPTURE;
    return S_OK;
}

HRESULT COmniOutputPin::QuerySupported(REFGUID guidPropSet, DWORD dwPropID, DWORD* pTypeSupport) {
    if (guidPropSet != AMPROPSETID_Pin) return E_PROP_SET_UNSUPPORTED;
    if (dwPropID != AMPROPERTY_PIN_CATEGORY) return E_PROP_ID_UNSUPPORTED;
    if (pTypeSupport) *pTypeSupport = KSPROPERTY_SUPPORT_GET;
    return S_OK;
}

struct OmniWorkerArgs {
    COmniOutputPin* pin;
    HANDLE stopEvt;
};

HRESULT COmniOutputPin::StartStreaming() {
    EnterCriticalSection(&m_cs);
    if (!m_connectedTo || !m_allocator || !m_inputPin) {
        LeaveCriticalSection(&m_cs);
        return S_OK;
    }
    if (m_thread) {
        LeaveCriticalSection(&m_cs);
        return S_OK;
    }
    m_allocator->Commit();
    HANDLE stopEvt = CreateEventW(NULL, TRUE, FALSE, NULL);
    if (!stopEvt) {
        LeaveCriticalSection(&m_cs);
        return E_OUTOFMEMORY;
    }
    OmniWorkerArgs* args = new OmniWorkerArgs{ this, stopEvt };
    m_stopEvt = stopEvt;
    m_thread = CreateThread(NULL, 0, ThreadProc, args, 0, NULL);
    if (!m_thread) {
        delete args;
        CloseHandle(stopEvt);
        m_stopEvt = NULL;
        LeaveCriticalSection(&m_cs);
        return E_FAIL;
    }
    LeaveCriticalSection(&m_cs);
    return S_OK;
}

void COmniOutputPin::StopStreaming() {
    HANDLE thr = NULL;
    HANDLE evt = NULL;
    IMemAllocator* alloc = NULL;
    EnterCriticalSection(&m_cs);
    thr = m_thread;
    evt = m_stopEvt;
    alloc = m_allocator;
    m_thread = NULL;
    m_stopEvt = NULL;
    LeaveCriticalSection(&m_cs);

    if (evt) SetEvent(evt);
    if (alloc) alloc->Decommit();
    if (thr) {
        WaitForSingleObject(thr, INFINITE);
        CloseHandle(thr);
    }
    if (evt) CloseHandle(evt);
}

DWORD WINAPI COmniOutputPin::ThreadProc(LPVOID param) {
    OmniWorkerArgs* args = (OmniWorkerArgs*)param;
    COmniOutputPin* pin = args->pin;
    HANDLE stopEvt = args->stopEvt;
    delete args;
    pin->WorkerLoop(stopEvt);
    return 0;
}

static inline uint8_t clamp_u8(int v) {
    return (uint8_t)(v < 0 ? 0 : (v > 255 ? 255 : v));
}

static void ScaleCropNv12(const uint8_t* src, int srcW, int srcH, uint8_t* dst, int dstW, int dstH) {
    if (srcW == dstW && srcH == dstH) {
        memcpy(dst, src, (size_t)dstW * dstH * 3 / 2);
        return;
    }
    int cropW = srcW;
    int cropH = srcH;
    int cropX = 0;
    int cropY = 0;
    if ((int64_t)srcW * dstH > (int64_t)dstW * srcH) {
        cropW = ((srcH * dstW) / dstH) & ~1;
        if (cropW < 2) cropW = 2;
        if (cropW > srcW) cropW = srcW;
        cropX = ((srcW - cropW) / 2) & ~1;
    } else if ((int64_t)srcW * dstH < (int64_t)dstW * srcH) {
        cropH = ((srcW * dstH) / dstW) & ~1;
        if (cropH < 2) cropH = 2;
        if (cropH > srcH) cropH = srcH;
        cropY = ((srcH - cropH) / 2) & ~1;
    }

    int xMapY[VCAM_MAX_W];
    int xMapUv[VCAM_MAX_W / 2];
    for (int x = 0; x < dstW; x++) {
        int sx = cropX + (x * cropW) / dstW;
        if (sx >= srcW) sx = srcW - 1;
        xMapY[x] = sx;
    }
    int halfDstW = dstW >> 1;
    int halfSrcW = srcW >> 1;
    int halfCropW = cropW >> 1;
    int halfCropX = cropX >> 1;
    for (int x = 0; x < halfDstW; x++) {
        int sx2 = halfCropX + (x * halfCropW) / halfDstW;
        if (sx2 >= halfSrcW) sx2 = halfSrcW - 1;
        xMapUv[x] = sx2 * 2;
    }

    const uint8_t* srcY = src;
    const uint8_t* srcUV = src + (size_t)srcW * srcH;
    uint8_t* dstY = dst;
    uint8_t* dstUV = dst + (size_t)dstW * dstH;

    for (int y = 0; y < dstH; y++) {
        int sy = cropY + (y * cropH) / dstH;
        if (sy >= srcH) sy = srcH - 1;
        const uint8_t* sRow = srcY + (size_t)sy * srcW;
        uint8_t* dRow = dstY + (size_t)y * dstW;
        for (int x = 0; x < dstW; x++) {
            dRow[x] = sRow[xMapY[x]];
        }
    }

    int halfDstH = dstH >> 1;
    int halfSrcH = srcH >> 1;
    int halfCropH = cropH >> 1;
    int halfCropY = cropY >> 1;
    for (int y = 0; y < halfDstH; y++) {
        int sy2 = halfCropY + (y * halfCropH) / halfDstH;
        if (sy2 >= halfSrcH) sy2 = halfSrcH - 1;
        const uint8_t* sRow = srcUV + (size_t)sy2 * srcW;
        uint8_t* dRow = dstUV + (size_t)y * dstW;
        for (int x = 0; x < halfDstW; x++) {
            int sOff = xMapUv[x];
            dRow[x * 2 + 0] = sRow[sOff + 0];
            dRow[x * 2 + 1] = sRow[sOff + 1];
        }
    }
}

static void Nv12ToI420(const uint8_t* nv12, uint8_t* dst, int w, int h) {
    const int yBytes = w * h;
    const int uvPlaneBytes = (w / 2) * (h / 2);
    memcpy(dst, nv12, yBytes);
    const uint8_t* srcUv = nv12 + yBytes;
    uint8_t* dstU = dst + yBytes;
    uint8_t* dstV = dstU + uvPlaneBytes;
    for (int i = 0; i < uvPlaneBytes; i++) {
        dstU[i] = srcUv[i * 2 + 0];
        dstV[i] = srcUv[i * 2 + 1];
    }
}

static void Nv12ToYuy2(const uint8_t* nv12, uint8_t* dst, int w, int h) {
    const uint8_t* yPlane = nv12;
    const uint8_t* uvPlane = nv12 + (w * h);
    for (int y = 0; y < h; y++) {
        const uint8_t* yRow = yPlane + y * w;
        const uint8_t* uvRow = uvPlane + (y >> 1) * w;
        uint8_t* dRow = dst + y * w * 2;
        for (int x = 0; x < w; x += 2) {
            dRow[x * 2 + 0] = yRow[x];
            dRow[x * 2 + 1] = uvRow[x];
            dRow[x * 2 + 2] = yRow[x + 1];
            dRow[x * 2 + 3] = uvRow[x + 1];
        }
    }
}

static void Nv12ToBgfx32(const uint8_t* nv12, uint8_t* dst, int w, int h, bool bottomUp) {
    const uint8_t* yPlane = nv12;
    const uint8_t* uvPlane = nv12 + (w * h);
    for (int y = 0; y < h; y++) {
        const uint8_t* yRow = yPlane + y * w;
        const uint8_t* uvRow = uvPlane + (y >> 1) * w;
        int dstY = bottomUp ? (h - 1 - y) : y;
        uint8_t* dRow = dst + dstY * w * 4;
        for (int x = 0; x < w; x++) {
            int Y = (int)yRow[x] - 16;
            int U = (int)uvRow[(x & ~1)] - 128;
            int V = (int)uvRow[(x & ~1) + 1] - 128;
            int C = 298 * Y;
            int R = (C + 409 * V + 128) >> 8;
            int G = (C - 100 * U - 208 * V + 128) >> 8;
            int B = (C + 516 * U + 128) >> 8;
            dRow[x * 4 + 0] = clamp_u8(B);
            dRow[x * 4 + 1] = clamp_u8(G);
            dRow[x * 4 + 2] = clamp_u8(R);
            dRow[x * 4 + 3] = 255;
        }
    }
}

void COmniOutputPin::WorkerLoop(HANDLE stopEvt) {
    uint8_t* nv12Tmp = new uint8_t[NV12_BYTES];
    uint8_t* nv12Out = new uint8_t[VCAM_MAX_W * VCAM_MAX_H * 3 / 2];
    // Dark charcoal standby frame (NV12)
    memset(nv12Tmp, 24, VCAM_W * VCAM_H);
    memset(nv12Tmp + VCAM_W * VCAM_H, 128, VCAM_W * VCAM_H / 2);

    HANDLE hMap = NULL;
    uint8_t* mapBase = NULL;
    int64_t frameIndex = 0;

    LARGE_INTEGER freq, nextTick;
    QueryPerformanceFrequency(&freq);
    QueryPerformanceCounter(&nextTick);
    int64_t stepTicks = freq.QuadPart / VCAM_FPS;

    while (WaitForSingleObject(stopEvt, 0) != WAIT_OBJECT_0) {
        if (m_filter->GetStateInternal() == State_Paused) {
            WaitForSingleObject(stopEvt, 15);
            QueryPerformanceCounter(&nextTick);
            continue;
        }

        if (!mapBase) {
            hMap = OpenFileMappingW(FILE_MAP_READ, FALSE, L"Local\\OmniCaptureVCamVideo");
            if (hMap) {
                mapBase = (uint8_t*)MapViewOfFile(hMap, FILE_MAP_READ, 0, 0, 0);
                if (!mapBase) { CloseHandle(hMap); hMap = NULL; }
            }
        }

        bool copiedLive = false;
        if (mapBase) {
            OmniVcamHeader* hdr = (OmniVcamHeader*)mapBase;
            if (hdr->magic == OMNI_VCAM_MAGIC && hdr->width == VCAM_W && hdr->height == VCAM_H && hdr->writeSeq > 0) {
                int64_t seq = hdr->writeSeq;
                int slot = (int)(seq % (int64_t)hdr->numSlots);
                const uint8_t* src = mapBase + sizeof(OmniVcamHeader) + (size_t)slot * hdr->frameBytes;
                memcpy(nv12Tmp, src, NV12_BYTES);
                copiedLive = true;
            }
        }

        // If writer stopped, show dark standby cleanly (reopen on next loop)
        if (!copiedLive && mapBase) {
            UnmapViewOfFile(mapBase);
            CloseHandle(hMap);
            mapBase = NULL;
            hMap = NULL;
        }

        int outW = m_outW;
        int outH = m_outH;
        int outFmt = m_fmt;
        bool bottomUp = m_bottomUpRgb;
        DWORD outBytes = CalcSampleBytes(outFmt, outW, outH);
        const uint8_t* sendNv12 = nv12Tmp;
        if (outW != VCAM_W || outH != VCAM_H) {
            ScaleCropNv12(nv12Tmp, VCAM_W, VCAM_H, nv12Out, outW, outH);
            sendNv12 = nv12Out;
        }

        IMediaSample* sample = NULL;
        if (SUCCEEDED(m_allocator->GetBuffer(&sample, NULL, NULL, 0)) && sample) {
            if (WaitForSingleObject(stopEvt, 0) == WAIT_OBJECT_0) {
                sample->Release();
                break;
            }
            BYTE* ptr = NULL;
            if (SUCCEEDED(sample->GetPointer(&ptr)) && ptr && sample->GetSize() >= (LONG)outBytes) {
                if (outFmt == FMT_RGB32) {
                    Nv12ToBgfx32(sendNv12, ptr, outW, outH, bottomUp);
                } else if (outFmt == FMT_YUY2) {
                    Nv12ToYuy2(sendNv12, ptr, outW, outH);
                } else if (outFmt == FMT_I420) {
                    Nv12ToI420(sendNv12, ptr, outW, outH);
                } else {
                    memcpy(ptr, sendNv12, outBytes);
                }
                sample->SetActualDataLength((LONG)outBytes);
                REFERENCE_TIME rtStart = frameIndex * FRAME_DURATION;
                REFERENCE_TIME rtStop = rtStart + FRAME_DURATION;
                sample->SetTime(&rtStart, &rtStop);
                sample->SetSyncPoint(TRUE);
                sample->SetDiscontinuity(frameIndex == 0);
                m_inputPin->Receive(sample);
            }
            sample->Release();
        } else {
            WaitForSingleObject(stopEvt, 10);
            continue;
        }

        frameIndex++;
        nextTick.QuadPart += stepTicks;
        LARGE_INTEGER now;
        QueryPerformanceCounter(&now);
        DWORD waitMs = 33;
        if (nextTick.QuadPart > now.QuadPart) {
            waitMs = (DWORD)(((nextTick.QuadPart - now.QuadPart) * 1000LL) / freq.QuadPart);
            if (waitMs < 1) waitMs = 1;
            if (waitMs > 50) waitMs = 50;
        } else {
            nextTick.QuadPart = now.QuadPart;
        }
        WaitForSingleObject(stopEvt, waitMs);
    }

    if (mapBase) UnmapViewOfFile(mapBase);
    if (hMap) CloseHandle(hMap);
    delete[] nv12Out;
    delete[] nv12Tmp;
}

class COmniFactory : public IClassFactory {
    LONG m_ref = 1;
public:
    COmniFactory() { DllAddRef(); }
    ~COmniFactory() { DllRelease(); }
    HRESULT STDMETHODCALLTYPE QueryInterface(REFIID riid, void** ppv) override {
        if (!ppv) return E_POINTER;
        if (riid == IID_IUnknown || riid == IID_IClassFactory) {
            *ppv = static_cast<IClassFactory*>(this);
            AddRef();
            return S_OK;
        }
        *ppv = NULL;
        return E_NOINTERFACE;
    }
    ULONG STDMETHODCALLTYPE AddRef() override { return InterlockedIncrement(&m_ref); }
    ULONG STDMETHODCALLTYPE Release() override {
        LONG r = InterlockedDecrement(&m_ref);
        if (r == 0) delete this;
        return r;
    }
    HRESULT STDMETHODCALLTYPE CreateInstance(IUnknown* pOuter, REFIID riid, void** ppv) override {
        if (pOuter) return CLASS_E_NOAGGREGATION;
        COmniFilter* f = new COmniFilter();
        HRESULT hr = f->QueryInterface(riid, ppv);
        f->Release();
        return hr;
    }
    HRESULT STDMETHODCALLTYPE LockServer(BOOL fLock) override {
        if (fLock) DllAddRef(); else DllRelease();
        return S_OK;
    }
};

// DirectShow REGFILTER2 / FilterData matching MEDIATYPE_Video + MEDIASUBTYPE_NV12
static const BYTE kFilterData[] = {
    0x02,0x00,0x00,0x00, 0x00,0x00,0x20,0x00, 0x01,0x00,0x00,0x00, 0x00,0x00,0x00,0x00,
    0x30,0x70,0x69,0x33, 0x08,0x00,0x00,0x00, 0x00,0x00,0x00,0x00, 0x01,0x00,0x00,0x00,
    0x00,0x00,0x00,0x00, 0x00,0x00,0x00,0x00, 0x30,0x74,0x79,0x33, 0x00,0x00,0x00,0x00,
    0x38,0x00,0x00,0x00, 0x48,0x00,0x00,0x00,
    // MEDIATYPE_Video {73646976-0000-0010-8000-00AA00389B71}
    0x76,0x69,0x64,0x73, 0x00,0x00,0x10,0x00, 0x80,0x00,0x00,0xAA, 0x00,0x38,0x9B,0x71,
    // MEDIASUBTYPE_NV12 {3231564E-0000-0010-8000-00AA00389B71}
    0x4E,0x56,0x31,0x32, 0x00,0x00,0x10,0x00, 0x80,0x00,0x00,0xAA, 0x00,0x38,0x9B,0x71
};

static const WCHAR* kClsidStr = L"{E6F29A10-4D3C-4B2E-9F1A-8D2C6E4B1001}";
static const WCHAR* kCatClsidStr = L"{860BB310-5D01-11D0-BD3B-00A0C911CE86}";
static const WCHAR* kFriendlyName = L"OmniCapture Camera";

static HRESULT RegisterIntoRoot(HKEY root) {
    WCHAR dllPath[MAX_PATH] = {0};
    GetModuleFileNameW(g_hModule, dllPath, MAX_PATH);

    WCHAR key1[256];
    swprintf_s(key1, L"Software\\Classes\\CLSID\\%s", kClsidStr);
    HKEY hk1 = NULL;
    if (RegCreateKeyExW(root, key1, 0, NULL, 0, KEY_WRITE, NULL, &hk1, NULL) != ERROR_SUCCESS) {
        return E_ACCESSDENIED;
    }
    RegSetValueExW(hk1, NULL, 0, REG_SZ, (const BYTE*)kFriendlyName, (DWORD)((wcslen(kFriendlyName) + 1) * sizeof(WCHAR)));
    HKEY hkInproc = NULL;
    if (RegCreateKeyExW(hk1, L"InprocServer32", 0, NULL, 0, KEY_WRITE, NULL, &hkInproc, NULL) == ERROR_SUCCESS) {
        RegSetValueExW(hkInproc, NULL, 0, REG_SZ, (const BYTE*)dllPath, (DWORD)((wcslen(dllPath) + 1) * sizeof(WCHAR)));
        const WCHAR* tm = L"Both";
        RegSetValueExW(hkInproc, L"ThreadingModel", 0, REG_SZ, (const BYTE*)tm, (DWORD)((wcslen(tm) + 1) * sizeof(WCHAR)));
        RegCloseKey(hkInproc);
    }
    RegCloseKey(hk1);

    WCHAR key2[256];
    swprintf_s(key2, L"Software\\Classes\\CLSID\\%s\\Instance\\%s", kCatClsidStr, kClsidStr);
    HKEY hk2 = NULL;
    if (RegCreateKeyExW(root, key2, 0, NULL, 0, KEY_WRITE, NULL, &hk2, NULL) != ERROR_SUCCESS) {
        return E_ACCESSDENIED;
    }
    RegSetValueExW(hk2, L"FriendlyName", 0, REG_SZ, (const BYTE*)kFriendlyName, (DWORD)((wcslen(kFriendlyName) + 1) * sizeof(WCHAR)));
    RegSetValueExW(hk2, L"CLSID", 0, REG_SZ, (const BYTE*)kClsidStr, (DWORD)((wcslen(kClsidStr) + 1) * sizeof(WCHAR)));
    RegSetValueExW(hk2, L"FilterData", 0, REG_BINARY, kFilterData, sizeof(kFilterData));
    RegCloseKey(hk2);
    return S_OK;
}

static HRESULT UnregisterFromRoot(HKEY root) {
    WCHAR key1[256], key2[256];
    swprintf_s(key1, L"Software\\Classes\\CLSID\\%s", kClsidStr);
    swprintf_s(key2, L"Software\\Classes\\CLSID\\%s\\Instance\\%s", kCatClsidStr, kClsidStr);
    RegDeleteTreeW(root, key2);
    RegDeleteTreeW(root, key1);
    return S_OK;
}

extern "C" BOOL WINAPI DllMain(HINSTANCE hinst, DWORD reason, LPVOID) {
    if (reason == DLL_PROCESS_ATTACH) {
        g_hModule = hinst;
        DisableThreadLibraryCalls(hinst);
    }
    return TRUE;
}

extern "C" HRESULT STDAPICALLTYPE DllCanUnloadNow() {
    return (g_dllRefCount == 0) ? S_OK : S_FALSE;
}

extern "C" HRESULT STDAPICALLTYPE DllGetClassObject(REFCLSID rclsid, REFIID riid, LPVOID* ppv) {
    if (!ppv) return E_POINTER;
    if (rclsid != CLSID_OmniCaptureCamera) return CLASS_E_CLASSNOTAVAILABLE;
    COmniFactory* f = new COmniFactory();
    HRESULT hr = f->QueryInterface(riid, ppv);
    f->Release();
    return hr;
}

extern "C" HRESULT STDAPICALLTYPE DllRegisterServer() {
    if (SUCCEEDED(RegisterIntoRoot(HKEY_LOCAL_MACHINE))) {
        return S_OK;
    }
    return RegisterIntoRoot(HKEY_CURRENT_USER);
}

extern "C" HRESULT STDAPICALLTYPE DllUnregisterServer() {
    UnregisterFromRoot(HKEY_LOCAL_MACHINE);
    UnregisterFromRoot(HKEY_CURRENT_USER);
    return S_OK;
}

extern "C" HRESULT STDAPICALLTYPE DllInstall(BOOL bInstall, LPCWSTR cmdLine) {
    if (bInstall) {
        if (cmdLine && wcsstr(cmdLine, L"user")) return RegisterIntoRoot(HKEY_CURRENT_USER);
        return DllRegisterServer();
    }
    return DllUnregisterServer();
}
