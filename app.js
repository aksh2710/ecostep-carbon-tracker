// ==========================================================================
// Carbontrack AI / EcoStep - Core Application Script
// ==========================================================================

import { logEcoWin } from './src/services/supabaseClient.js';
import { calculateRegionalEmissions, getDietBadgeMeta } from './src/utils/carbonCalculators.js';


document.addEventListener('DOMContentLoaded', () => {
  // --- State Variables ---
  const state = {
    footprint: {
      transport: 2.5,
      household: 2.1,
      diet: 1.2,
      spending: 0.4
    },
    totalSaved: 18.5, // in kg CO2
    xp: 150,
    level: 2,
    xpNextLevel: 300,
    streak: 3,
    theme: 'light',
    completedChallengesCount: 0,
    achievements: {
      commuter: { name: 'Green Commuter', unlocked: false, threshold: 2, count: 0 },
      diet: { name: 'Plant Powered', unlocked: false, threshold: 2, count: 0 },
      recycler: { name: 'Zero Waste Hero', unlocked: false, threshold: 3, count: 0 }
    },
    offset: {
      trees: 0,
      solar: 0,
      wind: 0
    },
    currentEmotion: null
  };

  // --- Constants / Data ---
  const challenges = [
    { id: 1, text: "Commuted via public transit", savings: 4.5, xp: 20, category: "transport", icon: "bus", moodBenefit: "Reduces drive stress" },
    { id: 2, text: "Ate a fully plant-based lunch/dinner", savings: 2.8, xp: 15, category: "diet", icon: "salad", moodBenefit: "Clean, light energy" },
    { id: 3, text: "Hung dried laundry instead of using dryer", savings: 1.5, xp: 10, category: "energy", icon: "wind", moodBenefit: "Mindful outdoor time" },
    { id: 4, text: "Biked or walked for a trip under 2 miles", savings: 2.2, xp: 15, category: "transport", icon: "bike", moodBenefit: "Boosts endorphins" },
    { id: 5, text: "Avoided single-use plastics & recycled", savings: 0.8, xp: 10, category: "consumption", icon: "recycle", moodBenefit: "Clutter-free headspace" },
    { id: 6, text: "Turned down heating thermostat by 1°C", savings: 1.8, xp: 10, category: "energy", icon: "thermometer-snowflake", moodBenefit: "Better sleep quality" },
    { id: 7, text: "Unplugged vampire electronics all day", savings: 0.4, xp: 5, category: "energy", icon: "plug", moodBenefit: "Digital quiet vibe" }
  ];

  // --- DOM Elements ---
  const navButtons = document.querySelectorAll('.nav-btn');
  const viewSections = document.querySelectorAll('.view-section');
  const themeToggle = document.getElementById('theme-toggle');
  const themeIcon = document.getElementById('theme-icon');

  // Dashboard Elements
  const totalSavedStatsEl = document.getElementById('total-saved-stats');
  const xpTextEl = document.getElementById('xp-text');
  const xpProgressBar = document.getElementById('xp-progress-bar');
  const ecoLevelBadge = document.getElementById('eco-level-badge');
  const footprintNumEl = document.getElementById('footprint-num');
  const footprintAvgCompEl = document.getElementById('footprint-avg-comp');
  const reducedNumEl = document.getElementById('reduced-num');
  const reducedEquivalentEl = document.getElementById('reduced-equivalent');
  const dashboardCoachRecommendation = document.getElementById('dashboard-coach-recommendation');

  // Calculator Elements
  const calcTabs = document.querySelectorAll('.calc-tab');
  const calcTabContents = document.querySelectorAll('.calc-tab-content');
  const calcSaveBtn = document.getElementById('save-calc-btn');

  // Offset Elements
  const offsetTreesInput = document.getElementById('offset-trees');
  const offsetSolarInput = document.getElementById('offset-solar');
  const offsetWindInput = document.getElementById('offset-wind');

  // Chat Elements
  const chatForm = document.getElementById('chat-form');
  const chatInput = document.getElementById('chat-input');
  const chatMessagesContainer = document.getElementById('chat-messages-container');
  const quickPromptBtns = document.querySelectorAll('.quick-prompt-btn');

  // Popup Elements
  const popupOverlay = document.getElementById('popup-congrats');
  const popupTitle = document.getElementById('popup-title');
  const popupMsg = document.getElementById('popup-msg');
  const popupCloseBtn = document.getElementById('popup-close-btn');

  // Charts variables
  let compChartInstance = null;
  let trendChartInstance = null;

  // ==========================================================================
  // Core System Setup
  // ==========================================================================

  function init() {
    setupNavigation();
    setupTheme();
    setupCalculatorListeners();
    setupOffsetListeners();
    setupChallenges();
    setupChat();
    setupEmotions();
    setupVerifiedLogger();
    calculateFootprint(); // Initial run to sync UI state
    initCharts();
    updateUI();
    lucide.createIcons();
  }

  // --- Navigation Controls ---
  function setupNavigation() {
    navButtons.forEach(button => {
      button.addEventListener('click', () => {
        const target = button.getAttribute('data-target');

        // Update navigation UI
        navButtons.forEach(b => b.classList.remove('active'));
        button.classList.add('active');

        // Transition views
        viewSections.forEach(section => {
          section.classList.remove('active');
          if (section.id === target) {
            // Delay grid trigger to allow layout calculation
            setTimeout(() => {
              section.classList.add('active');
            }, 50);
          }
        });

        // Trigger chart resize if navigating to dashboard
        if (target === 'dashboard') {
          setTimeout(() => {
            if (compChartInstance) compChartInstance.resize();
            if (trendChartInstance) trendChartInstance.resize();
          }, 100);
        }
      });
    });

    // Dashboard CTA button redirect to AI Coach
    document.getElementById('dashboard-to-coach-btn').addEventListener('click', () => {
      const coachNavBtn = document.querySelector('[data-target="coach"]');
      if (coachNavBtn) coachNavBtn.click();
    });
  }

  // --- Theme Controls ---
  function setupTheme() {
    themeToggle.addEventListener('click', () => {
      const currentTheme = document.documentElement.getAttribute('data-theme');
      const newTheme = currentTheme === 'dark' ? 'light' : 'dark';

      document.documentElement.setAttribute('data-theme', newTheme);
      state.theme = newTheme;

      // Swap Theme Icon
      if (newTheme === 'dark') {
        themeIcon.setAttribute('data-lucide', 'sun');
      } else {
        themeIcon.setAttribute('data-lucide', 'moon');
      }
      lucide.createIcons();

      // Update charts options for colors if dark/light
      updateChartsTheme();
    });
  }

  // ==========================================================================
  // Carbon Calculator Core Logic
  // ==========================================================================

  function setupCalculatorListeners() {
    // Calculator internal tabs switching
    calcTabs.forEach(tab => {
      tab.addEventListener('click', () => {
        const targetTab = tab.getAttribute('data-tab');
        calcTabs.forEach(t => t.classList.remove('active'));
        tab.classList.add('active');

        calcTabContents.forEach(content => {
          content.classList.remove('active');
          if (content.id === `tab-${targetTab}`) {
            content.classList.add('active');
          }
        });
      });
    });

    // Realtime input updates & displays
    const sliderInputs = [
      { id: 'car-dist', displayId: 'car-dist-val' },
      { id: 'public-transit', displayId: 'public-transit-val' },
      { id: 'flights', displayId: 'flights-val' },
      { id: 'electricity', displayId: 'electricity-val' }
    ];

    sliderInputs.forEach(item => {
      const slider = document.getElementById(item.id);
      const display = document.getElementById(item.displayId);
      if (slider && display) {
        slider.addEventListener('input', (e) => {
          display.textContent = e.target.value;
          calculateFootprint();
        });
      }
    });

    // Handle non-numeric text ranges
    const wasteSlider = document.getElementById('food-waste');
    const clothingSlider = document.getElementById('clothing-shopping');
    const techSlider = document.getElementById('tech-shopping');

    const wasteLabels = ['Minimal', 'Average', 'High'];
    const clothingLabels = ['Thrifty', 'Moderate', 'Frequent'];
    const techLabels = ['Infrequent', 'Normal', 'Frequent'];

    wasteSlider.addEventListener('input', (e) => {
      document.getElementById('food-waste-label').textContent = wasteLabels[e.target.value - 1];
      calculateFootprint();
    });

    clothingSlider.addEventListener('input', (e) => {
      document.getElementById('clothing-shopping-label').textContent = clothingLabels[e.target.value - 1];
      calculateFootprint();
    });

    techSlider.addEventListener('input', (e) => {
      document.getElementById('tech-shopping-label').textContent = techLabels[e.target.value - 1];
      calculateFootprint();
    });

    // Select boxes and checkboxes trigger recalculation
    document.getElementById('car-type').addEventListener('change', calculateFootprint);
    document.getElementById('house-members').addEventListener('change', calculateFootprint);
    document.getElementById('clean-energy').addEventListener('change', calculateFootprint);
    document.getElementById('heating-source').addEventListener('change', calculateFootprint);
    // Region selector — changes transport multiplier via carbonCalculators
    document.getElementById('region-select').addEventListener('change', calculateFootprint);
    // Fallback direct name matching for diet profile inputs
    document.querySelectorAll('input[name="diet-profile"]').forEach(radio => {
      radio.addEventListener('change', calculateFootprint);
    });

    document.getElementById('recycle-always').addEventListener('change', calculateFootprint);

    // Save/Update Profile CTA
    calcSaveBtn.addEventListener('click', () => {
      // Sync temporary calculator footprint to main state
      const finalFootprint = calculateFootprint();
      state.footprint = { ...finalFootprint };

      // Update charts & stats UI
      updateUI();

      // Flash animation on result card to confirm save
      const resultCard = document.querySelector('.calc-result-card');
      resultCard.style.transform = 'scale(1.02)';
      resultCard.style.boxShadow = '0 10px 25px rgba(16, 185, 129, 0.3)';
      setTimeout(() => {
        resultCard.style.transform = 'none';
        resultCard.style.boxShadow = '';
      }, 500);

      // Trigger level-up pop or small XP alert
      addXP(15);

      // Redirect to Dashboard
      setTimeout(() => {
        const dashNavBtn = document.querySelector('[data-target="dashboard"]');
        if (dashNavBtn) dashNavBtn.click();
      }, 600);
    });
  }

  function calculateFootprint() {
    // 1. TRANSPORT CALCULATIONS
    const carType = document.getElementById('car-type').value;
    const carDist = parseFloat(document.getElementById('car-dist').value);
    const publicTransit = parseFloat(document.getElementById('public-transit').value);
    const flights = parseFloat(document.getElementById('flights').value);
    const region = document.getElementById('region-select').value;

    let carCoef = 0; // base tons CO2/mile
    switch (carType) {
      case 'petrol-medium': carCoef = 0.00035; break;
      case 'petrol-large': carCoef = 0.00048; break;
      case 'diesel':       carCoef = 0.00031; break;
      case 'hybrid':       carCoef = 0.00018; break;
      case 'electric':     carCoef = 0.00008; break;
      default: carCoef = 0;
    }

    // Base transport calculation, then route through regional multiplier pipeline
    const rawTransportCarbon = (carDist * 52 * carCoef) + (publicTransit * 52 * 0.00015) + (flights * 0.9);
    const transportCarbon = calculateRegionalEmissions(rawTransportCarbon, region);

    // 2. HOUSEHOLD CALCULATIONS
    const members = parseInt(document.getElementById('house-members').value);
    const electricityBill = parseFloat(document.getElementById('electricity').value);
    const cleanEnergy = document.getElementById('clean-energy').checked;
    const heatingSource = document.getElementById('heating-source').value;

    let electricityCarbon = electricityBill * 12 * 0.005; // ~0.005 tons/dollar
    if (cleanEnergy) electricityCarbon = 0;

    let heatingBase = 0;
    switch (heatingSource) {
      case 'gas':     heatingBase = 1.8; break;
      case 'electric': heatingBase = 0.8; break;
      case 'oil':     heatingBase = 2.5; break;
      case 'wood':    heatingBase = 0.4; break;
    }

    const householdCarbon = parseFloat(((electricityCarbon + heatingBase) / members).toFixed(2));

    // 3. DIET CALCULATIONS
    const dietProfile = document.querySelector('input[name="diet-profile"]:checked').value;
    const wasteLevel = parseFloat(document.getElementById('food-waste').value);

    let dietBase = 1.7; // Medium/Average
    if (dietProfile === 'heavy-meat') dietBase = 2.8;
    if (dietProfile === 'vegetarian') dietBase = 0.8;
    if (dietProfile === 'vegan')      dietBase = 0.4;

    let wasteMultiplier = 1.0;
    if (wasteLevel === 1) wasteMultiplier = 0.85;
    if (wasteLevel === 3) wasteMultiplier = 1.25;

    const dietCarbon = parseFloat((dietBase * wasteMultiplier).toFixed(2));

    // 4. CONSUMPTION CALCULATIONS
    const clothingLevel = parseFloat(document.getElementById('clothing-shopping').value);
    const techLevel = parseFloat(document.getElementById('tech-shopping').value);
    const recycle = document.getElementById('recycle-always').checked;

    let clothingBase = 0.45;
    if (clothingLevel === 1) clothingBase = 0.15;
    if (clothingLevel === 3) clothingBase = 0.95;

    let techBase = 0.3;
    if (techLevel === 1) techBase = 0.1;
    if (techLevel === 3) techBase = 0.7;

    let spendingCarbon = parseFloat((clothingBase + techBase).toFixed(2));
    if (recycle) spendingCarbon = parseFloat((spendingCarbon * 0.7).toFixed(2)); // 30% reduction

    // --- Dynamic update in calculator sidebar UI ---
    const totalCalc = parseFloat((transportCarbon + householdCarbon + dietCarbon + spendingCarbon).toFixed(2));
    document.getElementById('calc-total-co2').textContent = totalCalc.toFixed(2);
    document.getElementById('mini-breakdown-transport').textContent = `${transportCarbon.toFixed(2)} t`;
    document.getElementById('mini-breakdown-household').textContent = `${householdCarbon.toFixed(2)} t`;
    document.getElementById('mini-breakdown-diet').textContent = `${dietCarbon.toFixed(2)} t`;
    document.getElementById('mini-breakdown-spending').textContent = `${spendingCarbon.toFixed(2)} t`;
    document.getElementById('you-comp-val').textContent = `${totalCalc.toFixed(2)} t`;

    // Adjust user progress bar on the US vs World scale
    // World Avg = 4.8t (30% width), US Avg = 16t (85% width)
    let fillPct = (totalCalc / 18.0) * 100;
    fillPct = Math.max(5, Math.min(100, fillPct));
    document.getElementById('comparison-user-fill').style.width = `${fillPct.toFixed(2)}%`;

    // --- Passive Inline Diet Badges ---
    // Map each diet profile to its dietBase for badge evaluation
    const dietBadgeMap = {
      'heavy-meat':  2.8,
      'medium-meat': 1.7,
      'vegetarian':  0.8,
      'vegan':       0.4,
    };
    Object.entries(dietBadgeMap).forEach(([profileVal, base]) => {
      const badgeEl = document.getElementById(`badge-${profileVal}`);
      if (!badgeEl) return;
      const meta = getDietBadgeMeta(base);

      // Clear previous badge class
      badgeEl.className = 'diet-inline-badge';
      badgeEl.textContent = '';

      if (meta.type === 'high') {
        badgeEl.classList.add('diet-badge-amber');
        badgeEl.textContent = `⚠ ${meta.label}`;
      } else if (meta.type === 'eco') {
        badgeEl.classList.add('diet-badge-green');
        badgeEl.textContent = meta.label;
      }
    });

    return {
      transport: transportCarbon,
      household: householdCarbon,
      diet: dietCarbon,
      spending: spendingCarbon
    };
  }

  // ==========================================================================
  // Core UI Sync & Statistics Updates
  // ==========================================================================

  function updateUI() {
    const totalFootprint = state.footprint.transport + state.footprint.household + state.footprint.diet + state.footprint.spending;

    // Update main emissions metric
    footprintNumEl.innerHTML = `${totalFootprint.toFixed(1)} <span class="unit">tons/yr</span>`;

    // Compare footprint to average (National Avg assumed at 16 tons/yr)
    const pctDiff = ((16.0 - totalFootprint) / 16.0) * 100;
    if (pctDiff >= 0) {
      footprintAvgCompEl.textContent = `${pctDiff.toFixed(0)}% below US avg`;
      footprintAvgCompEl.className = "stats-comparison text-green";
    } else {
      footprintAvgCompEl.textContent = `${Math.abs(pctDiff).toFixed(0)}% above US avg`;
      footprintAvgCompEl.className = "stats-comparison text-red";
    }

    // Offset View Sync
    document.getElementById('offset-current-footprint').textContent = totalFootprint.toFixed(1);

    // Reduced stats updates
    reducedNumEl.innerHTML = `${state.totalSaved.toFixed(1)} <span class="unit">kg</span>`;
    totalSavedStatsEl.textContent = `${state.totalSaved.toFixed(1)} kg`;

    // Equivalent trees: 1 mature tree absorbs ~22kg of CO2 per year
    const treeEquiv = state.totalSaved / 22.0;
    if (treeEquiv < 1) {
      reducedEquivalentEl.textContent = `Equivalent to ${(treeEquiv * 12).toFixed(1)} tree-months of absorption`;
    } else {
      reducedEquivalentEl.textContent = `Equivalent to ${treeEquiv.toFixed(1)} full mature trees planted`;
    }

    // Level & XP bar updates
    xpTextEl.textContent = `${state.xp} / ${state.xpNextLevel} XP`;
    const xpPct = (state.xp / state.xpNextLevel) * 100;
    xpProgressBar.style.width = `${xpPct}%`;

    let levelName = "Eco Enthusiast";
    if (state.level === 1) levelName = "Eco Recruit";
    if (state.level === 3) levelName = "Carbon Warrior";
    if (state.level >= 4) levelName = "Climate Hero";
    ecoLevelBadge.textContent = `Level ${state.level}: ${levelName}`;

    // Ledgers updates
    document.getElementById('ledger-total-co2').textContent = `${state.totalSaved.toFixed(1)} kg`;
    document.getElementById('ledger-xp').textContent = state.xp;

    // Redraw charts
    updateChartsData(totalFootprint);

    // Refresh Flora recommendation based on largest footprint component
    updateFloraAdvice();
  }

  function addXP(amount) {
    state.xp += amount;
    if (state.xp >= state.xpNextLevel) {
      state.xp = state.xp - state.xpNextLevel;
      state.level += 1;
      state.xpNextLevel += 100; // scaling level targets

      // Trigger levels popup
      triggerLevelUpPopup();
    }
    updateUI();
  }

  function triggerLevelUpPopup() {
    let levelName = "Carbon Warrior";
    if (state.level === 3) levelName = "Carbon Warrior";
    if (state.level >= 4) levelName = "Climate Hero";

    popupTitle.textContent = `Level Up! Level ${state.level}`;
    popupMsg.textContent = `Excellent work! You've unlocked the ${levelName} level and earned special recognition.`;
    popupOverlay.classList.add('active');
  }

  popupCloseBtn.addEventListener('click', () => {
    popupOverlay.classList.remove('active');
  });

  function updateFloraAdvice() {
    const categories = [
      { name: 'transport', val: state.footprint.transport, advice: "Your transportation is currently your highest emissions source. Try planning trips to bundle drives, or switch 2 commutes a week to transit." },
      { name: 'home energy', val: state.footprint.household, advice: "Energy consumption at home is elevated. Try drying clothes on racks, or check if your utility provides a 100% green energy plan option." },
      { name: 'diet & food', val: state.footprint.diet, advice: "Food footprint shows room for progress. Switching one beef dish a week to poultry or a bean base can save up to 400kg of CO₂ annually." },
      { name: 'consumption', val: state.footprint.spending, advice: "Shopping habits impact emissions more than you think. Try shopping second-hand or keeping electronic hardware running 1 year longer." }
    ];

    // Find category with highest emissions value
    categories.sort((a, b) => b.val - a.val);
    const topCap = categories[0];

    dashboardCoachRecommendation.innerHTML = `
      <p>"${topCap.advice}"</p>
      <button class="btn btn-secondary btn-sm" id="dashboard-to-coach-btn-dynamic">
        Ask Flora For More <i data-lucide="arrow-right"></i>
      </button>
    `;

    // Wire up new dynamic button
    document.getElementById('dashboard-to-coach-btn-dynamic').addEventListener('click', () => {
      const coachNavBtn = document.querySelector('[data-target="coach"]');
      if (coachNavBtn) coachNavBtn.click();
    });

    lucide.createIcons();
  }

  // ==========================================================================
  // Dynamic Charts (Chart.js Integration)
  // ==========================================================================

  function initCharts() {
    const getThemeColors = () => {
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      return {
        text: isDark ? '#ecf3ed' : '#1b2e22',
        grid: isDark ? '#223727' : '#dbe3db'
      };
    };

    const colors = getThemeColors();

    // 1. Composition doughnut chart
    const ctxComp = document.getElementById('compositionChart').getContext('2d');
    compChartInstance = new Chart(ctxComp, {
      type: 'doughnut',
      data: {
        labels: ['Transport', 'Home Energy', 'Diet & Food', 'Consumption'],
        datasets: [{
          data: [2.5, 2.1, 1.2, 0.4],
          backgroundColor: ['#3b82f6', '#f59e0b', '#10b981', '#8b5cf6'],
          borderWidth: 0
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: false // We use our custom legend layout instead
          }
        },
        cutout: '70%'
      }
    });

    // 2. Trend Line Chart
    const ctxTrend = document.getElementById('trendChart').getContext('2d');
    trendChartInstance = new Chart(ctxTrend, {
      type: 'line',
      data: {
        labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'],
        datasets: [{
          label: 'My Carbon footprint (tons CO₂/yr equivalent)',
          data: [8.5, 8.2, 7.6, 7.0, 6.5, 6.2],
          borderColor: '#10b981',
          backgroundColor: 'rgba(16, 185, 129, 0.1)',
          fill: true,
          tension: 0.4,
          borderWidth: 3
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: false
          }
        },
        scales: {
          y: {
            grid: {
              color: colors.grid
            },
            ticks: {
              color: colors.text
            }
          },
          x: {
            grid: {
              display: false
            },
            ticks: {
              color: colors.text
            }
          }
        }
      }
    });
  }

  function updateChartsData(totalFootprint) {
    if (!compChartInstance || !trendChartInstance) return;

    // Update Doughnut data
    const breakdown = [
      state.footprint.transport,
      state.footprint.household,
      state.footprint.diet,
      state.footprint.spending
    ];

    compChartInstance.data.datasets[0].data = breakdown;
    compChartInstance.update();

    // Populate custom legend
    const legendContainer = document.getElementById('composition-legend');
    const labels = ['Transport', 'Home Energy', 'Diet & Food', 'Consumption'];
    const colors = ['#3b82f6', '#f59e0b', '#10b981', '#8b5cf6'];

    legendContainer.innerHTML = '';
    labels.forEach((label, idx) => {
      const value = breakdown[idx];
      const percentage = totalFootprint > 0 ? ((value / totalFootprint) * 100).toFixed(0) : 0;

      const legendItem = document.createElement('div');
      legendItem.className = 'legend-item';
      legendItem.innerHTML = `
        <div class="legend-label-group">
          <div class="legend-color-dot" style="background-color: ${colors[idx]}"></div>
          <span>${label}</span>
        </div>
        <strong>${percentage}%</strong>
      `;
      legendContainer.appendChild(legendItem);
    });

    // Update trend line endpoint to match current footprint
    const trendData = trendChartInstance.data.datasets[0].data;
    trendData[trendData.length - 1] = parseFloat(totalFootprint.toFixed(1));
    trendChartInstance.update();
  }

  function updateChartsTheme() {
    if (!trendChartInstance) return;
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const textColor = isDark ? '#ecf3ed' : '#1b2e22';
    const gridColor = isDark ? '#223727' : '#dbe3db';

    trendChartInstance.options.scales.y.grid.color = gridColor;
    trendChartInstance.options.scales.y.ticks.color = textColor;
    trendChartInstance.options.scales.x.ticks.color = textColor;
    trendChartInstance.update();
  }

  // ==========================================================================
  // Daily Challenges Panel Logic
  // ==========================================================================

  function setupChallenges() {
    renderChallenges();
  }

  function renderChallenges() {
    const container = document.getElementById('challenge-cards-container');
    const availableCountEl = document.getElementById('available-count');

    container.innerHTML = '';
    let availableCount = 0;

    challenges.forEach(ch => {
      const isCompleted = false; // Fresh load does not complete them by default
      availableCount++;

      const card = document.createElement('div');
      card.className = 'challenge-card';
      card.innerHTML = `
        <div class="challenge-main">
          <div class="challenge-icon ${ch.category}">
            <i data-lucide="${ch.icon}"></i>
          </div>
          <div class="challenge-text">
            <h4>${ch.text}</h4>
            <div class="challenge-rewards">
              <span class="rew-co2">-${ch.savings} kg CO₂</span>
              <span>•</span>
              <span class="rew-xp">+${ch.xp} XP</span>
              <span>•</span>
              <span class="rew-mood"><i data-lucide="smile"></i> ${ch.moodBenefit}</span>
            </div>
          </div>
        </div>
        <button class="btn btn-secondary btn-sm challenge-btn" data-id="${ch.id}">
          <i data-lucide="check"></i> Log Action
        </button>
      `;

      container.appendChild(card);
    });

    availableCountEl.textContent = `${availableCount} Tasks Available`;
    lucide.createIcons();

    // Event listener delegation for log button click
    container.addEventListener('click', (e) => {
      const btn = e.target.closest('.challenge-btn');
      if (!btn) return;

      const chId = parseInt(btn.getAttribute('data-id'));
      const chIndex = challenges.findIndex(c => c.id === chId);

      if (chIndex > -1) {
        const challengeObj = challenges[chIndex];

        // Disable log button and flag card visually
        btn.innerHTML = `<i data-lucide="check-circle"></i> Logged`;
        btn.setAttribute('disabled', 'true');
        btn.closest('.challenge-card').classList.add('completed');

        // Add resources
        state.totalSaved += challengeObj.savings;
        state.completedChallengesCount += 1;

        // Log eco-win to Supabase live feed (fire-and-forget, non-blocking)
        logEcoWin('Eco Ranger', challengeObj.text, parseFloat(challengeObj.savings.toFixed(2)))
          .then(({ error }) => {
            if (error) console.warn('[EcoStep] Could not log eco-win:', error.message);
          });

        // Track stats counts for achievements
        if (challengeObj.category === 'transport') state.achievements.commuter.count++;
        if (challengeObj.category === 'diet') state.achievements.diet.count++;
        if (challengeObj.category === 'consumption') state.achievements.recycler.count++;

        addXP(challengeObj.xp);
        checkAchievements();
        updateUI();
      }
    });
  }

  function checkAchievements() {
    const listItems = document.getElementById('achievements-container').children;

    // Helper to process progress
    const checkItem = (index, key) => {
      const ach = state.achievements[key];
      const li = listItems[index];

      if (ach.count >= ach.threshold && !ach.unlocked) {
        ach.unlocked = true;
        li.className = 'achievement-item unlocked';
        li.querySelector('.ach-icon').innerHTML = '<i data-lucide="unlock"></i>';

        // XP Reward for achievements
        addXP(50);
        lucide.createIcons();
      } else if (!ach.unlocked) {
        // Update stats progress in text
        li.querySelector('span').textContent = `Progress: ${ach.count}/${ach.threshold} items logged`;
      } else {
        li.querySelector('span').textContent = `Completed! unlocked 50 XP`;
      }
    };

    checkItem(0, 'commuter');
    checkItem(1, 'diet');
    checkItem(2, 'recycler');
  }

  // ==========================================================================
  // Flora AI Coach Simulator
  // ==========================================================================

  const floraKnowledge = {
    greetings: [
      "Hello! I am Flora, your personal climate action coach. How can I help you reduce your footprint today?",
      "Hi there! Ready to cut down some CO₂ today? Ask me anything about home energy, transport, or sustainable eating!"
    ],
    energy: [
      "To cut home energy emissions significantly, try **lowering your thermostat by 1°C** (saves ~250kg of CO₂/yr).",
      "Washing clothes at **30°C instead of 40°C** uses 40% less electricity! Hanging dry rather than tumble drying saves ~90kg of CO₂ per year.",
      "Check if your utility offers a **certified green energy plan**. It switches your grid supply calculation to wind/solar and drops electricity carbon to zero!"
    ],
    diet: [
      "Beef and lamb have the highest carbon impacts: **1kg of beef produces ~27kg of CO₂** compared to only 6.9kg for poultry and 2.0kg for tofu.",
      "Eating one fully plant-based meal a day cuts your food carbon footprint by over **35%**! It is one of the single most effective individual actions.",
      "Food waste is a major problem. If food waste were a country, it would be the **third largest emitter** of greenhouse gases globally. Try meal prepping!"
    ],
    transport: [
      "Vehicles account for the largest share of individual emissions. An average medium petrol car releases **0.35kg of CO₂ per mile**.",
      "Flying is extremely carbon-intensive. A single round-trip long-haul flight can release **1 to 2 tons of CO₂**—matching some people's entire annual target!",
      "Try replacing trips under 2 miles with walking or cycling. It keeps you healthy and saves substantial fuel."
    ],
    offset: [
      "Carbon offsets involve funding certified environmental projects to capture/prevent CO₂ equivalent to your emissions.",
      "A single mature tree absorbs roughly **22kg (48 lbs) of CO₂ annually**. To offset a 6-ton footprint, you'd need to plant about 270 trees every year!",
      "Remember: **Reduction must always come before offsetting**. Offsets do not clean emissions directly from your immediate surroundings."
    ],
    default: [
      "That is a great point! Every micro-habit matters. Start with a simple challenge in the challenges tab to begin your reduction path.",
      "Interesting query! Small changes in transport, energy, and diet compound. Try calculating different scenarios in the Calculator tab.",
      "I highly recommend check-ins in the challenges page to build your daily streaks. Streaks build habits, and habits build change!"
    ]
  };

  function setupChat() {
    // Populate introductory text
    appendChatMessage('flora', floraKnowledge.greetings[0]);

    chatForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const query = chatInput.value.trim();
      if (!query) return;

      // User Message
      appendChatMessage('user', query);
      chatInput.value = '';

      // Flora Thinking Delay
      setTimeout(() => {
        const response = generateCoachResponse(query);
        appendChatMessage('flora', response);
      }, 700);
    });

    // Quick prompts
    quickPromptBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const query = btn.getAttribute('data-query');
        appendChatMessage('user', query);

        setTimeout(() => {
          const response = generateCoachResponse(query);
          appendChatMessage('flora', response);
        }, 700);
      });
    });
  }

  function setupEmotions() {
    const emotionBtns = document.querySelectorAll('.emotion-btn');
    const indicator = document.getElementById('current-mood-indicator');

    const emotionLabels = {
      anxious: "Anxious 😟",
      guilty: "Guilty 😔",
      motivated: "Motivated 🌱",
      hopeful: "Hopeful ☀️",
      tired: "Tired 🥱"
    };

    const emotionResponses = {
      anxious: "It's completely normal to feel overwhelmed or anxious about climate change. The scale of the problem is huge, but remember: small, consistent changes have a massive compound effect. Let's focus on one simple, stress-free action today—maybe turn off standby appliances?",
      guilty: "Please don't feel guilty! Modern society is structured around carbon, and we are all doing our best within this system. Every adjustment is a win. Let's make one small, positive change today without any pressure.",
      motivated: "I love that energy! Let's channel that motivation into action. We can look at high-impact habits like commuting via public transit or eating plant-based meals. What's your top green goal today?",
      hopeful: "Your optimism is wonderful to see! Hope is the engine of change. Let's keep building a cleaner future together. What area are you most excited to tackle next?",
      tired: "I completely understand action fatigue. Taking care of your mental energy is just as important. No need to do anything big today. Let's keep it super simple—maybe just read a tips card or shut down your PC early tonight."
    };

    emotionBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const emotion = btn.getAttribute('data-emotion');
        const wasActive = btn.classList.contains('active');
        
        // Remove active class from all
        emotionBtns.forEach(b => b.classList.remove('active'));
        
        if (wasActive) {
          state.currentEmotion = null;
          indicator.innerHTML = 'Select a mood for tailored advice.';
        } else {
          state.currentEmotion = emotion;
          btn.classList.add('active');
          indicator.innerHTML = `Current feeling: <strong>${emotionLabels[emotion]}</strong>`;
          
          // Flora responds to the mood change
          setTimeout(() => {
            appendChatMessage('flora', emotionResponses[emotion]);
          }, 450);
        }
      });
    });
  }

  function appendChatMessage(sender, text) {
    const msg = document.createElement('div');
    msg.className = `chat-msg ${sender}`;

    const iconType = sender === 'flora' ? 'sparkles' : 'user';

    msg.innerHTML = `
      <div class="msg-avatar">
        <i data-lucide="${iconType}"></i>
      </div>
      <div class="msg-bubble">
        <p>${text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')}</p>
      </div>
    `;

    chatMessagesContainer.appendChild(msg);
    chatMessagesContainer.scrollTop = chatMessagesContainer.scrollHeight;
    lucide.createIcons();
  }

  function generateCoachResponse(query) {
    const q = query.toLowerCase();
    let baseResponse = "";

    if (q.includes('energy') || q.includes('home') || q.includes('heat') || q.includes('thermostat') || q.includes('dryer')) {
      const idx = Math.floor(Math.random() * floraKnowledge.energy.length);
      baseResponse = floraKnowledge.energy[idx];
    } else if (q.includes('food') || q.includes('meat') || q.includes('beef') || q.includes('diet') || q.includes('vegan') || q.includes('vegetarian')) {
      const idx = Math.floor(Math.random() * floraKnowledge.diet.length);
      baseResponse = floraKnowledge.diet[idx];
    } else if (q.includes('car') || q.includes('drive') || q.includes('fly') || q.includes('flight') || q.includes('transport') || q.includes('bus')) {
      const idx = Math.floor(Math.random() * floraKnowledge.transport.length);
      baseResponse = floraKnowledge.transport[idx];
    } else if (q.includes('offset') || q.includes('tree') || q.includes('neutral') || q.includes('plant')) {
      const idx = Math.floor(Math.random() * floraKnowledge.offset.length);
      baseResponse = floraKnowledge.offset[idx];
    } else {
      // Default fallback
      const idx = Math.floor(Math.random() * floraKnowledge.default.length);
      baseResponse = floraKnowledge.default[idx];
    }

    // Prepend emotion-based prefix if an emotion is active
    if (state.currentEmotion) {
      const prefixes = {
        anxious: "Taking it step-by-step, remember we only need micro-changes: ",
        guilty: "No pressure at all! To make it simple and stress-free: ",
        motivated: "Awesome! Let's double-down on this: ",
        hopeful: "Yes! Positive actions build a better world: ",
        tired: "Let's keep it very low-effort today: "
      };
      return `${prefixes[state.currentEmotion]}${baseResponse}`;
    }

    return baseResponse;
  }

  // ==========================================================================
  // Carbon Offset Landscape Visualizer Logic
  // ==========================================================================

  function setupOffsetListeners() {
    offsetTreesInput.addEventListener('input', (e) => {
      state.offset.trees = parseInt(e.target.value);
      document.getElementById('offset-trees-val').textContent = state.offset.trees;

      // Tree absorption: ~22kg CO2/year per tree
      const annualAbsorptionKg = state.offset.trees * 22;
      document.getElementById('offset-trees-co2').textContent = annualAbsorptionKg.toFixed(0);

      updateOffsetSimulation();
    });

    offsetSolarInput.addEventListener('input', (e) => {
      state.offset.solar = parseFloat(e.target.value);
      document.getElementById('offset-solar-val').textContent = state.offset.solar.toFixed(1);
      document.getElementById('offset-solar-co2').textContent = state.offset.solar.toFixed(1);

      updateOffsetSimulation();
    });

    offsetWindInput.addEventListener('input', (e) => {
      state.offset.wind = parseFloat(e.target.value);
      document.getElementById('offset-wind-val').textContent = state.offset.wind.toFixed(1);
      document.getElementById('offset-wind-co2').textContent = state.offset.wind.toFixed(1);

      updateOffsetSimulation();
    });
  }

  function updateOffsetSimulation() {
    const totalFootprint = state.footprint.transport + state.footprint.household + state.footprint.diet + state.footprint.spending;

    // Calculate total simulated offset in TONS
    const treesOffsetTons = (state.offset.trees * 22) / 1000.0;
    const totalOffsetTons = treesOffsetTons + state.offset.solar + state.offset.wind;

    // Calculate total simulated cost
    const treesCost = state.offset.trees * 15;
    const solarCost = state.offset.solar * 25;
    const windCost = state.offset.wind * 20;
    const totalCost = treesCost + solarCost + windCost;

    // Update Text displays
    document.getElementById('offset-cost-val').textContent = `$${totalCost.toFixed(2)}`;
    document.getElementById('offset-total-reduced-val').textContent = `${totalOffsetTons.toFixed(2)} tons`;

    // Percentage calculation
    let pctNeutral = totalFootprint > 0 ? (totalOffsetTons / totalFootprint) * 100 : 0;
    pctNeutral = Math.min(100, Math.max(0, pctNeutral));

    const pctFill = document.getElementById('offset-net-progress');
    const pctLabel = document.getElementById('offset-pct-label');
    const statusText = document.getElementById('offset-status-text');

    pctFill.style.width = `${pctNeutral}%`;
    pctLabel.textContent = `${pctNeutral.toFixed(0)}% Carbon Neutral`;

    // Visual indicators
    if (pctNeutral === 0) {
      statusText.textContent = "Your offsets neutralize 0% of your footprint. Grow your forest or fund solar/wind energy to see the landscape transform!";
    } else if (pctNeutral < 50) {
      statusText.textContent = `Nice progress! Your offsets neutralize ${pctNeutral.toFixed(0)}% of your emissions. The pollution cloud is beginning to clear.`;
    } else if (pctNeutral < 100) {
      statusText.textContent = `Excellent! At ${pctNeutral.toFixed(0)}% carbon neutral, you are significantly supporting green energy projects and capturing carbon.`;
    } else {
      statusText.textContent = "Congratulations! You are 100% Carbon Neutral! Your simulated offsets completely balance your emissions, and the sky is crystal clear!";
    }

    // Sky pollution opacity: goes from 1 (0% offset) to 0 (100% offset)
    const pollutionSky = document.getElementById('pollution-sky');
    pollutionSky.style.opacity = Math.max(0, 1 - (pctNeutral / 100)).toFixed(2);

    // Draw landscape elements
    renderLandscapeTrees();
    renderLandscapeSolar();
    renderLandscapeWind();
  }

  function renderLandscapeTrees() {
    const forestContainer = document.getElementById('forest-visual');
    const existingCount = forestContainer.children.length;
    const targetCount = Math.floor(state.offset.trees / 4); // Draw 1 visual tree for every 4 slider trees to prevent UI overcrowding

    if (existingCount < targetCount) {
      // Add missing trees
      for (let i = existingCount; i < targetCount; i++) {
        const tree = document.createElement('div');
        tree.className = 'tree-visual';
        // Random slight sizes & placements
        const scale = 0.7 + Math.random() * 0.5;
        const offsetLeft = Math.random() * 10 - 5;
        tree.style.transform = `scale(${scale.toFixed(2)}) translateX(${offsetLeft.toFixed(0)}px)`;
        forestContainer.appendChild(tree);
      }
    } else if (existingCount > targetCount) {
      // Remove excess trees
      for (let i = existingCount; i > targetCount; i--) {
        forestContainer.removeChild(forestContainer.lastChild);
      }
    }
  }

  function renderLandscapeSolar() {
    const solarContainer = document.getElementById('solar-visual');
    const existingCount = solarContainer.children.length;
    const targetCount = Math.floor(state.offset.solar * 2); // 2 visual panels per simulated ton

    if (existingCount < targetCount) {
      for (let i = existingCount; i < targetCount; i++) {
        const panel = document.createElement('div');
        panel.className = 'solar-panel-visual';
        solarContainer.appendChild(panel);
      }
    } else if (existingCount > targetCount) {
      for (let i = existingCount; i > targetCount; i--) {
        solarContainer.removeChild(solarContainer.lastChild);
      }
    }
  }

  function renderLandscapeWind() {
    const windContainer = document.getElementById('wind-visual');
    const existingCount = windContainer.children.length;
    const targetCount = Math.floor(state.offset.wind * 2); // 2 turbines per simulated ton

    if (existingCount < targetCount) {
      for (let i = existingCount; i < targetCount; i++) {
        const turbine = document.createElement('div');
        turbine.className = 'turbine-visual';
        turbine.innerHTML = `
          <div class="turbine-blades">
            <div class="turbine-blade"></div>
            <div class="turbine-blade"></div>
            <div class="turbine-blade"></div>
          </div>
        `;
        // Speed up wind blade animations slightly at random to look natural
        const speed = 2 + Math.random() * 2;
        turbine.querySelector('.turbine-blades').style.animationDuration = `${speed.toFixed(1)}s`;
        windContainer.appendChild(turbine);
      }
    } else if (existingCount > targetCount) {
      for (let i = existingCount; i > targetCount; i--) {
        windContainer.removeChild(windContainer.lastChild);
      }
    }
  }

  // --- Verified Logger Logic ---
  function setupVerifiedLogger() {
    const startOdoInput = document.getElementById('transit-start-odo');
    const endOdoInput = document.getElementById('transit-end-odo');
    const transitDistInput = document.getElementById('transit-distance');
    const transitFuelSelect = document.getElementById('transit-fuel');
    const transitClassSelect = document.getElementById('transit-class');
    const transitModelInput = document.getElementById('transit-model');
    const transitForm = document.getElementById('verified-transit-form');

    const ocrDropzone = document.getElementById('ocr-dropzone');
    const ocrFileInput = document.getElementById('ocr-file-input');
    const ocrPreview = document.getElementById('ocr-preview-container');
    const ocrFilename = document.getElementById('ocr-filename');
    const ocrClearBtn = document.getElementById('ocr-clear-btn');
    const ocrScanBtn = document.getElementById('ocr-scan-btn');
    const ocrAlert = document.getElementById('ocr-result-alert');

    const scope3CatSelect = document.getElementById('scope3-category');
    const scope3ItemSelect = document.getElementById('scope3-item');
    const scope3QtyLabel = document.getElementById('scope3-qty-label');
    const scope3QtyInput = document.getElementById('scope3-qty');
    const scope3Form = document.getElementById('scope3-form');

    const logsTbody = document.getElementById('logs-history-tbody');
    const logsCountEl = document.getElementById('db-logs-count');
    const badgesContainer = document.getElementById('trend-badges-container');
    const badgeAuditBtn = document.getElementById('badge-evaluate-btn');

    function calcOdoDiff() {
      const start = parseFloat(startOdoInput.value);
      const end = parseFloat(endOdoInput.value);
      if (!isNaN(start) && !isNaN(end) && end > start) {
        transitDistInput.value = (end - start).toFixed(1);
      }
    }
    startOdoInput.addEventListener('input', calcOdoDiff);
    endOdoInput.addEventListener('input', calcOdoDiff);

    transitForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const distance = parseFloat(transitDistInput.value);
      if (isNaN(distance) || distance <= 0) return;

      try {
        const res = await fetch('/api/logs/transport', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            distance,
            context: {
              transportMode: 'driving',
              fuel_type: transitFuelSelect.value,
              vehicle_class: transitClassSelect.value,
              vehicle_model: transitModelInput.value || 'Odometer Verified'
            }
          })
        });
        const data = await res.json();
        if (data.log) {
          transitForm.reset();
          loadLogsHistory();
        }
      } catch (err) {
        console.error('Failed to log journey:', err);
      }
    });

    let selectedBase64Bill = null;
    ocrDropzone.addEventListener('click', () => ocrFileInput.click());
    
    ocrFileInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) {
        const file = e.target.files[0];
        ocrFilename.textContent = file.name;
        ocrDropzone.classList.add('hidden');
        ocrPreview.classList.remove('hidden');

        const reader = new FileReader();
        reader.onloadend = () => {
          selectedBase64Bill = reader.result;
        };
        reader.readAsDataURL(file);
      }
    });

    ocrClearBtn.addEventListener('click', () => {
      ocrFileInput.value = '';
      selectedBase64Bill = null;
      ocrDropzone.classList.remove('hidden');
      ocrPreview.classList.add('hidden');
      ocrAlert.className = 'ocr-alert hidden';
    });

    ocrScanBtn.addEventListener('click', async () => {
      if (!selectedBase64Bill) return;
      ocrScanBtn.disabled = true;
      ocrScanBtn.textContent = 'Scanning...';
      
      try {
        const res = await fetch('/api/logs/ocr', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ billImageBase64: selectedBase64Bill })
        });
        const data = await res.json();
        
        if (res.ok && data.log) {
          ocrAlert.className = 'ocr-alert ocr-alert-success';
          ocrAlert.innerHTML = `<strong>✓ OCR Ingestion Success!</strong> parsed exactly <strong>${data.log.raw_value} kWh</strong> (${data.log.calculated_co2e} kg CO₂e).`;
          loadLogsHistory();
        } else {
          ocrAlert.className = 'ocr-alert ocr-alert-error';
          ocrAlert.textContent = data.error || 'Failed to parse invoice statement.';
        }
      } catch (err) {
        ocrAlert.className = 'ocr-alert ocr-alert-error';
        ocrAlert.textContent = 'Server processing failure.';
      } finally {
        ocrScanBtn.disabled = false;
        ocrScanBtn.textContent = 'Scan & Log';
        ocrAlert.classList.remove('hidden');
      }
    });

    const itemsMap = {
      electronics: [
        { value: 'smartphone', label: 'Smartphone (embedded manufacturing)' },
        { value: 'laptop', label: 'Laptop (embedded manufacturing)' },
        { value: 'smart_tv', label: 'Smart TV (embedded manufacturing)' }
      ],
      apparel: [
        { value: 'cotton_tshirt', label: 'Cotton T-Shirt (lifecycle)' },
        { value: 'polyester_tshirt', label: 'Polyester T-Shirt (lifecycle)' },
        { value: 'jeans', label: 'Denim Jeans (lifecycle)' },
        { value: 'leather_shoes', label: 'Leather Shoes (lifecycle)' }
      ],
      digital: [
        { value: 'video_streaming', label: 'HD Streaming (hours)' },
        { value: 'data_transfer', label: 'Cloud Data Transfer (GB)' },
        { value: 'ai_llm_queries', label: 'AI LLM requests (10x calls)' }
      ]
    };

    function populateScope3Items() {
      const cat = scope3CatSelect.value;
      scope3ItemSelect.innerHTML = '';
      itemsMap[cat].forEach(opt => {
        const el = document.createElement('option');
        el.value = opt.value;
        el.textContent = opt.label;
        scope3ItemSelect.appendChild(el);
      });
      
      if (cat === 'digital') {
        const val = scope3ItemSelect.value;
        scope3QtyLabel.textContent = `Quantity (${val === 'video_streaming' ? 'hours' : val === 'data_transfer' ? 'GBs' : 'sets of 10'})`;
      } else {
        scope3QtyLabel.textContent = 'Quantity (count)';
      }
    }

    scope3CatSelect.addEventListener('change', populateScope3Items);
    scope3ItemSelect.addEventListener('change', () => {
      const cat = scope3CatSelect.value;
      if (cat === 'digital') {
        const val = scope3ItemSelect.value;
        scope3QtyLabel.textContent = `Quantity (${val === 'video_streaming' ? 'hours' : val === 'data_transfer' ? 'GBs' : 'sets of 10'})`;
      }
    });
    populateScope3Items();

    scope3Form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const qty = parseInt(scope3QtyInput.value);
      if (isNaN(qty) || qty <= 0) return;

      try {
        const res = await fetch('/api/logs/scope3', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            itemType: scope3ItemSelect.value,
            quantity: qty
          })
        });
        const data = await res.json();
        if (data.log) {
          scope3QtyInput.value = 1;
          loadLogsHistory();
        }
      } catch (err) {
        console.error('Failed to log Scope 3:', err);
      }
    });

    async function loadLogsHistory() {
      try {
        const res = await fetch('/api/logs');
        const data = await res.json();
        if (data.logs) {
          logsCountEl.textContent = `${data.logs.length} Loaded`;
          logsTbody.innerHTML = '';
          
          if (data.logs.length === 0) {
            logsTbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted">No verified logs logged yet.</td></tr>`;
            return;
          }

          data.logs.forEach(l => {
            const tr = document.createElement('tr');
            const categoryLabels = {
              transport: '🚗 Transport',
              diet: '🥗 Diet',
              energy: '⚡ Energy',
              shopping: '🛍️ Shopping'
            };

            const details = l.metadata?.vehicle_model || l.metadata?.item_type || (l.category === 'energy' ? 'Electricity Utility' : 'Details');
            const sourceBadge = `<span class="source-badge source-${l.data_source}">${l.data_source}</span>`;

            tr.innerHTML = `
              <td>${l.date}</td>
              <td><strong>${categoryLabels[l.category] || l.category}</strong></td>
              <td>${details}</td>
              <td>${l.raw_value}</td>
              <td><strong>${parseFloat(l.calculated_co2e).toFixed(2)}</strong> kg</td>
              <td>${sourceBadge}</td>
            `;
            logsTbody.appendChild(tr);
          });
        }
      } catch (err) {
        console.error('Failed to load logs:', err);
      }
    }

    async function loadBadges() {
      try {
        const res = await fetch('/api/badges');
        const data = await res.json();
        if (data.badges) {
          renderBadges(data.badges);
        }
      } catch (err) {
        console.error('Failed to load badges:', err);
      }
    }

    function renderBadges(unlockedList) {
      badgesContainer.innerHTML = '';
      const badgeTemplates = [
        { id: 'carbon_cutter', name: 'Carbon Cutter', desc: 'Emissions below baseline average for 14 straight days.', icon: 'shield-check' },
        { id: 'commute_champion', name: 'Commute Champion', desc: 'Achieved sustained 10% transport reduction.', icon: 'zap' }
      ];

      badgeTemplates.forEach(t => {
        const isUnlocked = unlockedList.some(b => b.badge_id === t.id);
        const progressStr = isUnlocked ? `Unlocked!` : `Pending Trend`;

        const card = document.createElement('div');
        card.className = `trend-badge-card ${isUnlocked ? 'unlocked' : ''}`;
        card.innerHTML = `
          <div class="trend-badge-icon">
            <i data-lucide="${t.icon}"></i>
          </div>
          <h4>${t.name}</h4>
          <p>${t.desc}</p>
          <span class="log-badge ${isUnlocked ? 'label-green' : 'label-muted'}" style="margin-top:0.4rem; font-size: 0.65rem;">
            ${progressStr}
          </span>
        `;
        badgesContainer.appendChild(card);
      });
      lucide.createIcons();
    }

    badgeAuditBtn.addEventListener('click', async () => {
      badgeAuditBtn.disabled = true;
      badgeAuditBtn.innerHTML = `<i data-lucide="loader"></i> Evaluating...`;
      lucide.createIcons();

      try {
        const res = await fetch('/api/badges/evaluate', { method: 'POST' });
        const data = await res.json();
        if (data.badges) {
          renderBadges(data.badges);
        }
      } catch (err) {
        console.error('Failed to run badge evaluation:', err);
      } finally {
        badgeAuditBtn.disabled = false;
        badgeAuditBtn.innerHTML = `<i data-lucide="refresh-cw"></i> Run 30-Day Audit`;
        lucide.createIcons();
      }
    });

    loadLogsHistory();
    loadBadges();
  }

  // --- Start App ---
  init();
});
