import {test} from "node:test";
import assert from "node:assert/strict";
import {readSearchPage} from "./searchRange.ts";
const timeout={code:"57014",message:"statement timeout"};
const denied={code:"42501",message:"denied"};
const rows=(n:number)=>Array.from({length:n},(_,i)=>({id:i+1}));
const ok=(data:{id:number}[],count:number|null=null)=>Promise.resolve({data,count,error:null});
const fail=(error:typeof timeout)=>Promise.resolve({data:null,count:null,error});
test("exact success preserves exact count, no retry",async()=>{
  const r=await readSearchPage(()=>ok(rows(24),80),()=>{throw Error("unexpected retry")},0,24);
  assert.equal(r.total,80);assert.equal(r.hasNext,true);assert.equal(r.rows.length,24);assert.equal(r.recovered,false);
});
test("timeout with 25 rows displays 24 and next without pretending exact count",async()=>{
  const r=await readSearchPage(()=>fail(timeout),()=>ok(rows(25)),0,24);
  assert.equal(r.total,null);assert.equal(r.hasNext,true);assert.equal(r.rows.length,24);assert.equal(r.error,null);assert.equal(r.recovered,true);
});
test("timeout with final page and 5 rows proves count from offset",async()=>{
  const r=await readSearchPage(()=>fail(timeout),()=>ok(rows(5)),24,24);
  assert.equal(r.total,29);assert.equal(r.hasNext,false);
});
test("first page truly empty",async()=>{
  const r=await readSearchPage(()=>fail(timeout),()=>ok([]),0,24);
  assert.equal(r.total,0);assert.equal(r.rows.length,0);assert.equal(r.hasNext,false);
});
test("out-of-range empty fallback cannot prove exact total",async()=>{
  const r=await readSearchPage(()=>fail(timeout),()=>ok([]),72,24);
  assert.equal(r.total,null);assert.equal(r.hasNext,false);
});
test("other DB errors are not masked",async()=>{
  const r=await readSearchPage(()=>fail(denied),()=>{throw Error("unexpected retry")},0,24);
  assert.equal(r.error,denied);assert.equal(r.total,null);assert.equal(r.recovered,false);
});
test("second error appears truthfully; no fabricated total",async()=>{
  const r=await readSearchPage(()=>fail(timeout),()=>fail(timeout),0,24);
  assert.equal(r.error,timeout);assert.equal(r.total,null);assert.equal(r.recovered,false);
});
