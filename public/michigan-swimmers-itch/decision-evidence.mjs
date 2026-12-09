// Versioned editorial evidence. No current parasite measurements or risk calculations.
export const EVIDENCE_VERSION=1;
export const EVIDENCE=[
  {
    "key": "crystal",
    "slug": "crystal-lake",
    "name": "Crystal Lake",
    "county": "Benzie",
    "aliases": [
      "Crystal Lake"
    ],
    "query": "Crystal Lake, Benzie",
    "kind": "Laboratory detection and human reports",
    "summary": "Parasite DNA was detected in sampled water in 2016; a separate four-summer study at one beach examined reported illness and wind.",
    "details": [
      [
        "2016 water samples; published 2018",
        "qPCR detected cercarial DNA in sampled water, not today's live infectious parasite count.",
        "https://pmc.ncbi.nlm.nih.gov/articles/PMC6267424/"
      ],
      [
        "Four summers; published 2020",
        "The CSA beach study associated direct onshore winds with more reported cases. It was a single beach, not a validated statewide prediction.",
        "https://pubmed.ncbi.nlm.nih.gov/31965949/"
      ],
      [
        "Historical relocation; published 2024",
        "A before-and-after control study found reductions after brood relocation at Crystal and Higgins. This does not establish current permits or the absence of parasites.",
        "https://doi.org/10.1371/journal.pone.0288948"
      ]
    ]
  },
  {
    "key": "higgins",
    "slug": "higgins-lake",
    "name": "Higgins Lake",
    "county": "Roscommon",
    "aliases": [
      "Higgins Lake"
    ],
    "query": "Higgins Lake, Roscommon",
    "kind": "Laboratory detection and intervention",
    "summary": "A 2016 water-sampling study detected cercarial DNA here. Historical brood relocation and snail infection monitoring are documented.",
    "details": [
      [
        "2016 water samples; published 2018",
        "Researchers measured cercarial DNA in selected sampling locations; results do not cover every swimming spot.",
        "https://pmc.ncbi.nlm.nih.gov/articles/PMC6267424/"
      ],
      [
        "Historical relocation; published 2024",
        "The study found reduced snail infection after brood relocation at Higgins and Crystal. The lake organization separately describes its efforts to restore relocation.",
        "https://doi.org/10.1371/journal.pone.0288948"
      ],
      [
        "Local program information",
        "Higgins Lake Swimmer's Itch Organization describes the status and history of its program; consult it rather than assuming relocation is active.",
        "https://hlsio.org/restoring-the-relocation-program/"
      ]
    ]
  },
  {
    "key": "glen",
    "slug": "glen-lake",
    "name": "Glen Lake",
    "county": "Leelanau",
    "aliases": [
      "Glen Lake",
      "Glen Lake (Big and Little)",
      "Big Glen Lake",
      "Little Glen Lake"
    ],
    "query": "Glen Lake, Leelanau",
    "kind": "Laboratory detection and intervention",
    "summary": "Glen Lake was sampled in 2017, with published cercarial DNA results. Big and Little Glen were included in subsequent species-specific research.",
    "details": [
      [
        "2017 water samples; published 2018",
        "The study detected cercarial DNA in Glen Lake samples.",
        "https://pmc.ncbi.nlm.nih.gov/articles/PMC6267424/"
      ],
      [
        "2017–2018 relocation; published 2019",
        "Big and Little Glen were included in a relocation study; results across lakes did not establish that relocation always controls exposure.",
        "https://pmc.ncbi.nlm.nih.gov/articles/PMC6488534/"
      ],
      [
        "Local guidance",
        "The Glen Lake Association provides prevention education and links to case reporting. The picker maps the connected waterbody, not separate validated basin risk.",
        "https://www.glenlakeassociation.org/swimmers-itch/"
      ]
    ]
  },
  {
    "key": "leelanau",
    "slug": "lake-leelanau",
    "name": "Lake Leelanau",
    "county": "Leelanau",
    "aliases": [
      "Lake Leelanau",
      "North Lake Leelanau",
      "South Lake Leelanau",
      "Leelanau Lake"
    ],
    "query": "Lake Leelanau, Leelanau",
    "kind": "Laboratory detection and intervention",
    "summary": "North and South Lake Leelanau have published cercarial DNA sampling history; North Lake Leelanau had a 2017–2018 relocation program.",
    "details": [
      [
        "2016–2017 samples; published 2018",
        "Water samples from Lake Leelanau were examined using qPCR, with differences between sampled northern and southern areas.",
        "https://pmc.ncbi.nlm.nih.gov/articles/PMC6267424/"
      ],
      [
        "2017–2018 relocation; published 2019",
        "The species-specific study identifies North Lake Leelanau as a relocation-program lake. Do not extend that intervention claim to the southern basin.",
        "https://pmc.ncbi.nlm.nih.gov/articles/PMC6488534/"
      ]
    ]
  },
  {
    "key": "lime",
    "slug": "lime-lake",
    "name": "Lime Lake",
    "county": "Leelanau",
    "aliases": [
      "Lime Lake"
    ],
    "query": "Lime Lake, Leelanau",
    "kind": "Laboratory detection and intervention",
    "summary": "2017 water samples were tested for cercarial DNA; a later study documents a 2017–2018 merganser relocation effort.",
    "details": [
      [
        "2017 water samples; published 2018",
        "qPCR detected cercarial DNA in sampled water, with no claim about today's parasite abundance.",
        "https://pmc.ncbi.nlm.nih.gov/articles/PMC6267424/"
      ],
      [
        "2017–2018 relocation; published 2019",
        "Lime Lake was among the intervention lakes. The authors caution that parasite species and visiting birds complicate control.",
        "https://pmc.ncbi.nlm.nih.gov/articles/PMC6488534/"
      ]
    ]
  },
  {
    "key": "douglas",
    "slug": "douglas-lake",
    "name": "Douglas Lake",
    "county": "Cheboygan",
    "aliases": [
      "Douglas Lake"
    ],
    "query": "Douglas Lake, Cheboygan",
    "kind": "Human exposure study",
    "summary": "A July 2000 study recorded swimmers' water exposure and reported symptoms at Douglas Lake. Shallow-water exposure was associated with reported illness.",
    "details": [
      [
        "July 2000 diaries; published 2004",
        "The study followed participating households and guests; it is human exposure evidence, not a current water test.",
        "https://pubmed.ncbi.nlm.nih.gov/15117691/"
      ],
      [
        "Control lake; published 2024",
        "Douglas served as a comparison lake in the study of brood relocation at Higgins and Crystal; no relocation before the relevant snail sampling was reported for Douglas.",
        "https://doi.org/10.1371/journal.pone.0288948"
      ]
    ]
  },
  {
    "key": "platte",
    "slug": "platte-lake",
    "name": "Platte Lake",
    "county": "Benzie",
    "aliases": [
      "Platte Lake",
      "Big Platte Lake"
    ],
    "query": "Platte Lake, Benzie",
    "kind": "Association-reported DNA study",
    "summary": "The Platte Lake Improvement Association reports that a 2019 commissioned investigation found parasite DNA evidence in the lake ecosystem.",
    "details": [
      [
        "2016–2019 investigations",
        "The association describes field work and DNA analysis commissioned in 2019; this is a local program report, not an independently audited current qPCR water result.",
        "https://www.plattelake.org/Swimmers-Itch"
      ],
      [
        "Local interpretation",
        "The report identifies both mallards and common mergansers as hosts in the study; that complicates a single-host control strategy.",
        "https://www.plattelake.org/Swimmers-Itch"
      ]
    ]
  },
  {
    "key": "burt",
    "slug": "burt-lake",
    "name": "Burt Lake",
    "county": "Cheboygan",
    "aliases": [
      "Burt Lake"
    ],
    "query": "Burt Lake, Cheboygan",
    "kind": "Published historical reports",
    "summary": "A 1991 Michigan scientific review names Burt Lake among recreational lakes with swimmer's itch problems. This is historical reporting, not a qPCR result.",
    "details": [
      [
        "Published 1991; Michigan Academician p. 8",
        "Blankespoor and Reimink name Burt among affected Lower Peninsula lakes. This does not establish when a particular site was affected or current parasite levels.",
        "https://swimmersitchsolutions.com/wp-content/uploads/2018/02/BlankespoorReimink1991SIControlPastPresentFuture.pdf#page=2"
      ],
      [
        "Local evidence limits",
        "No modern Burt Lake qPCR water result or active relocation program was verified for this guide. That gap is not evidence of absence.",
        "https://www.blpa.org/"
      ]
    ]
  }
];
const normalize=value=>String(value??"").trim().toLowerCase().replace(/\s+/g," ");
export function evidenceFor(name,county){
 const n=normalize(name),c=normalize(county).replace(/ county$/,"");
 return EVIDENCE.find(r=>normalize(r.county)===c&&r.aliases.some(a=>normalize(a)===n))??null;
}
export function latestWind(wind,now=Date.now()){
 const b=wind?.bins?.filter(Boolean).at(-1);
 if(!wind?.station||!b||!Number.isFinite(b.t)||b.t>now||now-b.t>7200000||!Number.isFinite(b.mph)||b.mph<0||!(b.from===null||Number.isFinite(b.from)&&b.from>=0&&b.from<360))return null;
 return {mph:Math.round(b.mph),direction:b.from===null?"Calm": ["N","NE","E","SE","S","SW","W","NW"][Math.round(b.from/45)%8],timestamp:b.t,station:wind.station.name,stationId:wind.station.id,miles:wind.station.miles,coverage:wind.status};
}
