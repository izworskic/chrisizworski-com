"use strict";
const fs=require("node:fs"),path=require("node:path");
const {assess}=require("./benchmark-maritime-program.cjs"),{planProgram}=require("./lib/maritime-program.cjs");
const root=path.resolve(__dirname,".."),dir="docs/programs/great-lakes-maritime",read=p=>fs.readFileSync(path.join(root,p),"utf8"),json=p=>JSON.parse(read(p));
const exists=p=>typeof p==="string"&&!path.isAbsolute(p)&&!p.split(/[\\/]/).includes("..")&&fs.existsSync(path.join(root,p))&&fs.statSync(path.join(root,p)).isFile();
const args=process.argv.slice(2),compact=args[0]==="--next";if(compact)args.shift();
if(args.length!==0&&!(args.length===2&&args[0]==="--context")){console.error("Usage: node scripts/maritime-program.cjs [--next] [--context local-json-file]");process.exit(2)}
const p=json(dir+"/portfolio.json"),r=json("benchmarks/tool-network-registry.json"),baseline=assess(p,r,exists,read("public/assets/freighters-waterways.js"));
const context=args.length?JSON.parse(fs.readFileSync(args[1],"utf8")):null;
const result=planProgram(p,r,json(dir+"/rules.json"),json(dir+"/research.json"),json(dir+"/history.json"),json(dir+"/execution.json"),baseline,exists,context);
const output=compact?{
 errors:result.errors,
 objective:"Prioritize sustained incremental site revenue from existing tools. Help visitors choose a ship, time and public viewpoint with honest uncertainty.",
 benchmark:{locations:baseline.sourceLocations,integrated:baseline.hubLocations,candidates:baseline.candidates,knownPoints:baseline.knownPoints,knownWeight:baseline.knownWeight,total:baseline.total},
 targets:p.targets,
 context:result.controller.context,
 next:result.controller.next,
 alternatives:result.controller.ranked.slice(1,4).map(({id,state,priority,priorityBand,scope})=>({id,state,priority,priorityBand,scope})),
 unfinished:result.continuity.unfinished.map(({itemId,pr,head,next,reason})=>({itemId,pr,head,next,reason})),
 action:"Apply Growth OS and Experience OS. Check existing PR ownership and intake. Priority points are planning estimates only. This report grants no authority."
}:{baseline,...result};
console.log(JSON.stringify(output,null,2));if(result.errors.length)process.exitCode=1;
