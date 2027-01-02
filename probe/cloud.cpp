// A tiny cloud provider on Windows' Cloud Files API, as OneDrive is one. Throwaway, demo data only.
// cloud.exe <sync root> <store>: commands on stdin: free (every file becomes online-only), offline, online, list, quit.
#include <windows.h>
#include <cfapi.h>
#include <cstdio>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <string>
#include <vector>
#include <atomic>
#pragma comment(lib, "cldapi.lib")
#pragma comment(lib, "ole32.lib")
#pragma comment(lib, "advapi32.lib")
namespace fs = std::filesystem;
static std::atomic<bool> offline{false};
static std::atomic<int> fetches{0};
static std::string narrow(const std::wstring& w) { int n = WideCharToMultiByte(CP_UTF8, 0, w.c_str(), -1, 0, 0, 0, 0); std::string s(n ? n - 1 : 0, 0); WideCharToMultiByte(CP_UTF8, 0, w.c_str(), -1, s.data(), n, 0, 0); return s; }
static void say(const std::string& t) { static CRITICAL_SECTION* c = [] { auto p = new CRITICAL_SECTION; InitializeCriticalSection(p); return p; }(); EnterCriticalSection(c); std::cout << t << std::endl; LeaveCriticalSection(c); }
static std::string hex(HRESULT h) { char b[16]; sprintf_s(b, "%08lx", (unsigned long)h); return b; }
static void CALLBACK onFetch(const CF_CALLBACK_INFO* info, const CF_CALLBACK_PARAMETERS* p) {
  std::wstring store((const wchar_t*)info->FileIdentity, info->FileIdentityLength / 2);
  LONGLONG at = p->FetchData.RequiredFileOffset.QuadPart, left = p->FetchData.RequiredLength.QuadPart, size = info->FileSize.QuadPart;
  std::wstring who = info->ProcessInfo && info->ProcessInfo->ImagePath ? fs::path(info->ProcessInfo->ImagePath).filename().wstring() : L"?";
  fetches++;
  say("fetch " + std::string(offline ? "REFUSED " : "") + narrow(who) + " " + std::to_string(at) + "+" + std::to_string(left) + "/" + std::to_string(size) + " " + narrow(fs::path(info->NormalizedPath).filename().wstring()));
  CF_OPERATION_INFO op{}; op.StructSize = sizeof(op); op.Type = CF_OPERATION_TYPE_TRANSFER_DATA; op.ConnectionKey = info->ConnectionKey; op.TransferKey = info->TransferKey; op.RequestKey = info->RequestKey;
  CF_OPERATION_PARAMETERS o{}; o.ParamSize = (ULONG)(FIELD_OFFSET(CF_OPERATION_PARAMETERS, TransferData) + sizeof(o.TransferData));
  if (offline) { o.TransferData.CompletionStatus = (NTSTATUS)0xC000CF12L; o.TransferData.Offset = p->FetchData.RequiredFileOffset; o.TransferData.Length = p->FetchData.RequiredLength; HRESULT r = CfExecute(&op, &o); if (FAILED(r)) say("refuse failed " + hex(r)); return; }
  std::ifstream in(fs::path(store), std::ios::binary); in.seekg(at); std::vector<char> buf(1 << 20);
  while (left > 0) {
    LONGLONG n = left < (LONGLONG)buf.size() ? left : (LONGLONG)buf.size(); in.read(buf.data(), n);
    o.TransferData.CompletionStatus = 0; o.TransferData.Buffer = buf.data(); o.TransferData.Offset.QuadPart = at; o.TransferData.Length.QuadPart = n;
    HRESULT r = CfExecute(&op, &o); if (FAILED(r)) { say("transfer failed " + hex(r)); return; } at += n; left -= n;
  }
}
int wmain(int argc, wchar_t** argv) {
  SetConsoleOutputCP(CP_UTF8);
  std::wstring root = argv[1], store = argv[2]; fs::create_directories(root); fs::create_directories(store);
  CF_SYNC_REGISTRATION reg{}; reg.StructSize = sizeof(reg); reg.ProviderName = L"ProbeCloud"; reg.ProviderVersion = L"1"; reg.ProviderId = {0x3a1b2c3d, 0x1111, 0x2222, {1,2,3,4,5,6,7,8}};
  CF_SYNC_POLICIES pol{}; pol.StructSize = sizeof(pol); pol.Hydration.Primary = CF_HYDRATION_POLICY_FULL; pol.Population.Primary = CF_POPULATION_POLICY_ALWAYS_FULL; pol.InSync = CF_INSYNC_POLICY_NONE; pol.HardLink = CF_HARDLINK_POLICY_NONE;
  HRESULT r = CfRegisterSyncRoot(root.c_str(), &reg, &pol, CF_REGISTER_FLAG_DISABLE_ON_DEMAND_POPULATION_ON_ROOT); say("register " + hex(r)); if (FAILED(r)) return 1;
  CF_CALLBACK_REGISTRATION table[] = {{CF_CALLBACK_TYPE_FETCH_DATA, onFetch}, CF_CALLBACK_REGISTRATION_END}; CF_CONNECTION_KEY key;
  r = CfConnectSyncRoot(root.c_str(), table, nullptr, CF_CONNECT_FLAG_REQUIRE_PROCESS_INFO | CF_CONNECT_FLAG_REQUIRE_FULL_FILE_PATH, &key); say("connect " + hex(r)); if (FAILED(r)) return 1;
  int stored = 0; std::string cmd;
  while (std::getline(std::cin, cmd)) {
    if (!cmd.empty() && cmd.back() == '\r') cmd.pop_back();
    if (cmd == "offline") offline = true; else if (cmd == "online") offline = false; else if (cmd == "quit") break;
    else if (cmd == "free") {
      int files = 0, dirs = 0, bad = 0; std::vector<fs::path> all; for (auto& e : fs::recursive_directory_iterator(root)) all.push_back(e.path());
      for (auto& path : all) {
        bool dir = fs::is_directory(path); std::wstring id = (fs::path(store) / std::to_wstring(stored++)).wstring();
        DWORD had = GetFileAttributesW(path.c_str()); if (had & FILE_ATTRIBUTE_READONLY) SetFileAttributesW(path.c_str(), had & ~FILE_ATTRIBUTE_READONLY);
        if (!dir) fs::copy_file(path, id, fs::copy_options::overwrite_existing);
        HANDLE h; HRESULT q = CfOpenFileWithOplock(path.c_str(), (CF_OPEN_FILE_FLAGS)(CF_OPEN_FILE_FLAG_WRITE_ACCESS | CF_OPEN_FILE_FLAG_EXCLUSIVE), &h);
        if (SUCCEEDED(q)) { q = CfConvertToPlaceholder(h, id.c_str(), (DWORD)(id.size() * 2), dir ? CF_CONVERT_FLAG_MARK_IN_SYNC : (CF_CONVERT_FLAGS)(CF_CONVERT_FLAG_MARK_IN_SYNC | CF_CONVERT_FLAG_DEHYDRATE), nullptr, nullptr); CfCloseHandle(h); }
        if (had & FILE_ATTRIBUTE_READONLY) SetFileAttributesW(path.c_str(), had);
        if (FAILED(q)) { bad++; say("convert failed " + hex(q) + " " + narrow(path.filename().wstring())); } else (dir ? dirs : files)++;
      }
      say("freed " + std::to_string(files) + " files, " + std::to_string(dirs) + " folders, " + std::to_string(bad) + " failed");
    }
    say("fetches " + std::to_string(fetches) + " done " + cmd);
  }
  CfDisconnectSyncRoot(key); CfUnregisterSyncRoot(root.c_str()); return 0;
}
