'use strict';
const {RESORTS}=require('../michigan-ski/resorts');
const {evaluateVerdict}=require('./verdict');
const CASES=Object.freeze({
  go:{
    label:'Real snow day — positive natural snowpack',
    asOf:'2026-02-15T12:00:00.000Z',
    nohrsc:{available:true,depthMeters:0.46,validTime:'2026-02-15T12:00:00.000Z'},
    era5:{available:true,depthMeters:0.43,snowfallCmLast3d:3.2,lastAvailableDate:'2026-02-14'},
    observation:{timestamp:'2026-02-15T11:30:00.000Z',stationId:'KGLR',stationName:'Gaylord Regional Airport',temperatureC:-3,description:'Clear'},
    forecast:{updatedAt:'2026-02-15T11:00:00.000Z',snowHours:4,rainHours:0,maxTemperatureF:27,warmRain:false,href:'https://api.weather.gov/gridpoints/APX/50,67/forecast/hourly'}
  },
  'warm-rain':{
    label:'Warm rain day — no natural base',
    asOf:'2026-12-10T23:00:00.000Z',
    nohrsc:{available:true,depthMeters:0,validTime:'2026-12-10T12:00:00.000Z'},
    era5:{available:true,depthMeters:0,snowfallCmLast3d:0,lastAvailableDate:'2026-12-09'},
    observation:{timestamp:'2026-12-10T22:00:00.000Z',stationId:'KGLR',stationName:'Gaylord Regional Airport',temperatureC:2.5,description:'Light Rain'},
    forecast:{updatedAt:'2026-12-10T22:30:00.000Z',snowHours:0,rainHours:7,maxTemperatureF:39,warmRain:true,href:'https://api.weather.gov/gridpoints/APX/50,67/forecast/hourly'}
  },
  stale:{
    label:'Stale-data day — snow analysis too old',
    asOf:'2026-02-16T12:00:00.000Z',
    nohrsc:{available:true,depthMeters:0.46,validTime:'2026-02-15T06:00:00.000Z'},
    era5:{available:true,depthMeters:0.43,snowfallCmLast3d:1.2,lastAvailableDate:'2026-02-15'},
    observation:{timestamp:'2026-02-16T11:00:00.000Z',stationId:'KGLR',stationName:'Gaylord Regional Airport',temperatureC:-4,description:'Mostly Cloudy'},
    forecast:{updatedAt:'2026-02-16T10:30:00.000Z',snowHours:0,rainHours:0,maxTemperatureF:25,warmRain:false,href:'https://api.weather.gov/gridpoints/APX/50,67/forecast/hourly'}
  },
  missing:{
    label:'Missing NOHRSC analysis — zero is not inferred',
    asOf:'2026-12-11T12:00:00.000Z',
    nohrsc:{available:false,depthMeters:null,validTime:null,reason:'MISSING_ANALYSIS_TIME'},
    era5:{available:false,depthMeters:null,snowfallCmLast3d:null,lastAvailableDate:null},
    observation:{timestamp:null,stationId:null,stationName:null,temperatureC:null,temperatureF:null,description:'',reason:'OBSERVATION_UNAVAILABLE'},
    forecast:{updatedAt:null,snowHours:0,rainHours:0,maxTemperatureF:null,minTemperatureF:null,warmRain:false,href:null,reason:'FORECAST_UNAVAILABLE'}
  },
  'positive-adverse':{
    label:'Positive depth with adverse and stale supporting evidence',
    asOf:'2026-12-11T12:00:00.000Z',
    nohrsc:{available:true,depthMeters:0.46,validTime:'2026-12-11T10:00:00.000Z'},
    era5:{available:false,depthMeters:null,snowfallCmLast3d:null,lastAvailableDate:null},
    observation:{timestamp:'2026-12-11T04:00:00.000Z',temperatureC:3,description:'Rain'},
    forecast:{available:false,updatedAt:null,snowHours:null,rainHours:null,warmRain:false,href:'https://api.weather.gov/gridpoints/APX/50,67/forecast/hourly',reason:'FORECAST_UNAVAILABLE'}
  },
  'unknown-adverse':{
    label:'Missing depth with forecast snow and warm rain',
    asOf:'2026-12-11T12:00:00.000Z',
    nohrsc:{available:false,depthMeters:null,validTime:null,reason:'MISSING_ANALYSIS_TIME'},
    era5:{available:false,depthMeters:null,snowfallCmLast3d:null,lastAvailableDate:null},
    observation:{timestamp:'2026-12-11T11:00:00.000Z',temperatureC:3,description:'Rain'},
    forecast:{available:true,updatedAt:'2026-12-11T11:00:00.000Z',snowHours:2,rainHours:3,maxTemperatureF:39,warmRain:true,href:'https://api.weather.gov/gridpoints/APX/50,67/forecast/hourly'}
  },
  timeout:{
    label:'NOHRSC source timeout — zero is not inferred',
    asOf:'2026-12-11T12:00:00.000Z',
    nohrsc:{available:false,depthMeters:null,validTime:null,reason:'NOHRSC_TIMEOUT'},
    era5:{available:false,depthMeters:null,snowfallCmLast3d:null,lastAvailableDate:null},
    observation:{timestamp:null,stationId:null,stationName:null,temperatureC:null,temperatureF:null,description:'',reason:'OBSERVATION_UNAVAILABLE'},
    forecast:{updatedAt:null,snowHours:0,rainHours:0,maxTemperatureF:null,minTemperatureF:null,warmRain:false,href:null,reason:'FORECAST_UNAVAILABLE'}
  }
});
function fixtureFor(resort,caseName){
  const spec=CASES[caseName];
  if(!spec)return null;
  const nohrsc={...spec.nohrsc};
  const observation={...spec.observation};
  const forecast={...spec.forecast,available:spec.forecast.available??(!spec.forecast.reason&&!!spec.forecast.href)};
 if(!forecast.available){forecast.snowHours=null;forecast.rainHours=null;}
  const era5={...spec.era5};
  const verdict=evaluateVerdict({nohrsc,observation,forecast,era5},Date.parse(spec.asOf));
  const fixtureOperator=caseName==='warm-rain'&&resort.slug==='boyne-mountain'
    ?{status:'OPEN_PER_OPERATOR',baseDepthInches:18,source:'Synthetic fixture operator report',checkedAt:spec.asOf}
    :null;
  return {
    slug:resort.slug,name:resort.name,location:resort.location,lat:resort.lat,lon:resort.lon,
    kind:resort.kind,mode:'fixture',fixtureCase:caseName,fixtureLabel:spec.label,asOf:spec.asOf,
    nohrsc:{...nohrsc,source:'NOHRSC National Snow Analyses — synthetic fixture response'},
    era5:{...era5,source:'Open-Meteo ERA5 reanalysis — synthetic fixture response'},
    observation:{...observation,source:'National Weather Service — synthetic fixture response'},
    forecast:{...forecast,source:'National Weather Service hourly forecast — synthetic fixture response'},
    verdict:verdict.grade,
    reasons:verdict.reasons,
    freshness:verdict.freshness,
    signals:verdict.signals,
    fixtureOperator
  };
}
function fixtureResponse(caseName){
  const spec=CASES[caseName];
  if(!spec)return null;
  const resorts=RESORTS.map(r=>fixtureFor(r,caseName));
  return {
    ok:true,mode:'fixture',fixtureCase:caseName,fixtureLabel:spec.label,
    generatedAt:spec.asOf,asOf:spec.asOf,
    disclosure:'DETERMINISTIC FIXTURE ONLY. Values are synthetic test inputs, not live resort conditions, a historical claim, or an operator statement.',
    sources:{
      nohrsc:'https://mapservices.weather.noaa.gov/raster/rest/services/snow/NOHRSC_Snow_Analysis/MapServer',
      nws:'https://api.weather.gov/',
      era5:'https://open-meteo.com/en/docs/historical-weather-api'
    },
    resorts
  };
}
module.exports={CASES,fixtureFor,fixtureResponse};
