// ==========================================================================
// EcoStep Backend – Trend Badge Evaluator
// Queries rolling 30-day histories to evaluate mathematical behavioral trends.
// ==========================================================================
import { supabase } from '../config/supabaseClient.js';

const NATIONAL_DAILY_AVERAGE = 45.2; // ~16.5 tons/yr limit per person per day (in kg CO2e)

/**
 * Checks and awards badges based on user logs trend analysis.
 * @param {string} userId - UUID matching user
 */
export async function evaluateUserBadges(userId) {
  if (!supabase) return;

  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();

  try {
    // 1. Get 30-day logs
    const { data: logs, error } = await supabase
      .from('daily_logs')
      .select('date, category, calculated_co2e')
      .eq('user_id', userId)
      .gte('date', thirtyDaysAgo.split('T')[0])
      .order('date', { ascending: true });

    if (error) throw error;
    if (!logs || logs.length === 0) return;

    const earnedBadges = [];

    // Evaluate A: Carbon Cutter
    const carbonCutterResult = evaluateCarbonCutter(logs, 14, NATIONAL_DAILY_AVERAGE);
    if (carbonCutterResult.passed) {
      earnedBadges.push({
        badge_id: 'carbon_cutter',
        user_id: userId,
        current_progress_metric: carbonCutterResult.metric,
        unlocked_at: new Date().toISOString()
      });
    }

    // Evaluate B: Commute Champion
    const commuteChampResult = evaluateCommuteChampion(logs, 0.10); // 10% reduction
    if (commuteChampResult.passed) {
      earnedBadges.push({
        badge_id: 'commute_champion',
        user_id: userId,
        current_progress_metric: commuteChampResult.metric,
        unlocked_at: new Date().toISOString()
      });
    }

    // 2. Save earned badges to DB
    if (earnedBadges.length > 0) {
      const { error: saveErr } = await supabase
        .from('user_badges')
        .upsert(earnedBadges, { onConflict: 'badge_id,user_id' });

      if (saveErr) throw saveErr;
      console.log(`[Badge Evaluator] Processed and updated badges for user ${userId}.`);
    }
  } catch (err) {
    console.error('[Badge Evaluator Error]:', err.message);
  }
}

/**
 * Checks if daily sum of emissions is under threshold for consecutive days.
 */
function evaluateCarbonCutter(logs, requiredConsecutiveDays, threshold) {
  const totals = {};
  logs.forEach(l => {
    totals[l.date] = (totals[l.date] || 0) + parseFloat(l.calculated_co2e);
  });

  const dates = Object.keys(totals).sort();
  if (dates.length < requiredConsecutiveDays) {
    return { passed: false, metric: dates.length };
  }

  let count = 0;
  let maxCount = 0;

  for (let i = 0; i < dates.length; i++) {
    if (totals[dates[i]] < threshold) {
      count++;
      if (count > maxCount) maxCount = count;
    } else {
      count = 0;
    }
  }

  return {
    passed: maxCount >= requiredConsecutiveDays,
    metric: maxCount
  };
}

/**
 * Checks if transport category emissions fell by target rate week-over-week.
 */
function evaluateCommuteChampion(logs, targetReduction) {
  const now = new Date();
  const week1Start = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
  const week2Start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  let w1Sum = 0;
  let w2Sum = 0;

  logs.forEach(l => {
    if (l.category === 'transport') {
      const d = new Date(l.date);
      if (d >= week1Start && d < week2Start) {
        w1Sum += parseFloat(l.calculated_co2e);
      } else if (d >= week2Start) {
        w2Sum += parseFloat(l.calculated_co2e);
      }
    }
  });

  if (w1Sum === 0) return { passed: false, metric: 0 };

  const reductionPercent = (w1Sum - w2Sum) / w1Sum;

  return {
    passed: reductionPercent >= targetReduction,
    metric: parseFloat((reductionPercent * 100).toFixed(2))
  };
}
