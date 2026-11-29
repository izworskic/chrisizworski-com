/* Heirloom Variety Matchmaker: the variety list and the matching rules, shared by the page (runs in
 * the browser, no server call) and lib/matchmaker.js (kept for the /api/matchmaker contract).
 * Scores are a transparent rule of thumb, not a trial result. */
(function (root) {
  'use strict';
  const varieties = [
    {
      name: "Stupice Tomato",
      type: "Tomato",
      days: 55,
      zones: [3, 7],
      sun: 6,
      spaces: ["large", "medium", "raised"],
      difficulty: 0,
      goals: ["flavor", "yield", "seed"],
      note: "an early tomato worth considering for shorter seasons",
      seed_saving: "Tomatoes mostly self-pollinate. Separate varieties by about 10 to 25 feet when practical, save seed from fully ripe fruit, ferment the seed and gel for 2 to 3 days, rinse, and dry thoroughly before storage.",
    },
    {
      name: "Brandywine Tomato",
      type: "Tomato",
      days: 80,
      zones: [5, 7],
      sun: 8,
      spaces: ["large", "medium", "raised"],
      difficulty: 1,
      goals: ["flavor", "rare"],
      note: "a classic slicing tomato prized for rich flavor when the season and space allow it",
      seed_saving: "Tomatoes mostly self-pollinate. Separate varieties by about 10 to 25 feet when practical, ferment seed from fully ripe fruit for 2 to 3 days, rinse clean, and dry for 2 to 3 weeks before storing cool and dark.",
    },
    {
      name: "Black Krim Tomato",
      type: "Tomato",
      days: 75,
      zones: [5, 7],
      sun: 7,
      spaces: ["large", "medium", "raised"],
      difficulty: 1,
      goals: ["flavor", "rare"],
      note: "a dark-fruited heirloom with a distinctive savory flavor and midseason maturity",
      seed_saving: "Save seed from fully ripe, true-to-type fruit. Ferment the seed and pulp in a small jar for 2 to 3 days, rinse, then dry completely. Modest separation or blossom bagging helps keep varieties pure.",
    },
    {
      name: "Tiny Tim Tomato",
      type: "Tomato",
      days: 60,
      zones: [3, 7],
      sun: 6,
      spaces: ["raised", "balcony"],
      difficulty: 0,
      goals: ["yield", "flavor", "seed"],
      note: "a compact cherry tomato suited to containers, patios, and short northern seasons",
      seed_saving: "Choose a fully ripe fruit from a healthy plant, ferment its seed and gel for 2 to 3 days, rinse, and dry completely. Tomatoes are mostly self-pollinating, making this a good first seed-saving crop.",
    },
    {
      name: "Amish Paste Tomato",
      type: "Tomato",
      days: 80,
      zones: [5, 7],
      sun: 8,
      spaces: ["large", "medium", "raised"],
      difficulty: 1,
      goals: ["yield", "seed", "flavor"],
      note: "a meaty paste tomato that earns its space when sauce, canning, and preserving are the goal",
      seed_saving: "Select fully ripe fruit from vigorous plants, ferment the seed and gel for 2 to 3 days, rinse, and dry thoroughly. Keep some distance from other tomatoes or bag blossoms when strict purity matters.",
    },
    {
      name: "Jimmy Nardello's Pepper",
      type: "Pepper",
      days: 75,
      zones: [5, 7],
      sun: 8,
      spaces: ["large", "medium", "raised", "balcony"],
      difficulty: 1,
      goals: ["flavor", "yield", "seed"],
      note: "a sweet frying pepper with strong flavor and a manageable plant size",
      seed_saving: "Peppers can cross through insect pollination. Separate varieties substantially or bag blossoms for pure seed. Let peppers reach full mature color, remove seed, and air-dry it for 1 to 2 weeks before storage.",
    },
    {
      name: "Fish Pepper",
      type: "Pepper",
      days: 80,
      zones: [5, 7],
      sun: 7,
      spaces: ["medium", "raised", "balcony"],
      difficulty: 1,
      goals: ["rare", "flavor", "seed"],
      note: "a compact, variegated pepper with culinary history and genuine conversation value",
      seed_saving: "Bag blossoms or isolate from other peppers to prevent crossing. Allow fruit to reach full color, remove seed with gloves, and dry it completely for 1 to 2 weeks before labeling and storing.",
    },
    {
      name: "Provider Bush Bean",
      type: "Bean",
      days: 50,
      zones: [3, 7],
      sun: 6,
      spaces: ["large", "medium", "raised", "balcony"],
      difficulty: 0,
      goals: ["yield", "seed", "flavor"],
      note: "a fast, productive bush bean that performs well for new gardeners and short seasons",
      seed_saving: "Beans mostly self-pollinate. Leave selected pods on healthy plants until they are brown and brittle, shell them, and dry the beans for another 1 to 2 weeks before cool, dry storage.",
    },
    {
      name: "Cherokee Trail of Tears Bean",
      type: "Bean",
      days: 65,
      zones: [4, 7],
      sun: 6,
      spaces: ["large", "medium", "raised"],
      difficulty: 1,
      goals: ["rare", "seed", "yield"],
      note: "a historically significant pole bean that produces edible pods and dry beans on a trellis",
      seed_saving: "Beans mostly self-pollinate, though some crossing is possible. Let pods dry fully on the vine, shell them, discard damaged seed, and dry the remainder thoroughly before labeling and storage.",
    },
    {
      name: "Suyo Long Cucumber",
      type: "Cucumber",
      days: 60,
      zones: [4, 7],
      sun: 7,
      spaces: ["large", "medium", "raised"],
      difficulty: 1,
      goals: ["flavor", "yield", "rare"],
      note: "a crisp, productive cucumber that grows especially well upward on a trellis",
      seed_saving: "Cucumbers cross readily with other cucumbers. Hand-pollinate and tape a flower closed, or isolate varieties. Let the fruit become fully mature and yellow, ferment the seed for 1 to 3 days, rinse, and dry.",
    },
    {
      name: "Black Seeded Simpson Lettuce",
      type: "Lettuce",
      days: 45,
      zones: [3, 7],
      sun: 4,
      spaces: ["large", "medium", "raised", "balcony"],
      difficulty: 0,
      goals: ["yield", "seed", "flavor"],
      note: "a quick loose-leaf lettuce that tolerates partial shade and repeated harvests",
      seed_saving: "Lettuce mostly self-pollinates. Let several plants bolt and flower, then collect the fluffy mature seed heads as they dry. Finish drying indoors and separate chaff before storage.",
    },
    {
      name: "Paris Market Carrot",
      type: "Carrot",
      days: 55,
      zones: [3, 7],
      sun: 5,
      spaces: ["medium", "raised", "balcony"],
      difficulty: 1,
      goals: ["flavor", "rare", "yield"],
      note: "a small round carrot that fits shallow soil and containers better than long-rooted types",
      seed_saving: "Carrots are biennial and cross with other carrots and wild Queen Anne's lace. Overwinter selected roots, replant in spring, isolate flowering plants, and harvest dry seed heads in the second season.",
    },
    {
      name: "Minnesota Midget Melon",
      type: "Melon",
      days: 65,
      zones: [4, 7],
      sun: 8,
      spaces: ["large", "medium", "raised"],
      difficulty: 1,
      goals: ["flavor", "rare"],
      note: "a compact, early melon bred for northern seasons where full-size melons often run out of time",
      seed_saving: "Melons cross readily with other melons of the same species. Hand-pollinate or isolate. Save seed from fully ripe fruit, rinse it free of pulp, and dry it thoroughly for 1 to 2 weeks.",
    },
    {
      name: "Aunt Molly's Ground Cherry",
      type: "Ground cherry",
      days: 70,
      zones: [4, 7],
      sun: 6,
      spaces: ["large", "medium", "raised", "balcony"],
      difficulty: 0,
      goals: ["rare", "flavor", "yield"],
      note: "a sweet husked fruit that drops when ripe",
      seed_saving: "Ground cherries mostly self-pollinate. Mash fully ripe fruit in water, allow good seed to settle, pour off pulp, rinse, and dry the seed on a screen or coffee filter before storage.",
    },
    {
      name: "Long Pie Pumpkin",
      type: "Winter squash",
      days: 100,
      zones: [5, 7],
      sun: 8,
      spaces: ["large"],
      difficulty: 2,
      goals: ["rare", "yield", "seed"],
      note: "an unusual long-necked pie pumpkin suited to gardeners with room and a reliably long season",
      seed_saving: "Squash crosses readily within its species. Hand-pollinate and tape blossoms closed or isolate varieties. Let fruit fully mature, cure it, scoop seed, wash it clean, and dry it for 2 to 3 weeks.",
    },
    {
      name: "Red Russian Kale",
      type: "Kale",
      days: 50,
      zones: [3, 7],
      sun: 4,
      spaces: ["large", "medium", "raised", "balcony"],
      difficulty: 0,
      goals: ["yield", "flavor", "seed"],
      note: "a cold-hardy leafy crop that remains useful when sun, heat, or season length are limited",
      seed_saving: "Kale is biennial and crosses with other Brassica napus crops. Overwinter several plants, isolate flowering plants in the second year, and harvest pods when they turn tan but before they shatter.",
    },
  ];

  // Explicit aliases preserve the original quiz/API vocabulary. Unknown input is not full sun.
  const codes={
    zone:{'3-4':['zone 3 to 4','zone 3-4','zone 3','zone 4','3','4'],'5':['zone 5'],'6a':['zone 6a','zone 6a: bay city, michigan area','zone 6a (bay city)'],'6b-7':['zone 6b to 7','zone 6b-7','zone 6b','zone 7','6b','7']},
    sun:{full:['full sun','full sun: 8+ hours','8+ hours'],mostly:['mostly sunny','6 to 8 hours','mostly sunny: 6 to 8 hours'],partial:['partial shade','4 to 6 hours','partial shade: 4 to 6 hours'],shade:['mostly shaded','under 4 hours','mostly shaded: under 4 hours']},
    space:{large:['large in-ground garden','large in-ground'],medium:['medium in-ground garden','medium in-ground'],raised:['raised beds or containers','raised beds','raised beds or big containers'],balcony:['very small space: balcony or patio','balcony or patio','balcony','patio']},
    experience:{beginner:['first or second season','first-season gardener'],intermediate:['a few years'],experienced:[],expert:['i keep varieties']},
    goal:{flavor:['best flavor'],seed:['seed to save','seed saving','save seeds'],yield:['high yield','a big harvest','productive'],rare:['something unusual','rare varieties']}
  };
  const SPACE={large:'a large in-ground garden',medium:'a medium in-ground garden',raised:'raised beds or containers',balcony:'a balcony or patio'};
  const LEVEL=['a first-season gardener','a gardener with a few seasons behind them','an experienced gardener','a variety keeper'];
  const GOAL={flavor:'flavor',seed:'seed saving',yield:'harvest',rare:'unusual varieties'};
  function normalize(answers){
    if(!answers||typeof answers!=='object'||Array.isArray(answers))return null;
    const a={};
    for(const key of Object.keys(codes)){
      if(typeof answers[key]!=='string'||answers[key].length>500)return null;
      const t=answers[key].trim().toLowerCase();
      const found=Object.keys(codes[key]).find(c=>c===t||codes[key][c].includes(t));
      if(!found)return null;a[key]=found;
    }
    return {...a,sunMin:{full:8,mostly:6,partial:4,shade:0}[a.sun],sunMax:{full:Infinity,mostly:8,partial:6,shade:4}[a.sun],experienceLevel:['beginner','intermediate','experienced','expert'].indexOf(a.experience)};
  }
  function seedTiming(v){return ['Carrot','Kale'].includes(v.type)?'second-season':'same-season';}
  // Garden-space and sunlight values are conservative editorial screens, not cultivar trials.
  // Hardiness zones describe winter cold; never convert them to frost-free day counts.
  function rank(a){
    return varieties.filter(v=>v.spaces.includes(a.space)).map((v,index)=>{
      const sunFit=a.sunMin>=v.sun;
      // Under four hours is an uncertain interval; leafy crops only as conditional trials.
      const conditional=!sunFit&&(a.sun==='shade'?['Lettuce','Kale'].includes(v.type):v.sun<=a.sunMax);
      const goalFit=v.goals.includes(a.goal);
      let score=(goalFit?6-v.goals.indexOf(a.goal):0)+(a.experienceLevel>=v.difficulty?2:-3*(v.difficulty-a.experienceLevel));
      if(a.zone==='3-4'||a.zone==='5')score+=v.days<=65?3:0;
      if(a.goal==='seed')score+=seedTiming(v)==='same-season'&&['Tomato','Bean','Lettuce'].includes(v.type)?5:seedTiming(v)==='second-season'?-6:0;
      return {v,index,score,sunFit,conditional};
    }).sort((x,y)=>y.score-x.score||x.v.days-y.v.days||x.index-y.index);
  }
  function distinct(rows,n){
    const chosen=[];
    for(const row of rows){if(chosen.length===n)break;if(!chosen.some(x=>x.v.type===row.v.type))chosen.push(row);}
    for(const row of rows){if(chosen.length===n)break;if(!chosen.includes(row))chosen.push(row);}
    return chosen;
  }
  function project(row,a){
    const v=row.v,conditional=!row.sunFit,timing=seedTiming(v);
    const reasons=[
      'Catalog planning figure: about '+v.days+' days to food harvest. Check the packet for whether counting starts at sowing or transplanting.',
      conditional?(a.sun==='shade'?'Trial only if you can provide about 3 to 4 hours of direct sun; dense shade is not suitable.':'Needs about '+v.sun+' hours of sun. Your range does not establish that much light.'):'The lower end of your sun range meets this '+v.sun+'-hour planning screen.',
      'Fits '+SPACE[a.space]+' with suitable soil, container size or support.',
      v.difficulty<=a.experienceLevel?'A reasonable option for '+LEVEL[a.experienceLevel]+'.':'May need extra care for '+LEVEL[a.experienceLevel]+'.',
      'Use local frost dates and soil conditions, not the hardiness zone, to check the available growing season.'
    ];
    if(v.goals.includes(a.goal))reasons.push('The variety is tagged for '+GOAL[a.goal]+' in this curated list, not ranked by measured trials.');
    if(timing==='second-season')reasons.push('Food harvest is not seed harvest: saving this biennial usually requires overwintering and flowering in its second season.');
    else if(a.goal==='seed')reasons.push('Allow extra time for mature seed; isolate as needed and check the crop-specific guide.');
    return {name:v.name,type:v.type,days:v.days,note:v.note,reasons,seed_saving:v.seed_saving,seedTiming:timing,fit:conditional?'conditional':'screened',fits:{season:null,sun:row.sunFit,space:true}};
  }
  function match(answers){
    const a=normalize(answers);
    if(!a)return {status:'INVALID',answers:null,varieties:[],alternatives:[]};
    const ranked=rank(a),fit=distinct(ranked.filter(x=>x.sunFit),3);
    const alternatives=distinct(ranked.filter(x=>x.conditional),3-fit.length);
    return {status:fit.length===3?'MATCHES':fit.length?'LIMITED':'NO_MATCH',answers:a,varieties:fit.map(x=>project(x,a)),alternatives:alternatives.map(x=>project(x,a))};
  }
  // The original response shape: name, type, why, seed_saving.
  function chooseVarieties(answers) {
    return match(answers).varieties.map(function (v) {
      return { name: v.name, type: v.type, why: v.name + ' is ' + v.note + '. ' + v.reasons.join(' '), seed_saving: v.seed_saving };
    });
  }
  var api = { varieties: varieties, match: match, chooseVarieties: chooseVarieties, normalize: normalize };
  root.HeirloomMatch = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
