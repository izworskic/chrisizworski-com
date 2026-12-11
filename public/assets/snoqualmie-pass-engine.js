((root, factory) => {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SnoqualmiePassEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  /**
   * Evaluate Washington WSDOT Cascade Pass traction and chain controls:
   * - traction_advised
   * - traction_required (approved traction tires or chains)
   * - chains_except_awd (AWD/4WD <10k GVW exempt from installing ONLY if approved traction tires AND carrying chains on board)
   * - chains_all (chains required on ALL vehicles including AWD/4WD)
   */
  function evaluateWsdotTraction({
    level = 'chains_except_awd',
    drivetrain = 'awd_4wd',
    approvedTractionTires = true,
    towingTrailer = false,
    carryingChains = true,
  } = {}) {
    const isAwd = drivetrain === 'awd_4wd';
    const hasTires = Boolean(approvedTractionTires);
    const trailer = Boolean(towingTrailer);
    const hasChains = Boolean(carryingChains);

    if (level === 'traction_advised') {
      return {
        status: 'CLEAR_OR_ADVISORY',
        mustInstallChains: false,
        mustCarryChains: false,
        headline: 'Traction tires advised (WSDOT winter travel)',
        detail: 'Approved traction tires are advised when crossing Snoqualmie or Stevens Pass, and carrying tire chains in winter is strongly recommended.',
      };
    }

    if (level === 'traction_required') {
      if (trailer && !hasChains) {
        return {
          status: 'STOP_OR_INSTALL',
          mustInstallChains: true,
          mustCarryChains: true,
          headline: 'Chains required when towing under traction restrictions — none reported',
          detail: 'Carrying chains is required if conditions escalate or while towing over Cascade passes.',
        };
      }
      if (!hasTires && !hasChains) {
        return {
          status: 'STOP_OR_INSTALL',
          mustInstallChains: true,
          mustCarryChains: true,
          headline: 'Non-compliant: traction tires or chains required',
          detail: 'Under Traction Tires Required, vehicles without approved M+S / mountain-snowflake traction tires must install chains.',
        };
      }
      if (!hasTires) {
        return {
          status: 'INSTALL_CHAINS',
          mustInstallChains: true,
          mustCarryChains: true,
          headline: 'Install chains (no qualifying traction tires)',
          detail: 'Standard summer or non-M+S tires must install chains when Traction Tires Required is posted.',
        };
      }
      return {
        status: 'PASS',
        mustInstallChains: false,
        mustCarryChains: hasChains,
        headline: 'Pass compliant (approved traction tires mounted)',
        detail: 'Your qualifying traction tires satisfy Traction Tires Required. Keep chains on board in case WSDOT upgrades to Chains Required.',
      };
    }

    if (level === 'chains_all') {
      if (!hasChains) {
        return {
          status: 'TURN_BACK_NO_CHAINS',
          mustInstallChains: true,
          mustCarryChains: true,
          headline: 'Turned back — Chains Required on ALL vehicles (zero exemptions)',
          detail: 'Under Chains Required on All Vehicles, every vehicle including AWD/4WD must install tire chains before proceeding.',
        };
      }
      return {
        status: 'INSTALL_CHAINS',
        mustInstallChains: true,
        mustCarryChains: true,
        headline: 'Install chains on ALL vehicles (AWD/4WD included)',
        detail: 'When WSDOT posts Chains Required on All Vehicles, AWD/4WD exemptions do not apply.',
      };
    }

    // Default: 'chains_except_awd' (Chains Required Except All-Wheel Drive)
    if (!hasChains) {
      return {
        status: 'TURN_BACK_NO_CHAINS',
        mustInstallChains: !(isAwd && hasTires && !trailer),
        mustCarryChains: true,
        headline: 'Do NOT cross without carrying chains (WSDOT mandatory carry law)',
        detail: 'Washington State law requires ALL vehicles—even AWD/4WD with traction tires—to carry tire chains whenever chain requirements are active on Snoqualmie or Stevens Pass.',
      };
    }

    if (isAwd && hasTires && !trailer) {
      return {
        status: 'PASS_CARRY_CHAINS',
        mustInstallChains: false,
        mustCarryChains: true,
        headline: 'AWD/4WD exempt from installing (carry chains in vehicle)',
        detail: 'AWD/4WD vehicles under 10,000 lb GVW with approved traction tires and not towing a trailer may cross without installing chains—as long as chains remain in your vehicle.',
      };
    }

    return {
      status: 'INSTALL_CHAINS',
      mustInstallChains: true,
      mustCarryChains: true,
      headline: trailer ? 'Install chains (towing vehicles not exempt)' : 'Install chains before crossing pass',
      detail: trailer
        ? 'Vehicles towing trailers are not covered by the AWD/4WD exemption under Chains Required Except AWD.'
        : '2WD vehicles (or AWD without approved M+S / winter traction tires) must install chains under Chains Required Except AWD.',
    };
  }

  return {
    evaluateWsdotTraction,
  };
});
