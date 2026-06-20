// ==========================================================================
// EcoStep Backend – Logs & Badges Controllers
// ==========================================================================
import { supabase } from '../config/supabaseClient.js';
import { calculateEmission } from '../services/emissionFactorService.js';
import { calculateScope3Emissions } from '../services/scope3Multipliers.js';
import { evaluateUserBadges } from '../cron/badgeEvaluator.js';

// In-Memory fallback logs for local demo sessions if Supabase is not configured
const memoryLogs = [
  { log_id: '1', date: '2026-06-11', category: 'transport', raw_value: 12.5, calculated_co2e: 4.375, data_source: 'manual', metadata: { vehicle_class: 'medium_car', fuel_type: 'petrol' } },
  { log_id: '2', date: '2026-06-12', category: 'energy', raw_value: 18.2, calculated_co2e: 7.007, data_source: 'ocr', metadata: { billing_period: '05/01/2026 - 06/01/2026' } },
  { log_id: '3', date: '2026-06-13', category: 'shopping', raw_value: 1, calculated_co2e: 80.0, data_source: 'manual', metadata: { item_type: 'smartphone' } }
];

const memoryBadges = [
  { badge_id: 'carbon_cutter', unlocked_at: new Date().toISOString(), current_progress_metric: 14 }
];

const MOCK_USER_ID = '00000000-0000-0000-0000-000000000000';

/**
 * Log verified journey
 */
export async function handleTransportLogging(req, res) {
  try {
    const { userId, distance, context } = req.body;
    const uid = userId || MOCK_USER_ID;

    const calculatedCo2e = await calculateEmission('transport', distance, context);

    const newLog = {
      user_id: uid,
      category: 'transport',
      raw_value: distance,
      calculated_co2e: calculatedCo2e,
      data_source: 'manual',
      metadata: context || {}
    };

    if (supabase) {
      const { data, error } = await supabase
        .from('daily_logs')
        .insert([newLog])
        .select()
        .single();
      if (error) throw error;
      
      // Async evaluation of badges trend triggers
      evaluateUserBadges(uid).catch(err => console.error('[Badges Evaluation Error]:', err));
      
      return res.status(201).json({ log: data });
    } else {
      // In-Memory simulation
      const mockLog = { log_id: Math.random().toString(), date: new Date().toISOString().split('T')[0], ...newLog };
      memoryLogs.unshift(mockLog);
      return res.status(201).json({ log: mockLog });
    }
  } catch (error) {
    console.error('[Transport Logger Controller Error]:', error);
    return res.status(500).json({ error: error.message });
  }
}

/**
 * Extract Utility Bill kWh with OCR
 */
export async function handleUtilityBillOCR(req, res) {
  try {
    const { billImageBase64, userId } = req.body;
    const uid = userId || MOCK_USER_ID;

    if (!billImageBase64) {
      return res.status(400).json({ error: 'Bill image not uploaded' });
    }

    // OCR scanning simulation
    const mockOcrText = `
      CITY ELECTRIC UTILITIES
      Statement Date: 06/10/2026
      Current Billing Usage: 285.5 kWh
      Total Balance Due: $54.20
    `;

    const kwhRegex = /(?:Billing Usage|Electricity|Energy Used):\s*([\d.]+)\s*kWh/i;
    const match = mockOcrText.match(kwhRegex);

    if (!match) {
      return res.status(422).json({ error: 'Could not extract numeric kWh from invoice image. Try typing manually.' });
    }

    const rawKwhVal = parseFloat(match[1]);

    // Lookup user's geographic multipliers
    let country = 'US';
    let postalCode = '90210'; // default Beverly Hills/California CAISO grid

    if (supabase) {
      const { data } = await supabase.from('users').select('country, postal_code').eq('id', uid).single();
      if (data) {
        country = data.country;
        postalCode = data.postal_code;
      }
    }

    const calculatedCo2e = await calculateEmission('energy', rawKwhVal, { country, postal_code: postalCode });

    const newLog = {
      user_id: uid,
      category: 'energy',
      raw_value: rawKwhVal,
      calculated_co2e: calculatedCo2e,
      data_source: 'ocr',
      metadata: {
        ocr_extracted_text: mockOcrText.trim(),
        confidence_score: 0.99
      }
    };

    if (supabase) {
      const { data, error } = await supabase.from('daily_logs').insert([newLog]).select().single();
      if (error) throw error;
      evaluateUserBadges(uid).catch(err => console.error('[Badges Evaluation Error]:', err));
      return res.status(201).json({ log: data });
    } else {
      const mockLog = { log_id: Math.random().toString(), date: new Date().toISOString().split('T')[0], ...newLog };
      memoryLogs.unshift(mockLog);
      return res.status(201).json({ log: mockLog });
    }
  } catch (error) {
    console.error('[OCR Controller Error]:', error);
    return res.status(500).json({ error: error.message });
  }
}

/**
 * Log Scope 3 Items
 */
export async function handleScope3Logging(req, res) {
  try {
    const { userId, itemType, quantity } = req.body;
    const uid = userId || MOCK_USER_ID;

    const calculatedCo2e = calculateScope3Emissions(itemType, quantity);

    const newLog = {
      user_id: uid,
      category: 'shopping',
      raw_value: quantity,
      calculated_co2e: calculatedCo2e,
      data_source: 'manual',
      metadata: { item_type: itemType }
    };

    if (supabase) {
      const { data, error } = await supabase.from('daily_logs').insert([newLog]).select().single();
      if (error) throw error;
      evaluateUserBadges(uid).catch(err => console.error('[Badges Evaluation Error]:', err));
      return res.status(201).json({ log: data });
    } else {
      const mockLog = { log_id: Math.random().toString(), date: new Date().toISOString().split('T')[0], ...newLog };
      memoryLogs.unshift(mockLog);
      return res.status(201).json({ log: mockLog });
    }
  } catch (error) {
    console.error('[Scope 3 Controller Error]:', error);
    return res.status(500).json({ error: error.message });
  }
}

/**
 * Get User Logs
 */
export async function getUserLogs(req, res) {
  try {
    const { userId } = req.query;
    const uid = userId || MOCK_USER_ID;

    if (supabase) {
      const { data, error } = await supabase
        .from('daily_logs')
        .select('*')
        .eq('user_id', uid)
        .order('date', { ascending: false })
        .limit(50);
      if (error) throw error;
      return res.status(200).json({ logs: data });
    } else {
      return res.status(200).json({ logs: memoryLogs });
    }
  } catch (error) {
    console.error('[Get Logs Controller Error]:', error);
    return res.status(500).json({ error: error.message });
  }
}

/**
 * Get User Badges
 */
export async function getUserBadges(req, res) {
  try {
    const { userId } = req.query;
    const uid = userId || MOCK_USER_ID;

    if (supabase) {
      const { data, error } = await supabase
        .from('user_badges')
        .select('*')
        .eq('user_id', uid);
      if (error) throw error;
      return res.status(200).json({ badges: data });
    } else {
      return res.status(200).json({ badges: memoryBadges });
    }
  } catch (error) {
    console.error('[Get Badges Controller Error]:', error);
    return res.status(500).json({ error: error.message });
  }
}

/**
 * Ingest Google Timeline Segments
 */
export async function handleTimelineIngestion(req, res) {
  try {
    const { segments, userId } = req.body;
    const uid = userId || MOCK_USER_ID;

    if (!segments || !Array.isArray(segments)) {
      return res.status(400).json({ error: 'No segment segments list provided' });
    }

    const logsInserted = [];

    for (const segment of segments) {
      const { distanceMiles, mode, fuel, size } = segment;
      const co2e = await calculateEmission('transport', distanceMiles, {
        transportMode: mode === 'driving' ? 'driving' : 'transit',
        fuel_type: fuel || 'petrol',
        vehicle_class: size || 'medium_car'
      });

      const newLog = {
        user_id: uid,
        category: 'transport',
        raw_value: distanceMiles,
        calculated_co2e: co2e,
        data_source: 'api',
        metadata: {
          automated_ingestion: true,
          mode,
          fuel,
          size
        }
      };

      if (supabase) {
        const { data, error } = await supabase.from('daily_logs').insert([newLog]).select().single();
        if (!error && data) logsInserted.push(data);
      } else {
        const mockLog = { log_id: Math.random().toString(), date: new Date().toISOString().split('T')[0], ...newLog };
        memoryLogs.unshift(mockLog);
        logsInserted.push(mockLog);
      }
    }

    if (supabase) {
      evaluateUserBadges(uid).catch(err => console.error(err));
    }

    return res.status(201).json({
      message: `Processed ${logsInserted.length} timeline logs.`,
      logs: logsInserted
    });
  } catch (error) {
    console.error('[Timeline Ingestion Error]:', error);
    return res.status(500).json({ error: error.message });
  }
}

/**
 * Triggers badge evaluation for testing
 */
export async function triggerBadgeEvaluation(req, res) {
  try {
    const { userId } = req.body;
    const uid = userId || MOCK_USER_ID;

    if (supabase) {
      await evaluateUserBadges(uid);
      const { data } = await supabase.from('user_badges').select('*').eq('user_id', uid);
      return res.status(200).json({ message: 'Evaluation complete.', badges: data });
    } else {
      // Toggle demo badge
      if (memoryBadges.length > 0) {
        // add commute champion
        memoryBadges.push({ badge_id: 'commute_champion', unlocked_at: new Date().toISOString(), current_progress_metric: 12.5 });
      }
      return res.status(200).json({ message: 'Local evaluation complete.', badges: memoryBadges });
    }
  } catch (error) {
    console.error('[Trigger Badge Evaluation Error]:', error);
    return res.status(500).json({ error: error.message });
  }
}
