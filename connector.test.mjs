import test from "node:test";
import assert from "node:assert/strict";
import {parsePlugin,permissions} from "./protocol.mjs";
const manifest={schema:"yodx-plugin-v1",apiVersion:"1",id:"demo.notes",publisher:"Demo",name:"Notes",version:"1.0.0",description:"Managed notes",contributes:{connector:"obsidian-v1"}};
test("explicit host capabilities only",()=>{
  assert.deepEqual(permissions(manifest),["obsidian.readSelected","obsidian.writeManaged"]);
  for(const connector of ["file",{},null,"obsidian-v2"])assert.throws(()=>parsePlugin({...manifest,contributes:{connector}}));
  assert.throws(()=>parsePlugin({...manifest,contributes:{...manifest.contributes,source:{}}}));
  assert.throws(()=>parsePlugin({...manifest,contributes:{...manifest.contributes,path:"/"}}));
});
