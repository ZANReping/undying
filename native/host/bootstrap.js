'use strict'
globalThis.self=globalThis
globalThis.performance={now:__millis}
globalThis.console={log:__log,info:__log,warn:__log,error:__log,debug:__log,
 assert(value,...details){if(!value)__log(...details)},time(){},timeEnd(){}}
// No script loader or network. All sources are selected and bundled at build.
globalThis.__eventBatch=function(text){
 const events=JSON.parse(text)
 for(const evt of events)nativeEvent(JSON.stringify(evt))
}

