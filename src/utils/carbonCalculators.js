// ==========================================================================
// EcoStep – Carbon Calculation Utilities
// Implements regional transport multipliers and a functional emission pipeline.
// ==========================================================================

/**
 * Geographic transport coefficient map.
 * Multipliers modulate base transport emissions by regional grid and
 * infrastructure intensity, derived from UN FAO / Our World in Data figures.
 *
 * IN (India)  – 0.85 : dense urban transit, lower per-km road emissions
 * US (United States) – 1.20 : high car-dependency, long commute distances
 * EU (European Union) – 0.60 : robust rail/transit, tighter emission standards
 */
export const REGIONAL_TRANSPORT_MULTIPLIERS = {
  IN: 0.85,
  US: 1.20,
  EU: 0.60,
};

/**
 * Default region used when no region is explicitly selected.
 */
export const DEFAULT_REGION = 'US';

/**
 * Return the transport multiplier for a given region code.
 * Falls back to the US multiplier for unknown codes.
 *
 * @param {string} region - ISO-style region code: 'IN' | 'US' | 'EU'
 * @returns {number}
 */
export function getTransportMultiplier(region) {
  return REGIONAL_TRANSPORT_MULTIPLIERS[region] ?? REGIONAL_TRANSPORT_MULTIPLIERS[DEFAULT_REGION];
}

/**
 * Apply the regional transport multiplier to a base emission value
 * and return the result formatted to 2 decimal places.
 *
 * Formula: Calculated Emissions = Base Emission × Regional Transport Multiplier
 *
 * @param {number} baseEmissions - Raw transport carbon in tons CO₂/yr
 * @param {string} region        - Region code ('IN' | 'US' | 'EU')
 * @returns {number}             - Adjusted emissions rounded to 2 dp
 */
export function calculateRegionalEmissions(baseEmissions, region) {
  const multiplier = getTransportMultiplier(region);
  return parseFloat((baseEmissions * multiplier).toFixed(2));
}

/**
 * Determine the impact category and badge metadata for a given diet base value.
 * Uses ratio relative to the global average diet (1.7 t CO₂/yr).
 *
 * High-impact threshold: dietBase / averageDiet >= 2.5
 *
 * @param {number} dietBase - Base diet emission value in tons CO₂/yr
 * @returns {{ type: 'high'|'eco'|null, label: string, saving: string|null }}
 */
export function getDietBadgeMeta(dietBase) {
  const AVERAGE_DIET = 1.7;
  const HIGH_IMPACT_RATIO = 2.5;

  const ratio = dietBase / AVERAGE_DIET;

  if (ratio >= HIGH_IMPACT_RATIO) {
    // High-impact – show amber warning badge with potential carbon delta
    const delta = parseFloat((dietBase - AVERAGE_DIET).toFixed(2));
    return {
      type: 'high',
      label: `~${delta} t CO₂/yr above average — consider alternatives`,
      saving: `${delta}`,
    };
  }

  if (dietBase <= AVERAGE_DIET * 0.5) {
    // Well below average – eco-friendly verified badge
    return {
      type: 'eco',
      label: '🌿 Eco-Choice Verified',
      saving: null,
    };
  }

  return { type: null, label: '', saving: null };
}
