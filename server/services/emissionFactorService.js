// ==========================================================================
// EcoStep Backend – Emission Factor Service
// Handles caching and API resolutions for dynamic emissions factors.
// ==========================================================================
import axios from 'axios';
import { supabase } from '../config/supabaseClient.js';

const CLIMATIQ_API_URL = 'https://api.climatiq.io/estimate';
const CLIMATIQ_API_KEY = process.env.CLIMATIQ_API_KEY;

// Baseline constants for grid and transit emission factors (kg CO2e per unit)
const FALLBACK_FACTORS = {
  energy: {
    DEFAULT: 0.385,  // US average grid factor (kg/kWh)
    US_90210: 0.220, // California CAISO grid (greener)
    US_60601: 0.520, // Illinois grid (fossil-fuel heavy)
    US_10001: 0.320, // New York grid
    IN: 0.720,       // India average grid
    UK: 0.210        // UK average grid
  },
  transport: {
    petrol_small_car: 0.240, // kg CO2e per mile
    petrol_medium_car: 0.350,
    petrol_suv: 0.460,
    diesel_medium_car: 0.310,
    electric_medium_car: 0.080,
    hybrid_medium_car: 0.190,
    public_transit_bus: 0.090,
    public_transit_train: 0.045
  }
};

/**
 * Resolves carbon calculation using database caching and third-party APIs.
 * @param {string} category - 'transport', 'diet', 'energy', 'shopping'
 * @param {number} value - Odometer difference, kWh, items count
 * @param {object} context - Geographic or mechanical metadata
 * @returns {Promise<number>} - kg CO2e emitted
 */
export async function calculateEmission(category, value, context = {}) {
  const cacheKey = buildCacheKey(category, context);

  // 1. Try DB cache lookup
  const cached = await getCachedFactor(cacheKey);
  if (cached !== null) {
    return parseFloat((value * cached).toFixed(4));
  }

  let factor = null;

  // 2. Fetch from Climatiq if API key is configured
  if (CLIMATIQ_API_KEY && !CLIMATIQ_API_KEY.includes('your-key-here')) {
    try {
      factor = await fetchClimatiqFactor(category, context);
      await cacheFactor(cacheKey, factor, getUnitLabel(category));
    } catch (err) {
      console.warn('[Emission Factor Service] Climatiq API failed, using fallbacks.', err.message);
    }
  }

  // 3. Apply regional default fallback constants
  if (factor === null) {
    factor = resolveLocalFallbackFactor(category, context);
  }

  return parseFloat((value * factor).toFixed(4));
}

function buildCacheKey(category, context) {
  if (category === 'energy') {
    return `energy_${context.country || 'US'}_${context.postal_code || 'default'}`;
  }
  if (category === 'transport') {
    return `transport_${context.transportMode || 'driving'}_${context.fuel_type || 'petrol'}_${context.vehicle_class || 'medium_car'}`;
  }
  return `category_${category}`;
}

async function getCachedFactor(key) {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from('emission_factors_cache')
      .select('factor')
      .eq('key', key)
      // Cache expires in 7 days
      .gt('updated_at', new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString())
      .single();

    if (error || !data) return null;
    return parseFloat(data.factor);
  } catch {
    return null;
  }
}

async function cacheFactor(key, factor, unit) {
  if (!supabase) return;
  try {
    await supabase
      .from('emission_factors_cache')
      .upsert([{ key, factor, unit, updated_at: new Date().toISOString() }]);
  } catch (err) {
    console.error('[Emission Cache Error]:', err.message);
  }
}

async function fetchClimatiqFactor(category, context) {
  let payload = {};

  if (category === 'energy') {
    payload = {
      emission_factor: {
        activity_id: 'electricity-energy_source_grid_mix',
        region: context.country?.toLowerCase() === 'us' ? 'us-ca' : 'global'
      }
    };
  } else if (category === 'transport') {
    const isElectric = context.fuel_type === 'electric';
    payload = {
      emission_factor: {
        activity_id: isElectric 
          ? 'passenger_vehicle-road_type_all-size_medium-fuel_source_battery_ev' 
          : 'passenger_vehicle-road_type_all-size_medium-fuel_source_petrol',
        region: 'global'
      }
    };
  }

  const response = await axios.post(CLIMATIQ_API_URL, payload, {
    headers: { Authorization: `Bearer ${CLIMATIQ_API_KEY}` }
  });

  return response.data.co2e;
}

function resolveLocalFallbackFactor(category, context) {
  if (category === 'energy') {
    const postal = context.postal_code ? `US_${context.postal_code}` : 'DEFAULT';
    return FALLBACK_FACTORS.energy[postal] || FALLBACK_FACTORS.energy[context.country] || FALLBACK_FACTORS.energy.DEFAULT;
  }
  if (category === 'transport') {
    if (context.transportMode === 'transit') {
      return FALLBACK_FACTORS.transport.public_transit_bus;
    }
    const vehicleKey = `${context.fuel_type || 'petrol'}_${context.vehicle_class || 'medium_car'}`;
    return FALLBACK_FACTORS.transport[vehicleKey] || FALLBACK_FACTORS.transport.petrol_medium_car;
  }
  return 1.0;
}

function getUnitLabel(category) {
  return category === 'energy' ? 'kWh' : 'mile';
}
