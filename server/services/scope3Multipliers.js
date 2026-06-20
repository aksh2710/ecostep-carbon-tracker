// ==========================================================================
// EcoStep Backend – Scope 3 Lifecycle Multipliers
// Embedded carbon estimates for manufactured items and digital footprints.
// ==========================================================================

export const SCOPE3_FACTORS = {
  electronics: {
    smartphone: 80.0, // kg CO2e per device manufactured + shipped
    laptop: 320.0,    // kg CO2e
    smart_tv: 450.0   // kg CO2e
  },
  apparel: {
    cotton_tshirt: 6.5,  // kg CO2e
    polyester_tshirt: 9.8,
    jeans: 28.5,
    leather_shoes: 45.0
  },
  digital_services: {
    video_streaming: 0.18,  // kg CO2e per hour of HD streaming
    data_transfer: 0.015,   // kg CO2e per GB
    ai_llm_queries: 0.003   // kg CO2e per 10 model requests
  }
};

/**
 * Resolves indirect Scope 3 carbon emissions.
 * @param {string} itemType - Item identifier matching SCOPE3_FACTORS keys
 * @param {number} quantity - Quantity of items or volume of digital usage
 * @returns {number} - kg CO2e
 */
export function calculateScope3Emissions(itemType, quantity) {
  for (const category in SCOPE3_FACTORS) {
    if (SCOPE3_FACTORS[category][itemType] !== undefined) {
      const factor = SCOPE3_FACTORS[category][itemType];
      return parseFloat((factor * quantity).toFixed(4));
    }
  }
  return 0.0;
}
