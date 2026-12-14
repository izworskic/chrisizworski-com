"use strict";
const fs=require("node:fs"),path=require("node:path");
const {assess}=require("./benchmark-maritime-program.cjs"),{planProgram}=require("./lib/maritime-program.cjs");
const root=path.resolve(__dirname,".."),dir="docs/programs/great-lakes-maritime",read=p=>fs.readFileSync(path.join(root,p),"utf8"),json=p=>JSON.parse(read(p));
const exists=p=>typeof p==="string"&&!path.isAbsolute(p)&&!p.split(/[\\/]/).includes("..")&&fs.existsSync(path.join(root,p))&&fs.statSync(path.join(root,p)).isFile();
const args=process.argv.slice(2);
if(args.length!==0&&!(args.length===2&&args[0]==="--context")){console.error("Usage: node scripts/maritime-program.cjs [--context local-json-file]");process.exit(2)}
const p=json(dir+"/portfolio.json"),r=json("benchmarks/tool-network-registry.json"),baseline=assess(p,r,exists,read("public/assets/freighters-waterways.js"));
const context=args.length?JSON.parse(fs.readFileSync(args[1],"utf8")):null;
const result=planProgram(p,r,json(dir+"/rules.json"),json(dir+"/research.json"),json(dir+"/history.json"),json(dir+"/execution.json"),baseline,exists,context);
console.log(JSON.stringify({baseline,...result},null,2));if(result.errors.length)process.exitCode=1;
