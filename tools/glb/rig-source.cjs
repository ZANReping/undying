// Match the browser's model dependencies, replacing the streamed mesh
// with the same full-resolution arrays used in the standalone build.
'use strict'
const fs=require('node:fs'),path=require('node:path')
const read=name=>fs.readFileSync(path.join(__dirname,'../..',name),'utf8')
const scripts=Array.from(read('index.html').matchAll(/<script src="([\w.-]+\.js)(?:\?v=\d+)?">/g),m=>m[1])
const first=scripts.indexOf('post.js'),last=scripts.indexOf('model.js')
if(first<0||last<first)throw Error('Cannot locate model scripts in index.html')
module.exports=['rigdata.js','refinements.js','loddata.js',...scripts.slice(first,last+1)].map(read).join('\n')
