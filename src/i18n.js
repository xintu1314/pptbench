/**
 * Bilingual ZH / EN engine for PPTBench templates & live HTML decks.
 * Modeled on ScreenBench's style-i18n.js, enhanced with a lightweight client-side
 * DOM + MutationObserver translator so JS-rendered decks (Bloom, Vector, Atlas,
 * Proof, Fizz, Canopy, Echo One, Folio) switch seamlessly between 中文 and EN!
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATES_DIR = path.resolve(__dirname, '..', 'templates');

function loadTemplateEnDict(templateId) {
  if (!templateId) return {};
  const safeId = path.basename(String(templateId));
  const proDir = process.env.PPTBENCH_PRO_DIR
    ? path.resolve(process.env.PPTBENCH_PRO_DIR)
    : path.join(os.homedir(), '.pptbench', 'pro');
  for (const f of [
    path.join(TEMPLATES_DIR, safeId, 'i18n-en.json'),
    path.join(proDir, 'templates', safeId, 'i18n-en.json'),
  ]) {
    try {
      if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf-8'));
    } catch {}
  }
  return {};
}

export function translateSourceCodeToEnglish(code, templateId) {
  const perTpl = loadTemplateEnDict(templateId);
  const dict = { ...COMMON_ZH_EN, ...perTpl };
  const keys = Object.keys(dict).filter((k) => /[\u4e00-\u9fff]/.test(k)).sort((a, b) => b.length - a.length);
  let out = code;
  for (const k of keys) {
    if (out.includes(k)) {
      const safeVal = String(dict[k]).replace(/\\/g, '\\\\').replace(/'/g, '’');
      out = out.split(k).join(safeVal);
    }
  }
  return out;
}

export const CATEGORY_EN = {
  '全部': 'All',
  '商业汇报': 'Business Report',
  '融资路演': 'Pitch Deck',
  '教学课件': 'Education',
  '学术研究': 'Research & ESG',
  '创意作品集': 'Portfolio',
  '品牌营销': 'Marketing Pitch',
  '产品发布': 'Product Launch',
  '数据方案': 'Data & SaaS',
};

export const TEMPLATE_META_EN = {
  'bloom-year': {
    name: 'BLOOM Editorial',
    subtitle: 'Annual Review · Rose Editorial Edition',
    summary: 'High-contrast obsidian black and neon rose magazine editorial system with italic serif accents, rose photography masks, and dual-tone KPI tiles.',
    interactive: ['Editable Text', 'Linked Data', 'Print PDF'],
    slideTitles: [
      'Cover · Bloom Annual Review', 'Contents · Index', 'Full-Year Performance & Delivery', 'Annual Goal Attainment',
      'H2 Revenue Trend', 'Annual Service Share Breakdown', 'Lead Funnel & Conversion', 'Chapter · 02 Key Initiatives',
      'Milestones Overview', 'Spec Alignment Time -40%', 'Client Renewal & Churn', 'Shared Delivery Checklist',
      'Chapter · 03 Retrospective', 'Delayed Project Scope Changes', 'Three Action Adjustments', 'Chapter · 04 Next Year Plan',
      '2027 Revenue Target Table', 'Quarterly Pilot Gantt Chart', 'New Budget Allocation', 'Closing · 2027 Thank You',
    ],
  },
  'vector-photo': {
    name: 'VECTOR Photo',
    subtitle: 'Klein Blue Annual Report · Photography',
    summary: 'Swiss international grid paired with electric Klein Blue and architectural monochrome photography for executive annual reviews.',
    interactive: ['Editable Text', 'Linked Data', 'Print PDF'],
    slideTitles: [
      'Cover · 2026 Annual Review & Outlook', 'Contents · INDEX', 'Revenue & Delivery Overview', 'Four Annual Goals Scorecard',
      'H2 Revenue Bar Chart', 'Service Revenue Donut Chart', 'Lead-to-Deal Funnel', 'Chapter · 02 Key Initiatives',
      'Cross-Team Milestones 03–12', 'Spec Lead Time -40%', '84% Renewal Breakdown', 'Six-Team Shared Checklist',
      'Chapter · 03 Retrospective', 'Delay Root-Cause Bars', 'Three Corrective Actions', 'Chapter · 04 Next Year Plan',
      '2027 Revenue Targets', 'Quarterly Pilot Gantt', '360K Budget Request', 'Closing · 2027 Thank You',
    ],
  },
  'atlas': {
    name: 'ATLAS Research',
    subtitle: 'Academic Study & Data Briefing',
    summary: 'Journal-grade research deck featuring dumbbell plots, scatter quadrant charts, 95% confidence error bars, heatmaps, and a live data editor.',
    interactive: ['Cross-View Highlight', 'Live Data Editor', 'Export HTML'],
    slideTitles: [
      'Cover · Higher-Ed Learning Support Study', 'Contents · Four Chapters', 'Research Question & Sample', 'Survey Validity Funnel',
      'Cohort Sample & Dumbbell Plot', 'Chapter · 02 Findings', 'Scale vs. Attainment Quadrant', '95% CI Error-Bar Plot',
      'Support Demand Heatmap Matrix', 'Callback & Scheduling Matrix', 'Chapter · 03 Pilot Design', 'Cost & Cohort Sizing Model',
      'Phased Rollout Gantt & Milestones', 'Three Validity Dimensions', 'Batch Rollout Action Plan', 'Closing · Thank You',
    ],
  },
  'proof': {
    name: 'PROOF Portfolio',
    subtitle: 'Creative Studio Contact Sheet',
    summary: 'Independent photography zine and darkroom Contact Sheet aesthetic in signal red, warm proof paper, and condensed display typography.',
    interactive: ['Editorial Deck', 'Contact Sheet Grid', 'Print PDF'],
    slideTitles: [
      'Cover · PROOF Selected Work', 'Contents · Index', 'Creative Approach · Look Closer', 'Visual System · Three Ways to See',
      'Art Direction · Color Index', 'Campaign Spread · IN MOTION', 'Contact Sheet · First Edit', 'Image Sequence · Still to Motion',
      'Material Study · Second Skin', 'Applications · One Look, Two Cuts', 'Production · Shot List', 'Production · On Set Schedule',
      'Print Proof · FINAL PROOF', 'Deliverables · Delivery List', 'Next Steps · From Here', 'Closing · LET’S MAKE IT MOVE',
    ],
  },
  'fizz': {
    name: 'FIZZ Campaign',
    subtitle: 'Cinema Brand Marketing Pitch',
    summary: 'High-impact beverage cinema marketing pitch with movie ticket stubs, storyboard frames, add-on checkout UI mockup, and interactive ROI simulator.',
    interactive: ['Live ROI Simulator', 'Ticket Stubs', 'Print PDF'],
    slideTitles: [
      'Cover · First Ten Minutes Before Showtime', 'Contents · NOW SHOWING', 'Core Decision · Pilot Budget', 'Market Context · Summer Box Office',
      'Benchmarks · Three Playbooks', 'Consumer Insight · Wait-Time Thirst', 'Option Matrix · Three Concepts', 'Chapter · Pop Before Showtime',
      'Storyboard · 6-Second Bumper', 'Option A · Checkout Add-On Mockup', 'Option B · Duo Combo Ticket', 'Option C · Concession Takeover',
      'Souvenir Ticket & Lighting Flow', 'Field Test · Two-Week Schedule', 'Cost Plan · 12K Pilot Budget', 'Scenario Model · Channel Lift',
      'Live Model · Break-Even Simulator', 'Go / No-Go · Three Gate Metrics', 'References & Methodology', 'Closing · Showtime Begins',
    ],
  },
  'canopy': {
    name: 'CANOPY ESG',
    subtitle: 'Apple Environmental Report Briefing',
    summary: 'Keynote-grade sustainability narrative in deep forest green, vivid eco-lime, and amber callouts with full-bleed nature photography.',
    interactive: ['Top Section Nav', 'Full-Bleed Photography', 'Print PDF'],
    slideTitles: [
      'Cover · Apple Environmental Progress', 'Contents · Five Sections', 'Annual Overview · Four Metrics', 'Chapter · 01 Carbon Footprint',
      'Five-Year Emissions Down 34%', 'Manufacturing 55.4% Lifecycle Share', 'Transport Emissions Breakdown', 'Clean Energy Capacity & Output',
      'Chapter · 02 Material Circularity', '30% Product & 100% Key Materials', 'Fiber Packaging Replaces >15,000t Plastic', 'Chapter · 03 Water Stewardship',
      '17B vs 800M Metric Boundaries', 'Three Questions for Next Year', 'Public Sources & Formulas', 'Closing · Thank You',
    ],
  },
  'echo-one': {
    name: 'ECHO ONE 3D',
    subtitle: 'Three.js Real-Time 3D Product Launch',
    summary: 'Embedded Three.js interactive 3D titanium recorder with slide-driven camera choreography, 26g exploded view, and clickable waveform audio.',
    interactive: ['Three.js 3D Orbit', '3D Exploded View', 'Clickable Audio Wave'],
    slideTitles: [
      '01 · Echo One Pocket AI Recorder', '02 · One Press to Bookmark', '03 · 3D Exploded View · 26g',
      '04 · 32h Battery Side Profile', '05 · Tap Any Line to Hear Audio', '06 · Titanium Black Specs & Finale',
    ],
  },
  'folio-ridge': {
    name: 'RIDGELINE Outdoor',
    subtitle: 'Alpine Photography · Serif Annual Report',
    summary: 'Warm archival paper paired with deep alpine navy, terracotta copper accents, and editorial serif numerals for outdoor & lifestyle brands.',
    interactive: ['Auto-Play', 'Keyboard Nav', 'Fullscreen'],
    slideTitles: [
      'Cover · Aiming Higher', 'Contents · Review / Field / Plan', 'Key Figures · 360M / 46% / 32 Stores',
      'Trend Analysis · Shell Jacket Surge', 'Field Notes · Voices Above Snowline', 'Comparison · One Zipper Redesign',
      'Next Steps · Chengdu / Kunming / Xining', 'Closing · See You on the Next Peak',
    ],
  },
  'folio-prism': {
    name: 'PRISM Data Cloud',
    subtitle: 'Enterprise SaaS · Glass Prism Deck',
    summary: 'Translucent ice-blue diagonal light canvas with 3D glass prism graphics and frosted KPI cards tailored for B2B data platform proposals.',
    interactive: ['Auto-Play', 'Keyboard Nav', 'Fullscreen'],
    slideTitles: [
      'Cover · Sync Your Data', 'Contents · Pilot / Governance / Rollout', 'Key Figures · 48 Stores / 15m / 98%',
      'Trend Analysis · Reporting 87.5% Faster', 'Data Quality · Single Refund Deduction', 'Comparison · Diff-Only Reconciliation',
      'Rollout Path · Three-Wave Onboarding', 'Closing · Starting From One Daily Report',
    ],
  },
  'folio-echo': {
    name: 'ECHO Obsidian',
    subtitle: 'Dark Industrial · Amber Waveform Deck',
    summary: 'Pure obsidian black canvas with warm amber glow and animated soundwave bars — ultra-clean hardware launch deck with zero 3D overhead.',
    interactive: ['Animated Waveform', 'Auto-Play', 'Fullscreen'],
    slideTitles: [
      'Cover · Echo One Obsidian', 'Contents · Record / Chassis / Playback', 'Key Figures · 26g / 32h / 64GB',
      'Battery Curve · 25% Left After Full Day', 'One Touch · Bookmark the Moment', 'Comparison · Press vs. Instant Replay',
      'Workflow · Interview to First Draft', 'Closing · Listen Deep, Remember Easily',
    ],
  },
  'bloom-v1': {
    name: 'BLOOM Classic',
    subtitle: 'Archive · Classic Three-Column Grid',
    summary: 'Earlier BLOOM classic edition featuring crisp three-column KPI metrics and high-contrast monochrome-rose tables.',
    interactive: ['Editable Text', 'Print PDF'],
    slideTitles: [
      'Cover · Bloom Annual Review', 'Contents · Index', 'Full-Year Performance', 'Four Annual Goals',
      'H2 Revenue Bars', 'Annual Service Share', 'Lead Conversion Funnel', '02 Key Initiatives',
      'Annual Milestones', 'Spec Lead Time -40%', '84% Renewal Analysis', 'Six-Team Checklist',
      '03 Retrospective', '6/12 Delay Causes', 'Three Action Adjustments', '04 Next Year Plan',
      '2027 Revenue Table', 'Quarterly Gantt', '360K Budget Request', 'Closing · Thank You',
    ],
  },
  'vector-typo': {
    name: 'VECTOR Pure Type',
    subtitle: 'Archive · 48KB Zero-Image Edition',
    summary: 'Complete 20-slide deck in just 48KB with zero external images — pure Swiss typography, Klein Blue blocks, and crisp CSS/SVG charts.',
    interactive: ['48KB Ultra-Light', 'Zero Images', 'Editable Text'],
    slideTitles: [
      'Cover · 26 Annual Review & Outlook', 'Contents · INDEX', 'Revenue Overview', 'Four Goals Table',
      'H2 Revenue Bars', 'Service Share Donut', 'Lead Conversion Funnel', '02 Key Initiatives',
      'Milestones 03–12', 'Spec Lead Time -40%', '84% Renewal Breakdown', 'Six-Team Checklist',
      '03 Retrospective', '6/12 Delay Causes', 'Three Action Adjustments', '04 Next Year Plan',
      '2027 Revenue Table', 'Quarterly Gantt', '360K Budget Request', 'Closing · Thank You',
    ],
  },
  'axis': {
    name: 'AXIS Quality Report',
    subtitle: 'Manufacturing · Navy & Gold Quality Annual Report',
    summary: 'Precision manufacturing & quality governance deck pairing steel-navy gradients, brushed-gold benchmarks, helical gear photography, and traceability flows.',
    interactive: ['Editable Text', 'Quality Charts', 'Print PDF'],
    slideTitles: [
      'Cover · 2026 Annual Quality Report', 'Agenda · Four Chapters', 'Overview · 98.6% First-Pass Yield', 'Scorecard · Five Annual KPIs',
      'Quarterly Yield Trend', 'End-to-End Three Quality Gates', 'Incoming Lot Defect Breakdown', 'Assembly Line Before vs. After',
      'Changeover First-Piece Release Flow', 'Reducer Reverse Traceability', 'Customer Complaint Top Drivers', '96.4% On-Time Closure Review',
      'High-Frequency Complaint Verification', 'Rework Loss vs. Budget Variance', 'Eight-Month Line Upgrade Roadmap', '48 Inspectors Practical Certification',
      'Three Quality Gap Action Owners', '2027 Four-Phase Quality Plan', 'Next-Year Quality Target Proposal', 'Closing · Thank You',
    ],
  },
  'heng': {
    name: 'HENG Executive Report',
    subtitle: 'Enterprise Group · Vermilion & Sand Annual Report',
    summary: 'Authoritative state-enterprise and infrastructure group annual report in warm sand white, vermilion red, and bronze gold across finance, projects, and governance.',
    interactive: ['Editable Text', 'Executive Charts', 'Print PDF'],
    slideTitles: [
      'Cover · 2026 Annual Work Report', 'Agenda · Five Sections', 'Financial Overview · Revenue & Profit', 'KPI Scorecard · Five Targets',
      'Quarterly Revenue Recognition', 'Business Mix · Urban Construction', 'Flagship Infrastructure Investment', '24 Key Projects Progress',
      'Investment Gate & Feasibility Review', 'Riverside Road Delivery Milestone', 'Cash Flow & Treasury Operations', 'Cross-Year Receivables Collection',
      'Asset Occupancy & Park Leasing', 'Governance & Responsibility Zones', 'Workplace Safety & Inspections', 'Internal Audit Findings',
      'Three Priority Remediation Items', '2027 Annual Operating Plan', 'Q1 Monthly Collection Checkpoints', 'Closing · Thank You',
    ],
  },
  'mint': {
    name: 'MINT Annual Review',
    subtitle: 'Operations · Fresh Mint-Teal Annual Summary',
    summary: 'Crisp mint-cyan and deep navy annual review paired with minimalist architectural facade photography, delivery lead-time breakdowns, and client renewal funnels.',
    interactive: ['Editable Text', 'Linked Charts', 'Print PDF'],
    slideTitles: [
      'Cover · 2026 Annual Summary', 'Contents · Five Sections', 'Results · Revenue Beat & Renewal Gap', 'Four Annual Goals Matrix',
      'H2 Contributed 57% of Revenue', 'Existing Clients Drove 71% Growth', 'Delivery · 22 Days Sign-to-Accept', 'Where We Saved 8 Delivery Days',
      'Retail Kit Cut Two Rework Rounds', 'Renewals · 82% Renewal Rate', 'Root Causes of 9 Non-Renewals', '60-Day Pre-Renewal Playbook',
      'Handoff Decision Ownership Matrix', 'Two Issues Behind 6 Delayed Projects', '2027 Client Renewal Goal', 'Q1 Pilot & Mid-Year Review Plan',
      'Three Immediate January Actions', 'Closing · Thank You & Q&A',
    ],
  },
  'xiaochi': {
    name: 'XIAOCHI Poetry Class',
    subtitle: 'Primary Chinese · Interactive Song Poetry Deck',
    summary: 'Song-dynasty ink-wash watercolor classroom deck in xuan-paper cream, pine ink green, and cinnabar red with rhythm cues, character cards, and live quizzes.',
    interactive: ['Rhythm Highlight', 'Character Cards', 'Live Class Quiz'],
    slideTitles: [
      'Cover · Small Pond (Yang Wanli)', 'Picture Talk · Quiet By the Pond', 'Full Poem Recitation', 'Reading Rhythm · Seven-Syllable Beats',
      'Vocabulary Station · Five Key Characters', 'Line 1 · Spring Eye & Gentle Stream', 'Line 2 · Tree Shade Loves Clear Warmth', 'Line 3 · Lotus Bud Reveals Sharp Tip',
      'Line 4 · Dragonfly Perches Early', 'Poetic Craft · Four Expressive Words', 'Match Image to Verse', 'Partner Relay Reading',
      'Class Quiz 1 · What Is the Sharp Tip?', 'Class Quiz 2 · Words of Delight', 'Visualize & Recite From Memory', 'Takeaway · My Little Discovery',
    ],
  },
  'tide-class': {
    name: 'TIDE Interactive Class',
    subtitle: 'Middle-School Geography · Water Cycle Classroom',
    summary: 'Woodblock-inspired alpine-ocean illustration deck built for a 40-minute interactive class with molecular evaporation diagrams, experiments, and live quizzes.',
    interactive: ['Molecular Visuals', 'Live Class Quiz', 'Teacher Mode'],
    slideTitles: [
      'Cover · The Water Cycle (40-Min Class)', 'Lesson Goal · Track One Water Drop', 'Warm-Up · Where Did the Puddle Go?', 'Stage 1 · Evaporation & Water Molecules',
      'Experiment · Cold Cup Condensation', 'Stage 2 · What Makes a Visible Cloud?', 'Moisture Transport · Ocean to Mountains', 'Surface Runoff & Infiltration Paths',
      'Another Path · Plant Transpiration', 'Sea-Land Cycle Full Walkthrough', 'Comparing Three Water Cycles', 'Surface Runoff Comparison Lab',
      'Class Check 1 · Ice Cup Droplets', 'Class Check 2 · Paved Ground Impact', 'Explain With State & Destination', 'Class Task · Sketch a Drop’s Journey',
    ],
  },
  'tide-water': {
    name: 'TIDE Geography Deck',
    subtitle: 'Natural Geography · Water Cycle Standard Edition',
    summary: 'Editorial science illustration deck in glacier slate blue, deep ocean ink, and crimson sun accents explaining evaporation, condensation, transpiration, and runoff.',
    interactive: ['Editable Text', 'Science Diagrams', 'Print PDF'],
    slideTitles: [
      'Cover · The Water Cycle (Lesson 1)', 'Tracing One Drop’s Journey', 'Warm-Up · Playground Puddle Mystery', '01 Evaporation · Liquid to Vapor',
      'Observation Lab · Cold Glass Wall', '02 Condensation · How Clouds Form', '03 Vapor Transport · Ocean to Peaks', '04 Runoff & Infiltration Paths',
      '05 Transpiration · Leaves to Air', 'Complete Sea-Land Cycle Diagram', 'Three Cycle Types Compared', 'Ground Surface Runoff Experiment',
      'Review Question 1 · Cold Glass Drops', 'Review Question 2 · Urban Hardscape', 'Scientific State & Flow Summary', 'Assignment · Draw a Water Drop’s Path',
    ],
  },
  'veyra-press': {
    name: 'VEYRA Pitch Press',
    subtitle: 'Deep-Tech Series A · Documentary Photography Edition',
    summary: 'Hard-tech investor pitch deck combining slate-blue documentary factory photography with a crimson optical ribbon across 16 disciplined fundraising slides.',
    interactive: ['Editable Text', 'ROI Calculator', 'Print PDF'],
    slideTitles: [
      'Cover · VEYRA Series A Pitch Deck', 'Thesis · Single-Line Proof to Factory Rollout', 'Pain Point · Specular Glare & Manual Inspection', 'Solution · Multi-Angle Optical Imaging',
      'Validation · Missed Defects Cut 24 → 6', 'Customer ROI · 160K Savings / 15-Mo Payback', 'Milestones · 2024–2026 Commercialization', 'Market Size · 600M Initial Equipment TAM',
      'ICP · High-Changeover Precision Lines', 'Unit Economics · 90K Gross Profit/Station', 'Expansion · Sample Test to Plant Rollout', '2027 Revenue Driven by Station Acceptance',
      'Core Team · Optics / Vision AI / Delivery', 'Use of Funds · R&D & Field Deployment', '18-Month Goal · Cross-Factory Replication', 'Closing · Q&A & Live Line Demo',
    ],
  },
  'veyra': {
    name: 'VEYRA Pitch Studio',
    subtitle: 'Deep-Tech Series A · 3D Hardware Render Edition',
    summary: 'Precision industrial hardware pitch deck anchored by 3D studio camera renders, ice-slate surfaces, coral optical wave, and institutional-grade unit economics.',
    interactive: ['Editable Text', 'ROI Calculator', 'Print PDF'],
    slideTitles: [
      'Cover · VEYRA Series A Pitch Deck', 'Thesis · Single-Line Proof to Factory Rollout', 'Pain Point · Specular Glare & Manual Inspection', 'Solution · Multi-Angle Optical Imaging',
      'Validation · Missed Defects Cut 24 → 6', 'Customer ROI · 160K Savings / 15-Mo Payback', 'Milestones · 2024–2026 Commercialization', 'Market Size · 600M Initial Equipment TAM',
      'ICP · High-Changeover Precision Lines', 'Unit Economics · 90K Gross Profit/Station', 'Expansion · Sample Test to Plant Rollout', '2027 Revenue Driven by Station Acceptance',
      'Core Team · Optics / Vision AI / Delivery', 'Use of Funds · R&D & Field Deployment', '18-Month Goal · Cross-Factory Replication', 'Closing · Q&A & Live Line Demo',
    ],
  },
  'still': {
    name: 'STILL Exhibition',
    subtitle: 'Spatial Design · Monochrome Gallery Proposal',
    summary: 'Ultra-restrained monochrome gallery aesthetic pairing obsidian black, gallery white, high-contrast Didot serifs, and architectural light-and-shadow photography.',
    interactive: ['Editable Text', 'Budget Model', 'Print PDF'],
    slideTitles: [
      'Cover · STILL Light & Material Exhibition', 'Contents · Index', 'Concept · A Pause in the City', 'Spatial Flow · Three Encounters',
      'Zone I · Reflection', 'Zone II · Veil', 'Zone III · Daylight', 'Interlude · STILL Editorial Spread',
      'Printed Matter & Wayfinding', 'Visitor Journey · A Slow Route', 'The Invitation & Preview Night', 'Attendance Forecast',
      'Cost Structure Breakdown', 'Break-Even Analysis', 'Opening Readiness Checklist', 'Closing · Stay a Little Longer.',
    ],
  },
  'sunroom': {
    name: 'SUNROOM Brand Pitch',
    subtitle: 'Lifestyle Brand · Buttercup Summer Proposal',
    summary: 'Sun-drenched buttercup yellow lifestyle & F&B brand pitch with striped picnic accents, condensed display typography, and warm outdoor editorial photography.',
    interactive: ['Editable Text', 'Budget Model', 'Print PDF'],
    slideTitles: [
      'Cover · SUNROOM Summer Picnic Proposal', 'Contents · IN THIS ISSUE', 'Concept · LUNCH UNDER THE TREES', 'Insight · THE PICNIC GAP',
      'Brand Mood · SUMMER NOTES', 'Visual Interlude · SUNROOM', 'Product · THE PICNIC BOX', 'Curation · ON THE MENU',
      'Packaging · UNFOLD & SHARE', 'Activation · MEET AT NOON', 'Schedule · FOUR WEEKENDS', 'Prep · BEFORE LAUNCH',
      'Investment · THE BUDGET', 'Contingency · WHAT IF?', 'Retrospective · KEEP OR CHANGE?', 'Closing · SEE YOU OUTSIDE',
    ],
  },
  'shift-2027': {
    name: 'SHIFT 2027 Plan',
    subtitle: 'Urban Workshop · Obsidian & Neon Lime Plan',
    summary: 'High-impact darkroom black and acid neon-lime annual operating plan featuring monochrome staircase photography, workshop scheduling, and attendance sensitivity.',
    interactive: ['Editable Text', 'Budget Sensitivity', 'Print PDF'],
    slideTitles: [
      'Cover · SHIFT 2027 Annual Plan', 'Contents · Plan Index', 'Diagnosis · Full Sign-Ups, 30% Empty Seats', 'Goal · Cut No-Show Rate in Half',
      'Format Shift · From Lectures to Labs', '90-Minute Hands-On Session Split', 'Waitlist Engine · Filling Empty Seats', '24 Annual Sessions by Quarter',
      'Quarterly Review & Dynamic Scheduling', 'One-Page Runbook per Session', '200K Annual Budget & Per-Session Cost', 'Sensitivity · At 70% Attendance',
      'Three Pre-Launch Variables to Control', 'Session 1 · Waitlist Validation Test', 'Three Post-Session Review Questions', 'Closing · Session 1, See You in Jan.',
    ],
  },
  'arc-plan': {
    name: 'ARC Annual Plan',
    subtitle: 'Design Ops · Acid Lime Parametric Line Plan',
    summary: 'Crisp minimalist annual roadmap in soft sage paper, acid-lime parametric line art, and deep charcoal ink covering intake tiers, templates, and governance.',
    interactive: ['Editable Text', 'Gantt Roadmap', 'Print PDF'],
    slideTitles: [
      'Cover · ARC 2027 Annual Work Plan', 'Contents · Plan Index', 'Diagnosis · Three Delivery Priorities', 'Targets · 98% On-Time / 40 Templates',
      'Key Visual to Omnichannel Rollout', '16 New Templates Ranked by Frequency', 'Three-Tier Intake & Scheduling Owners', 'Two-Team Pilot to Full-Org Rollout',
      'Single Sign-Off Owner per Stage', 'Four Auditable Records Intake-to-Archive', '120K Annual Budget in Three Buckets', 'Delay, Overrun & Rework Risk Plan',
      'Monthly Delivery & Quarterly Library Audit', 'Three Quality Gates Before Publishing', 'January · Run First End-to-End Delivery', 'Closing · Starting in January.',
    ],
  },
  'vista': {
    name: 'VISTA AI SaaS Deck',
    subtitle: 'Enterprise AI SaaS · Company & Product Deck (28p)',
    summary: 'Airy cobalt-indigo & lavender B2B AI SaaS company and product deck with isometric tech illustrations covering AI search governance, product architecture, and case studies.',
    interactive: ['Editable Text', 'Architecture Diagrams', 'Print PDF'],
    slideTitles: [
      'Cover · VISTA AI Brand Info Platform', 'Value · Manage Brand Facts in AI Search', '01 About Us · Docs to Customer Answers', 'Positioning · Enterprise Knowledge Governance',
      'Team · Product, Engineering & CS Split', 'Lifecycle · Audit to Continuous Archive', 'Governance · Spec Edit & Publish Rules', '02 Customer Questions · Finding Doc Gaps',
      'Buying Proof · Evidence Buyers Expect', 'Error Mix · 100 Simulated AI Answers', 'Shift · Web Search vs. AI Q&A Audits', 'Metrics · Brand Mention vs. Fact Accuracy',
      '03 VISTA AI Product · End-to-End Demo', 'Architecture · Traceable Fact Records', 'Versioning · Resolving Conflicting Docs', 'Intake · Turning Inquiries Into Test Sets',
      'Quality Gate · Return Missing Evidence', 'Retesting · Log Prompt, Platform & Time', 'Publishing · Draft Q&A to Live Content', 'Access Tiers · Public vs. Internal Docs',
      '04 Case Studies · Measurable Accuracy Lift', 'Impact · Fact Accuracy 68% → 96%', 'Case 1 · Manufacturing Model Specs', 'Case 2 · Retail Store Hours Calibration',
      'Case 3 · B2B SaaS Trial Export Answers', 'Plans · Match Doc Volume & Cadence', 'Kickoff · Bring Three Docs to Start', 'Closing · Start With One Customer Question',
    ],
  },
  'rise': {
    name: 'RISE Annual Review',
    subtitle: 'Executive & Dept Review · Vermilion Ribbon (20p)',
    summary: 'Sculptural layered vermilion-red ribbon on warm ivory paper for executive annual reviews covering mandate, KPI delivery, workflow redesign, cost, and team growth.',
    interactive: ['Editable Text', 'Performance Charts', 'Print PDF'],
    slideTitles: [
      'Cover · 2026 Annual Performance Review', 'Mandate · Role Scope & Agenda', 'Overview · 22 of 24 Key Tasks Done', 'Highlights · Higher Volume & Quality',
      'Scale · 120K Annual Tickets (+20K YoY)', 'Rollout · H1 Pilot to H2 Full Adoption', 'Demand · Repairs & Status = 70% Share', 'Workflow · End-to-End Ticket Ownership',
      'Deep Dive · FCR Raised 80% → 86%', 'Initiative · Proactive Status Alerts', 'Efficiency · Handle Time 20m → 16m', 'CSAT · 95% Across 6,000 Surveys',
      'Team · Cross-Trained Agents 15 → 24', 'Cost · Unit Cost -15% & Budget Mix', 'Timeline · Eight Annual Milestones', 'Challenges · Five Hard Cases Solved',
      'Reflection · Two Unfinished Tasks Plan', '2027 Goal · Push FCR to 90%', 'Q1 Plan · Sign-Off Dates & Resources', 'Closing · Thank You & Q&A',
    ],
  },
};

// Shared + template-specific ZH -> EN phrase dictionary applied dynamically inside live EN decks
const COMMON_ZH_EN = {
  '年度工作总结': 'Annual Work Summary',
  '年度工作': 'Annual Review',
  '总结与展望': '& Outlook',
  '经营回顾与下一年度计划': 'Business Review & Next-Year Roadmap',
  '经营结果、项目复盘与下一年度计划': 'Results, Retrospectives & Next-Year Plan',
  '目录': 'Contents',
  '年度成绩': 'Annual Results',
  '重点工作': 'Key Initiatives',
  '问题复盘': 'Retrospective',
  '明年计划': 'Next-Year Plan',
  '综合业务部': 'Operations Group',
  '示例数据': 'Sample Data',
  '年度汇报模板': 'Annual Report Deck',
  '年度报告': 'Annual Report',
  '谢谢大家。': 'Thank You.',
  '谢谢聆听。': 'Thank You.',
  '回到目录': 'Back to Index',
  '返回目录': 'Back to Index',
  '上一页': 'Prev',
  '下一页': 'Next',
  '全屏': 'Fullscreen',
  '自动': 'Auto',
  '暂停': 'Pause',
  '编辑': 'Edit',
  '打印': 'Print',
  '保存网页': 'Save HTML',
  '翻页': 'Nav',
  '林一': 'Alex Lin',
  '汇报人': 'Presenter',
  '选集': 'Collection',
  '总览': 'Overview',
  '全年经营表现与交付情况。': 'Full-Year Business Performance & Delivery.',
  '全年营收超出目标，交付仍有缺口。': 'Revenue Exceeded Plan; Delivery Needs Tightening.',
  '四项年度目标，三项达成。': 'Three of Four Annual Targets Achieved.',
  '目标完成情况': 'Goal Attainment',
  '年度目标': 'Annual Goal',
  '达成情况': 'Attainment',
  '下半年贡献全年营收的 56.5%。': 'H2 Contributed 56.5% of Full-Year Revenue.',
  '年度服务占比最高，达到 60%。': 'Annual Services Led Revenue at 60%.',
  '每 10 元收入中，有 6 元来自年度服务。': '60% of Every Dollar Came From Annual Retainers.',
  '从 600 条线索到 66 家新客户。': 'From 600 Qualified Leads to 66 New Clients.',
  '全年线索转化率': 'Full-Year Funnel Conversion',
  '需求确认时间缩短了 40%。': 'Spec Sign-Off Lead Time Dropped 40%.',
  '需求确认时间从 5 天缩短到 3 天。': 'Spec Sign-Off Cut From 5 Days to 3 Days.',
  '84 家客户续约，16 家没有续约。': '84 Clients Renewed; 16 Churned.',
  '六个项目组共用一份交付清单。': 'Six Delivery Squads Unified on One Checklist.',
  '一半延期项目涉及需求变更。': 'Half of Delayed Projects Stemmed From Scope Changes.',
  '三项调整，各有负责人和检查日期。': 'Three Adjustments With Clear Owners & Checkpoints.',
  '2027 年，目标营收 3,780 万元。': '2027 Target Revenue: ¥37.8M.',
  '第一季度试行，第二季度决定是否推广。': 'Q1 Pilot First; Scale Decision in Q2.',
  '新增预算申请': 'Incremental Budget Request',
  '申请 36 万元，优先补足交付能力。': 'Requesting ¥360K to Strengthen Delivery Capacity.',
  '第一季度': 'Q1',
  '第二季度': 'Q2',
  '第三季度': 'Q3',
  '第四季度': 'Q4',
  '营业收入': 'Revenue',
  '客户续约率': 'Client Renewal',
  '按期交付率': 'On-Time Delivery',
  '新增客户': 'New Clients',
  '年度服务': 'Annual Retainer',
  '专项项目': 'Custom Projects',
  '培训支持': 'Training & Support',
  '收到线索': 'Inbound Leads',
  '符合条件': 'Qualified',
  '提交方案': 'Proposals Sent',
  '签约客户': 'Closed Won',
  '从一张需求表，到跨部门共用。': 'From One Intake Form to Cross-Team Standard.',
  '统一入口': 'Unified Intake',
  '试点评审': 'Pilot Review',
  '全组使用': 'Full Rollout',
  '年度复核': 'Annual Audit',
  '高校学习支持': 'Higher-Ed Learning',
  '需求研究': 'Support Study',
  '八个学科组的问卷分析与课程试点方案': 'Eight-Faculty Survey Analysis & Pilot Rollout Plan',
  '研究设计': 'Research Design',
  '主要发现': 'Key Findings',
  '试点方案': 'Pilot Design',
  '结论与讨论': 'Conclusions',
  '谁需要更多支持？': 'Who Needs More Support?',
  '从意向到开班': 'From Demand to Launch',
  '有效回收率为 70.0%，各组相差 22.0 个百分点': '70.0% Valid Response Rate Across 8 Faculties (22pt Spread)',
  '2 个组邀请规模不低于均值，达标率低于总体水平': '2 Large Faculties Trail Overall Attainment Average',
  '医学组达标率最高，为 80.0%，总体为 66.3%': 'Medicine Leads Attainment at 80.0% vs. 66.3% Overall',
  '“数据分析”需求最高，约占有效样本的 63.8%': '"Data Analysis" Tops Demand at 63.8% of Valid Sample',
  '试样 / 创意作品集': 'Proof / Creative Portfolio',
  '试样　/　创意作品集': 'Proof / Creative Portfolio',
  '独立视觉工作室': 'INDEPENDENT VISUAL STUDIO',
  '先看动作，再看衣服。': 'Watch the Motion Before the Garment.',
  '第一轮选片': 'First Contact Edit',
  '把镜头推进一厘米。': 'Push the Lens One Centimeter Closer.',
  '同一主题，两种画幅': 'One Subject, Two Aspect Ratios',
  '上机前，最后看一遍红色。': 'One Last Proof of Signal Red Before Press.',
  '下一组画面，一起拍。': 'Let’s Shoot the Next Roll Together.',
  '可口可乐': 'Coca-Cola',
  '开场前十分钟': 'Ten Minutes Before Showtime',
  '夏季影院营销提案': 'Summer Cinema Marketing Pitch',
  '节目单': 'Program',
  '先测一次购票提醒，暂缓 30 万元的影院搭建。': 'Test Ticket-Flow Upsell First; Pause ¥300K Lobby Build.',
  '等电影时，想喝点什么？': 'What Do You Crave Before the Lights Dim?',
  '先开瓶，再开场。': 'Pop the Cap Before the Curtain Rises.',
  '好戏，这就开场。': 'Showtime Starts Now.',
  'Apple': 'Apple',
  '环境进展报告': 'Environmental Progress',
  '2026 年版独立解读': '2026 Independent Briefing',
  '从产品制造到流域保护': 'From Manufacturing to Watersheds',
  '年度概览': 'Overview',
  '碳足迹': 'Carbon',
  '材料循环': 'Materials',
  '水资源': 'Water',
  '研究结论': 'Conclusions',
  '年度概览：四项环境指标。': 'Annual Overview: Four Core Environmental Metrics.',
  '总量持平，变化发生在哪里？': 'Flat Totals — Where Did the Shifts Happen?',
  '五年间，总排放下降约 34%。': 'Total Emissions Fell ~34% Over Five Years.',
  '制造环节占产品生命周期排放的 55.4%。': 'Manufacturing Accounts for 55.4% of Lifecycle Carbon.',
  '运输排放增加，抵消了其他环节的部分降幅。': 'Higher Shipping Emissions Offset Other Reductions.',
  '清洁能源，要分开看容量和发电量。': 'Clean Energy: Separate Capacity From Actual Output.',
  '一部设备里，哪些材料能再用？': 'Inside One Device: Which Materials Go Circular?',
  '全部产品的 30%，部件材料的 100%。': '30% Across All Products; 100% in Key Components.',
  '包装换成纤维之后，回收也更方便。': 'Fiber Packaging Makes Recycling Effortless.',
  '少取水，也让水回到流域。': 'Draw Less Water, Replenish Local Watersheds.',
  '随身 AI 录音笔': 'Pocket AI Voice Recorder',
  '开始体验': 'Start Experience',
  '按一下，留下这一句。': 'One Press to Capture the Quote.',
  '拆开看，只有 26 克。': 'Inside the 26-Gram Architecture.',
  '从早班车，录到第二天。': 'From Morning Commute to Next Day.',
  '点一句，听原声。': 'Tap Any Line, Hear the Original Voice.',
  '专心听，放心记。': 'Listen Deeply. Remember Effortlessly.',
  '重新体验': 'Replay Experience',
  '向高处去': 'Aiming Higher',
  '岭界户外 · 年度经营报告': 'RIDGELINE Outdoor · Annual Review',
  '岭界户外  ·  年度经营报告': 'RIDGELINE Outdoor · Annual Review',
  '老会员贡献了近半数营收': 'Returning Members Drove Nearly Half of Revenue',
  '入秋后，硬壳外套销量翻倍': 'Shell Jacket Sales Doubled Entering Autumn',
  '雪线之上，听见用户的声音。': 'Above the Snowline, Listening to Real Climbers.',
  '一条拉链的改进': 'One Zipper Redesign',
  '明年，先把试穿搬到山里': 'Next Year: Bring Fittings to the Mountains',
  '下一座山见': 'See You on the Next Peak',
  '让数据同频': 'Sync Your Data',
  '零售企业数据平台建设方案': 'Enterprise Retail Data Platform Proposal',
  '试点成效': 'Pilot Results',
  '指标治理': 'Metric Governance',
  '推广路径': 'Rollout Path',
  '每天开店前，店长就能看到昨日经营数据': 'Store Managers See Yesterday’s Metrics Before Opening',
  '四周内，日报生成时间缩短了 87.5%': 'Daily Report Latency Cut by 87.5% in Four Weeks',
  '同一笔退款，只扣减一次。': 'Every Refund Deducted Exactly Once.',
  '门店与财务如何核对同一笔订单': 'How Stores & Finance Reconcile One Order',
  '分三批接入剩余门店': 'Roll Out Remaining Stores in Three Waves',
  '从一张日报开始': 'Starting From One Daily Report',
  '连续录音': 'Continuous Capture',
  '机身设计': 'Hardware Craft',
  '对话回看': 'Instant Playback',
  '一整天的采访，装进口袋。': 'A Full Day of Interviews in Your Pocket.',
  '录音一整天，还剩四分之一电量': '25% Battery Remaining After a Full Day of Recording',
  '按一下，记住这一刻。': 'One Press to Bookmark the Moment.',
  '回到那句原话，只需一次点击。': 'Jump Back to the Exact Quote in One Tap.',
  '从一次采访到一份初稿': 'From One Interview to a First Draft',
  '拖动旋转机身': 'Drag to Orbit 3D',
  '方向键翻页': 'Arrow Keys',
  '静态模式': 'Static Preview',
  '市场与竞品': 'Market & Benchmarks',
  '创意与提案': 'Creative Concepts',
  '影院执行': 'Cinema Execution',
  '预算与验证': 'Budget & Validation',
  '关键指标': 'Key Figures',
  '趋势分析': 'Trend Analysis',
  '设计细节': 'Design Details',
  '前后对比': 'Comparison',
  '行动计划': 'Next Steps',
  '数据治理': 'Data Quality',
  '山地实测': 'Field Testing',
  '门店计划': 'Store Plan',
  '全年营收': 'Annual Revenue',
  '老会员营收占比': 'Member Share',
  '直营门店': 'Direct Stores',
  '首批试点门店': 'Pilot Stores',
  '日报生成耗时': 'Report Latency',
  '日报准时率': 'On-Time Rate',
  '整机重量': 'Total Weight',
  '连续录音': 'Battery Life',
  '本地存储': 'Local Storage',
  // New 12 templates (AXIS / HENG / MINT / XIAOCHI / TIDE / VEYRA / STILL / SUNROOM / SHIFT / ARC)
  '砺川装备集团有限公司': 'Lichuan Precision Equipment Group',
  '年度质量工作报告': 'Annual Quality Report',
  '生产质量回顾与改进计划': 'Manufacturing Quality Review & Improvement Plan',
  '质量管理部': 'Quality Assurance Dept.',
  '汇报提纲': 'Agenda',
  '年度概况': 'Annual Overview',
  '目标考核': 'KPI Scorecard',
  '请批评指正': 'Thank You for Your Feedback',
  '请各位领导批评指正': 'Thank You · Q&A',
  '衡川城市建设运营集团有限公司': 'Hengchuan Urban Infrastructure Group',
  '年度工作报告': 'Annual Work Report',
  '集团办公室': 'Executive Office',
  '经营概况': 'Financial Overview',
  '重点工程': 'Key Projects',
  '资金运营': 'Treasury & Cash Flow',
  '党建工作': 'Governance & Culture',
  '安全生产': 'Safety Operations',
  '审计监督': 'Internal Audit',
  '问题整改': 'Remediation Plan',
  '年度计划': 'Annual Plan',
  '远川工作室': 'Yuanchuan Studio',
  '项目运营部': 'Project Operations',
  '年终总结': 'Annual Summary',
  '项目交付与客户续约': 'Project Delivery & Client Renewals',
  '汇报目录': 'Contents',
  '经营结果': 'Business Results',
  '项目交付': 'Project Delivery',
  '客户续约': 'Client Renewals',
  '团队协作': 'Team Collaboration',
  '谢谢大家': 'Thank You',
  '欢迎提问': 'Q&A Welcome',
  '澄视科技': 'Veyra Vision Tech',
  '精密零件在线视觉检测系统': 'Inline Optical Inspection for Precision Parts',
  'A 轮融资路演': 'Series A Pitch Deck',
  '虚构项目 / 客户、业绩与预测均为模拟数据': 'Illustrative Deck · Sample Figures',
  '水循环': 'The Water Cycle',
  '自然地理': 'Physical Geography',
  '初中地理': 'Middle-School Geography',
  '第一课时': 'Lesson 1',
  '授课教师 待填写': 'Instructor · TBD',
  '小池': 'Small Pond',
  '〔宋〕杨万里': 'Yang Wanli (Song Dynasty)',
  '小学语文': 'Primary Chinese',
  '古诗二首': 'Classical Poetry',
  '间室': 'STILL',
  '光与材料设计展': 'Light & Material Exhibition',
  '日光食社': 'Sunroom Kitchen',
  '夏日野餐季': 'Summer Picnic Season',
  '品牌设计提案': 'Brand Design Proposal',
  '年度工作规划': 'Annual Work Plan',
  '规划目录': 'Plan Index',
  '计划索引': 'Plan Index',
  '城市工作坊': 'Urban Workshop',
  '运营组提案': 'Operations Proposal',
  '品牌设计部': 'Brand Design Dept.',
  '项目交付、模板建设与团队协作': 'Delivery, Template Systems & Collaboration',
};

export function localizeTemplateMeta(tpl, lang = 'zh') {
  if (lang !== 'en') return tpl;
  const enMeta = TEMPLATE_META_EN[tpl.id];
  const slides = (tpl.slides || []).map((s, idx) => ({
    ...s,
    title: enMeta?.slideTitles?.[idx] || s.title,
  }));
  return {
    ...tpl,
    name: enMeta?.name || tpl.en || tpl.name,
    subtitle: enMeta?.subtitle || tpl.subtitle,
    category: CATEGORY_EN[tpl.category] || tpl.category,
    summary: enMeta?.summary || tpl.summary,
    interactive: enMeta?.interactive || tpl.interactive,
    slideTitles: enMeta?.slideTitles || tpl.slideTitles,
    slides,
    lang: 'en',
  };
}

/**
 * Injects a lightweight runtime ZH -> EN DOM & MutationObserver translator into any HTML deck
 * so dynamically rendered JS slides, SVG labels, headers, and nav controls appear in English
 * without modifying the original template file on disk.
 */
export function injectDeckEnglishRuntime(html, templateId = '') {
  const perTpl = loadTemplateEnDict(templateId);
  const merged = { ...COMMON_ZH_EN, ...perTpl };
  const dictJson = JSON.stringify(merged);
  const snippet = `<style id="sb-i18n-style">
html[lang="en"] body { word-break: normal; overflow-wrap: break-word; }
html[lang="en"] h1, html[lang="en"] h2 { letter-spacing: -0.02em; }
html[lang="en"] table th, html[lang="en"] table td { line-height: 1.25; }
</style>
<script id="sb-i18n-runtime">
(function(){
  const DICT = ${dictJson};
  const KEYS = Object.keys(DICT).sort((a,b) => b.length - a.length);
  const RE_CJK = /[\\u4e00-\\u9fff]/;

  function translateStr(raw) {
    if (!raw || !RE_CJK.test(raw)) return raw;
    const trimmed = raw.trim();
    if (Object.prototype.hasOwnProperty.call(DICT, trimmed)) {
      return raw.replace(trimmed, DICT[trimmed]);
    }
    const norm = trimmed.replace(/\\s+/g, ' ');
    if (Object.prototype.hasOwnProperty.call(DICT, norm)) {
      return raw.replace(trimmed, DICT[norm]);
    }
    let out = raw;
    for (const k of KEYS) {
      if (out.includes(k)) out = out.split(k).join(DICT[k]);
    }
    // Common unit replacements
    out = out
      .replace(/(\\d+)\\s*年\\s*(\\d+)\\s*月/g, '$1.$2')
      .replace(/(\\d+)\\s*页/g, '$1 Slides')
      .replace(/(\\d+(?:\\.\\d+)?)\\s*亿元/g, '$1B')
      .replace(/(\\d+(?:\\.\\d+)?)\\s*万元/g, '$10K')
      .replace(/(\\d+(?:\\.\\d+)?)\\s*万/g, '$10K')
      .replace(/(\\d+(?:\\.\\d+)?)\\s*亿/g, '$100M')
      .replace(/(\\d+)\\s*分钟/g, '$1 min')
      .replace(/(\\d+)\\s*小时/g, '$1 hr')
      .replace(/(\\d+)\\s*天/g, '$1 days')
      .replace(/(\\d+)\\s*家/g, '$1')
      .replace(/(\\d+)\\s*人/g, '$1');
    return out;
  }

  function translateTree(root) {
    if (!root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    let n;
    while ((n = walker.nextNode())) {
      const p = n.parentElement;
      if (!p || p.tagName === 'SCRIPT' || p.tagName === 'STYLE') continue;
      if (RE_CJK.test(n.nodeValue || '')) nodes.push(n);
    }
    for (const node of nodes) {
      const next = translateStr(node.nodeValue);
      if (next !== node.nodeValue) node.nodeValue = next;
    }
    // Also shrink oversized English headings slightly if they overflow their fixed box
    root.querySelectorAll('section h1, section h2, section [style*="font-size"]').forEach((el) => {
      if (el.dataset.sbFitDone) return;
      const cs = getComputedStyle(el);
      const fs = parseFloat(cs.fontSize);
      if (!fs || fs < 22) return;
      // Only shrink if scrolling overflows visibly inside a clipped container
      if (el.scrollWidth > el.clientWidth + 6 && el.clientWidth > 60) {
        const ratio = Math.max(0.68, (el.clientWidth - 2) / el.scrollWidth);
        el.style.fontSize = (fs * ratio).toFixed(1) + 'px';
        el.dataset.sbFitDone = '1';
      }
    });
  }

  document.documentElement.lang = 'en';
  let scheduled = false;
  const run = () => {
    scheduled = false;
    translateTree(document.body);
  };
  const schedule = () => {
    if (!scheduled) {
      scheduled = true;
      requestAnimationFrame(run);
    }
  };
  const start = () => {
    run();
    const obs = new MutationObserver(schedule);
    obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
</script>`;

  if (html.includes('</body>')) {
    return html.replace('</body>', `${snippet}</body>`);
  }
  return html + snippet;
}
