#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <sddl.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

#pragma pack(push, 1)
struct OmniVcamHeader {
    uint32_t magic;       // 'OMVC' = 0x43564D4F
    uint32_t version;     // 1
    uint32_t width;       // 1280
    uint32_t height;      // 720
    uint32_t frameBytes;  // 1280 * 720 * 3 / 2
    uint32_t numSlots;    // 3
    volatile int64_t writeSeq;
    uint64_t timestamp100ns;
    uint32_t reserved[6];
};
#pragma pack(pop)

// Exact OBS Studio win-dshow shared-memory-queue layout
enum ObsQueueState {
    OBS_QUEUE_STATE_INVALID = 0,
    OBS_QUEUE_STATE_STARTING = 1,
    OBS_QUEUE_STATE_READY = 2,
    OBS_QUEUE_STATE_STOPPING = 3,
};

struct ObsQueueHeader {
    volatile uint32_t write_idx;
    volatile uint32_t read_idx;
    volatile uint32_t state;
    uint32_t offsets[3];
    uint32_t type;
    uint32_t cx;
    uint32_t cy;
    uint64_t interval;
    uint32_t reserved[8];
};

static const uint32_t OMNI_VCAM_MAGIC = 0x43564D4F;
static const int WIDTH = 1280;
static const int HEIGHT = 720;
static const int FRAME_BYTES = WIDTH * HEIGHT * 3 / 2;
static const int NUM_SLOTS = 3;
static const uint32_t OBS_FRAME_HEADER_SIZE = 32;
static inline DWORD Align32(DWORD v) { return (v + 31u) & ~31u; }

int main() {
    // Allow AppContainer / Restricted AppContainer / Authenticated Users read access to shared frames
    SECURITY_ATTRIBUTES sa{};
    sa.nLength = sizeof(sa);
    sa.bInheritHandle = FALSE;
    PSECURITY_DESCRIPTOR pSD = NULL;
    if (ConvertStringSecurityDescriptorToSecurityDescriptorW(
            L"D:(A;;GA;;;SY)(A;;GA;;;BA)(A;;GA;;;OW)(A;;GR;;;AU)(A;;GR;;;AC)(A;;GR;;;S-1-15-2-2)",
            SDDL_REVISION_1, &pSD, NULL)) {
        sa.lpSecurityDescriptor = pSD;
    }

    // 1. OmniCapture Camera shared memory
    HANDLE hOmniMap = CreateFileMappingW(
        INVALID_HANDLE_VALUE,
        pSD ? &sa : NULL,
        PAGE_READWRITE,
        0,
        sizeof(OmniVcamHeader) + NUM_SLOTS * FRAME_BYTES,
        L"Local\\OmniCaptureVCamVideo"
    );
    if (!hOmniMap) {
        if (pSD) LocalFree(pSD);
        fprintf(stderr, "CreateFileMappingW(OmniCaptureVCamVideo) failed: %lu\n", GetLastError());
        return 1;
    }

    uint8_t* omniBase = (uint8_t*)MapViewOfFile(hOmniMap, FILE_MAP_ALL_ACCESS, 0, 0, 0);
    if (!omniBase) {
        if (pSD) LocalFree(pSD);
        CloseHandle(hOmniMap);
        return 1;
    }

    OmniVcamHeader* omniHdr = (OmniVcamHeader*)omniBase;
    omniHdr->magic = OMNI_VCAM_MAGIC;
    omniHdr->version = 1;
    omniHdr->width = WIDTH;
    omniHdr->height = HEIGHT;
    omniHdr->frameBytes = FRAME_BYTES;
    omniHdr->numSlots = NUM_SLOTS;
    if (omniHdr->writeSeq < 0) omniHdr->writeSeq = 0;

    // 2. OBS Virtual Camera shared memory (only if OBS isn't actively holding it)
    HANDLE hObsMap = NULL;
    uint8_t* obsBase = NULL;
    ObsQueueHeader* obsHdr = NULL;
    uint32_t obsOff[3] = {0, 0, 0};

    HANDLE hExistingObs = OpenFileMappingW(FILE_MAP_READ, FALSE, L"OBSVirtualCamVideo");
    if (hExistingObs) {
        CloseHandle(hExistingObs);
    } else {
        DWORD sz = Align32((DWORD)sizeof(ObsQueueHeader));
        for (int i = 0; i < 3; i++) {
            obsOff[i] = sz;
            sz = Align32(sz + OBS_FRAME_HEADER_SIZE + (DWORD)FRAME_BYTES);
        }
        hObsMap = CreateFileMappingW(INVALID_HANDLE_VALUE, pSD ? &sa : NULL, PAGE_READWRITE, 0, sz, L"OBSVirtualCamVideo");
        if (hObsMap) {
            obsBase = (uint8_t*)MapViewOfFile(hObsMap, FILE_MAP_ALL_ACCESS, 0, 0, 0);
            if (obsBase) {
                obsHdr = (ObsQueueHeader*)obsBase;
                ZeroMemory(obsHdr, sizeof(ObsQueueHeader));
                obsHdr->state = OBS_QUEUE_STATE_STARTING;
                obsHdr->type = 0; // SHARED_QUEUE_TYPE_VIDEO
                obsHdr->cx = WIDTH;
                obsHdr->cy = HEIGHT;
                obsHdr->interval = 333333ULL; // 30 fps
                for (int i = 0; i < 3; i++) obsHdr->offsets[i] = obsOff[i];
            } else {
                CloseHandle(hObsMap);
                hObsMap = NULL;
            }
        }
    }
    if (pSD) { LocalFree(pSD); pSD = NULL; }

    HANDLE hIn = GetStdHandle(STD_INPUT_HANDLE);
    uint8_t* frameBuf = new uint8_t[FRAME_BYTES];

    fprintf(stdout, "OMNI_VCAM_READY obs=%d\n", obsHdr ? 1 : 0);
    fflush(stdout);

    LARGE_INTEGER freq;
    QueryPerformanceFrequency(&freq);

    for (;;) {
        DWORD totalRead = 0;
        while (totalRead < (DWORD)FRAME_BYTES) {
            DWORD chunk = 0;
            BOOL ok = ReadFile(hIn, frameBuf + totalRead, (DWORD)FRAME_BYTES - totalRead, &chunk, NULL);
            if (!ok || chunk == 0) {
                goto cleanup;
            }
            totalRead += chunk;
        }

        LARGE_INTEGER qpc;
        QueryPerformanceCounter(&qpc);
        uint64_t ts100ns = (uint64_t)((qpc.QuadPart * 10000000ULL) / freq.QuadPart);

        // Write to OmniCapture Camera queue
        int64_t nextSeq = omniHdr->writeSeq + 1;
        int omniSlot = (int)(nextSeq % NUM_SLOTS);
        memcpy(omniBase + sizeof(OmniVcamHeader) + (size_t)omniSlot * FRAME_BYTES, frameBuf, FRAME_BYTES);
        omniHdr->timestamp100ns = ts100ns;
        MemoryBarrier();
        InterlockedExchange64(&omniHdr->writeSeq, nextSeq);

        // Mirror to OBS Virtual Camera queue (for Zoom / HKLM browsers)
        if (obsHdr) {
            uint32_t inc = obsHdr->write_idx + 1;
            obsHdr->write_idx = inc;
            int obsSlot = (int)(inc % 3);
            uint8_t* slotBase = obsBase + obsOff[obsSlot];
            *(uint64_t*)slotBase = ts100ns;
            memcpy(slotBase + OBS_FRAME_HEADER_SIZE, frameBuf, FRAME_BYTES);
            MemoryBarrier();
            obsHdr->read_idx = inc;
            obsHdr->state = OBS_QUEUE_STATE_READY;
        }
    }

cleanup:
    if (omniHdr) {
        InterlockedExchange64(&omniHdr->writeSeq, 0);
        MemoryBarrier();
    }
    if (obsHdr) {
        obsHdr->state = OBS_QUEUE_STATE_STOPPING;
        MemoryBarrier();
        UnmapViewOfFile(obsBase);
    }
    if (hObsMap) CloseHandle(hObsMap);
    delete[] frameBuf;
    UnmapViewOfFile(omniBase);
    CloseHandle(hOmniMap);
    return 0;
}
