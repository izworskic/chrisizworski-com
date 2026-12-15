((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DonnerPassEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  /**
   * Evaluate California Caltrans / CHP chain control requirements (R1, R2, R3)
   * on I-80 Donner Pass and US-50 Echo Summit.
   */
  function evaluateCaltransChainControl({
    level = 'R2', // 'R1', 'R2', 'R3'
    drivetrain = 'awd_4wd', // 'awd_4wd', '2wd'
    snowTires = 'all_4', // 'all_4', 'drive_2', 'none'
    treadDepth = 'ge_6_32', // 'ge_6_32', 'lt_6_32'
    towingTrailer = false,
    carryingChains = true,
  } = {}) {
    const lvl = String(level || 'R2').toUpperCase();
    const isAwd = drivetrain === 'awd_4wd';
    const hasTread = treadDepth === 'ge_6_32';
    const has4Snow = hasTread && snowTires === 'all_4';
    const hasDriveSnow = hasTread && (snowTires === 'all_4' || snowTires === 'drive_2');
    const trailer = Boolean(towingTrailer);
    const hasChains = Boolean(carryingChains);

    let mustInstallChains = true;
    const mustCarryChains = true;

    if (lvl === 'R1') {
      mustInstallChains = trailer || !hasDriveSnow;
    } else if (lvl === 'R2') {
      mustInstallChains = trailer || !(isAwd && has4Snow);
    } else {
      mustInstallChains = true;
    }

    if (!hasChains) {
      return {
        level: lvl,
        status: 'TURN_BACK_NO_CHAINS',
        mustInstallChains,
        mustCarryChains,
        allowedPastCheckpoint: false,
        headline: `Turned back at CHP ${lvl} checkpoint (chains not in trunk)`,
        detail: `California law requires EVERY vehicle entering an active ${lvl} chain-control zone—even AWD/4WD with snow tires—to carry chains or approved traction devices in the vehicle. ${mustInstallChains ? 'You would also be required to install them now.' : 'Without chains on board, CHP checkpoints turn vehicles around.'}`,
      };
    }

    if (lvl === 'R3') {
      return {
        level: 'R3',
        status: 'INSTALL_CHAINS',
        mustInstallChains: true,
        mustCarryChains: true,
        allowedPastCheckpoint: true,
        headline: 'Chains required on ALL vehicles (R3 — zero exemptions)',
        detail: 'Under R3, every vehicle including AWD/4WD with snow tires must install chains or approved traction devices. Note: Caltrans frequently closes I-80 Donner Pass rather than opening under R3.',
      };
    }

    if (mustInstallChains) {
      const reason = trailer
        ? 'vehicles towing trailers must chain up under R1 and R2 (trailers with brakes also require chains on at least one axle)'
        : lvl === 'R2'
        ? (isAwd ? 'R2 exempts AWD/4WD only with qualifying M+S or 3PMSF snow tires (>= 6/32" tread) on ALL 4 wheels' : 'all 2WD passenger vehicles must install chains on drive wheels under R2')
        : 'R1 requires chains unless you have qualifying M+S or 3PMSF snow tires (>= 6/32" tread) on your drive wheels';

      return {
        level: lvl,
        status: 'INSTALL_CHAINS',
        mustInstallChains: true,
        mustCarryChains: true,
        allowedPastCheckpoint: true,
        headline: `Stop & install chains before ${lvl} checkpoint`,
        detail: `Under ${lvl}, ${reason}.`,
      };
    }

    return {
      level: lvl,
      status: 'PASS_CARRY_CHAINS',
      mustInstallChains: false,
      mustCarryChains: true,
      allowedPastCheckpoint: true,
      headline: `Pass ${lvl} checkpoint without installing (carry chains on board)`,
      detail: lvl === 'R2'
        ? 'Your AWD/4WD vehicle has qualifying M+S or 3PMSF snow-tread tires (>= 6/32" tread) on all 4 wheels and you are carrying chains in your vehicle. Keep chains accessible in case CHP checks or upgrades to R3.'
        : 'Your vehicle has qualifying snow tires (>= 6/32" tread) on drive wheels and is not towing a trailer, with chains carried in the trunk as required by California law.',
    };
  }

  return {
    evaluateCaltransChainControl,
  };
});
