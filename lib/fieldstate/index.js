'use strict';

const solar = require('./solar');
const reservoir = require('./reservoir-ramps');
const river = require('./river-float');
const coastal = require('./coastal-hydro');
const wildfire = require('./wildfire-smoke');

module.exports = {
  solar,
  reservoir,
  river,
  coastal,
  wildfire,
};
