#pragma once
#include "js.hpp"

namespace undy {
class CanvasLibrary {
public:
    CanvasLibrary() = default;
    CanvasLibrary(const CanvasLibrary &) = delete;
    CanvasLibrary &operator=(const CanvasLibrary &) = delete;
    void install(v8::Isolate *);
    void shutdown();
private:
    struct Storage;
    Storage *data = nullptr;
};
}
