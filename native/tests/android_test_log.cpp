// Standalone CPU test shell. Bionic's liblog comes from Android's system image.
#include <cstdarg>
#include <cstdio>
extern "C" int __android_log_vprint(int, const char* tag, const char* fmt, va_list args) {
    if (tag) std::fprintf(stderr, "[%s] ", tag);
    int count=std::vfprintf(stderr, fmt, args);
    std::fputc('\n', stderr);
    return count;
}
extern "C" int __android_log_write(int, const char* tag, const char* text) {
    return std::fprintf(stderr, "[%s] %s\n", tag?tag:"log", text?text:"");
}
