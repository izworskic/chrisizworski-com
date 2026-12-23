import fs from "node:fs";
import planner from "../public/assets/mackinac-ferry-decision.js";
import {ferryExperienceMarkup} from "./mackinac-ferry-experience.mjs";
import {priceGuide} from "./mackinac-ferry-prices.mjs";

const file="public/mackinac-island/ferry-planner/index.html";
const html=fs.readFileSync(file,"utf8");
const feed=JSON.parse(fs.readFileSync("public/data/mackinac-ferry.json","utf8"));
const start=html.indexOf('<section class="shell ferry-lab"');
const end=html.indexOf("<!-- ferry-experience:end -->");
if(start<0||end<=start||!ferryExperienceMarkup().includes('id="ferry-form"'))throw Error("Ferry decision engine missing");
for(const s of ["day-trip","with-kids","2-day-itinerary","from-detroit","from-chicago","from-traverse-city","from-grand-rapids","limited-walking","bike-day","fall"]){
  if(fs.existsSync("public/mackinac-island/"+s+"/index.html"))throw Error("Retired intent page recreated: "+s);
}
// This is part of the normal site build, including data-only updates. No live fetch during deploy.
const today=planner.eastern().today;
const next=html.slice(0,start)+ferryExperienceMarkup(priceGuide(feed,today),planner.fareLead(feed,today,today))+"\n"+html.slice(end);
if(next!==html)fs.writeFileSync(file,next);
console.log("Built dated Mackinac ferry comparison on the existing canonical page.");
