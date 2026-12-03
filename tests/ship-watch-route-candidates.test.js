'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {assemble,DEFINITIONS}=require('../scripts/build-ship-watch-route-candidates.cjs');
const feature=(id,p)=>({attributes:{orig_fid:id},geometry:{paths:[p]}});
test('source links join in explicit reviewed candidate order and orient correctly',()=>{
 const doc={features:[feature(2,[[1,2],[1,1]]),feature(1,[[1,0],[1,1]])]};
 assert.deepEqual(assemble(doc,[1,2],[1,0]).channel,[[0,1],[1,1],[2,1]]);
});
test('missing, branching or disconnected source path fails instead of drawing shortcut',()=>{
 assert.throws(()=>assemble({features:[feature(1,[[1,0],[1,1]])]},[1,2],[1,0]),/missing/);
 assert.throws(()=>assemble({features:[feature(1,[[1,0],[1,1]]),feature(2,[[1,1.01],[1,2]])]},[1,2],[1,0]),/disconnected/);
 assert.throws(()=>assemble({features:[feature(1,[[1,0],[1,1]]),feature(1,[[1,0],[2,0]])]},[1],[1,0]),/ambiguous/);
 assert.equal(DEFINITIONS.length,6);
});
