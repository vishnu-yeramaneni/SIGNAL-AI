import type { SampleCompany } from '../types/signalx.ts';

function buildSeries(
  start: number,
  end: number,
  points: number,
  labels: string[],
  waveAmp: number,
  baseVolumeCr: number,
  seed: number,
) {
  const result = [];
  for (let i = 0; i < points; i++) {
    const t = points === 1 ? 1 : i / (points - 1);
    const trend = start + (end - start) * t;
    const wave = Math.sin((i + seed) * 1.15) * waveAmp + Math.cos((i + seed) * 0.65) * (waveAmp * 0.45);
    const price = Number(Math.max(10, trend + (i === points - 1 ? 0 : wave)).toFixed(2));
    const volumeCr = Number((baseVolumeCr * (0.75 + Math.abs(Math.sin(i + seed)) * 0.65)).toFixed(1));
    result.push({
      label: labels[i] ?? `P${i + 1}`,
      price,
      volumeCr,
    });
  }
  return result;
}

const LABELS_1M = ['W1 Mon', 'W1 Thu', 'W2 Mon', 'W2 Thu', 'W3 Mon', 'W3 Thu', 'W4 Mon', 'W4 Fri'];
const LABELS_6M = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const LABELS_1Y = ['Q1 Apr', 'Q1 Jun', 'Q2 Aug', 'Q2 Oct', 'Q3 Dec', 'Q3 Feb', 'Q4 Mar', 'Current'];
const LABELS_3Y = ['2024 H1', '2024 H2', '2025 H1', '2025 H2', '2026 H1', '2026 H2'];

export const SAMPLE_MARKET_BENCHMARKS = [
  { name: 'NIFTY 50 (Sample)', level: '24,618.40', changePct: 0.64 },
  { name: 'BSE SENSEX (Sample)', level: '81,245.15', changePct: 0.58 },
  { name: 'NIFTY BANK (Sample)', level: '52,890.70', changePct: -0.21 },
  { name: 'NIFTY IT (Sample)', level: '43,112.85', changePct: 1.12 },
];

export const SAMPLE_COMPANIES: SampleCompany[] = [
  {
    ticker: 'TCS',
    name: 'Tata Consultancy Services Ltd.',
    sector: 'Information Technology',
    exchange: 'NSE/BSE',
    samplePriceInr: 4185.4,
    sampleChangePct: 1.28,
    marketCapTier: 'Large Cap',
    beta: 0.78,
    samplePe: 30.4,
    sampleRoePct: 51.2,
    sampleDebtToEquity: 0.08,
    sampleDividendYieldPct: 1.45,
    overview:
      'Global IT services, consulting, and enterprise digital transformation leader headquartered in Mumbai, serving BFSI, retail, manufacturing, and healthcare clients worldwide.',
    revenueMix: 'BFSI (~32%), Consumer & Retail (~16%), Life Sciences & Healthcare (~11%), North America (~50%)',
    keyIndicators: [
      { label: 'Sample P/E Ratio', value: '30.4x', context: 'Illustrative large-cap IT multiple', isSample: true },
      { label: 'Sample ROE', value: '51.2%', context: 'Capital-light services profile', isSample: true },
      { label: 'Sample Debt / Equity', value: '0.08x', context: 'Minimal leverage (illustrative)', isSample: true },
      { label: 'Sample Beta (vs Nifty)', value: '0.78', context: 'Lower historical volatility', isSample: true },
    ],
    priceSeries: {
      '1M': buildSeries(4060, 4185.4, 8, LABELS_1M, 38, 980, 1),
      '6M': buildSeries(3890, 4185.4, 6, LABELS_6M, 95, 1020, 2),
      '1Y': buildSeries(3620, 4185.4, 8, LABELS_1Y, 140, 1050, 3),
      '3Y': buildSeries(3240, 4185.4, 6, LABELS_3Y, 190, 990, 4),
    },
  },
  {
    ticker: 'RELIANCE',
    name: 'Reliance Industries Ltd.',
    sector: 'Energy, Telecom & Retail',
    exchange: 'NSE/BSE',
    samplePriceInr: 1312.75,
    sampleChangePct: 0.84,
    marketCapTier: 'Large Cap',
    beta: 1.09,
    samplePe: 25.8,
    sampleRoePct: 9.8,
    sampleDebtToEquity: 0.41,
    sampleDividendYieldPct: 0.38,
    overview:
      'Diversified Indian conglomerate spanning Oil-to-Chemicals (O2C), upstream energy, Jio Platforms digital & telecom services, Reliance Retail, and new green-energy initiatives.',
    revenueMix: 'O2C & Energy (~54%), Retail (~29%), Digital Services / Jio (~15%), Others (~2%)',
    keyIndicators: [
      { label: 'Sample P/E Ratio', value: '25.8x', context: 'Sum-of-parts conglomerate valuation', isSample: true },
      { label: 'Sample ROE', value: '9.8%', context: 'Capex-heavy expansion phase', isSample: true },
      { label: 'Sample Debt / Equity', value: '0.41x', context: 'Moderate leverage for capex', isSample: true },
      { label: 'Sample Beta (vs Nifty)', value: '1.09', context: 'Tracks broad index closely', isSample: true },
    ],
    priceSeries: {
      '1M': buildSeries(1284, 1312.75, 8, LABELS_1M, 18, 1650, 5),
      '6M': buildSeries(1380, 1312.75, 6, LABELS_6M, 42, 1740, 6),
      '1Y': buildSeries(1210, 1312.75, 8, LABELS_1Y, 55, 1690, 7),
      '3Y': buildSeries(1050, 1312.75, 6, LABELS_3Y, 85, 1620, 8),
    },
  },
  {
    ticker: 'HDFCBANK',
    name: 'HDFC Bank Ltd.',
    sector: 'Banking & Financial Services',
    exchange: 'NSE/BSE',
    samplePriceInr: 1742.1,
    sampleChangePct: -0.35,
    marketCapTier: 'Large Cap',
    beta: 0.94,
    samplePe: 19.6,
    sampleRoePct: 16.4,
    sampleDebtToEquity: 1.12,
    sampleDividendYieldPct: 1.12,
    overview:
      'India’s largest private-sector bank by assets following the HDFC Ltd. mortgage merger, operating across retail banking, wholesale credit, treasury, and digital payments.',
    revenueMix: 'Retail Banking (~48%), Wholesale Banking (~31%), Treasury & Housing (~21%)',
    keyIndicators: [
      { label: 'Sample P/E Ratio', value: '19.6x', context: 'Illustrative private bank multiple', isSample: true },
      { label: 'Sample ROE', value: '16.4%', context: 'Post-merger integration baseline', isSample: true },
      { label: 'Sample P/B (Est.)', value: '2.7x', context: 'Book value benchmark metric', isSample: true },
      { label: 'Sample Beta (vs Nifty)', value: '0.94', context: 'Index heavyweight stability', isSample: true },
    ],
    priceSeries: {
      '1M': buildSeries(1755, 1742.1, 8, LABELS_1M, 21, 2100, 9),
      '6M': buildSeries(1610, 1742.1, 6, LABELS_6M, 48, 2250, 10),
      '1Y': buildSeries(1510, 1742.1, 8, LABELS_1Y, 64, 2180, 11),
      '3Y': buildSeries(1440, 1742.1, 6, LABELS_3Y, 92, 2050, 12),
    },
  },
  {
    ticker: 'INFY',
    name: 'Infosys Ltd.',
    sector: 'Information Technology',
    exchange: 'NSE/BSE',
    samplePriceInr: 1924.6,
    sampleChangePct: 1.72,
    marketCapTier: 'Large Cap',
    beta: 0.89,
    samplePe: 28.9,
    sampleRoePct: 31.8,
    sampleDebtToEquity: 0.09,
    sampleDividendYieldPct: 2.05,
    overview:
      'Bengaluru-based global technology consulting and next-generation AI/cloud services firm with strong European and North American enterprise footprints.',
    revenueMix: 'Financial Services (~27%), Retail (~14%), Energy & Utilities (~13%), Manufacturing (~15%)',
    keyIndicators: [
      { label: 'Sample P/E Ratio', value: '28.9x', context: 'Illustrative IT peer range', isSample: true },
      { label: 'Sample ROE', value: '31.8%', context: 'High free-cash conversion', isSample: true },
      { label: 'Sample Debt / Equity', value: '0.09x', context: 'Net cash balance sheet', isSample: true },
      { label: 'Sample Beta (vs Nifty)', value: '0.89', context: 'Moderate export sensitivity', isSample: true },
    ],
    priceSeries: {
      '1M': buildSeries(1855, 1924.6, 8, LABELS_1M, 26, 1190, 13),
      '6M': buildSeries(1680, 1924.6, 6, LABELS_6M, 58, 1240, 14),
      '1Y': buildSeries(1490, 1924.6, 8, LABELS_1Y, 75, 1210, 15),
      '3Y': buildSeries(1380, 1924.6, 6, LABELS_3Y, 130, 1150, 16),
    },
  },
  {
    ticker: 'ICICIBANK',
    name: 'ICICI Bank Ltd.',
    sector: 'Banking & Financial Services',
    exchange: 'NSE/BSE',
    samplePriceInr: 1298.3,
    sampleChangePct: 0.52,
    marketCapTier: 'Large Cap',
    beta: 0.98,
    samplePe: 18.8,
    sampleRoePct: 18.5,
    sampleDebtToEquity: 0.95,
    sampleDividendYieldPct: 0.77,
    overview:
      'Leading private-sector universal bank in India known for retail granular deposit growth, digital banking platforms (iMobile), and diversified SME lending.',
    revenueMix: 'Retail Banking (~53%), Corporate & SME (~28%), Treasury & Subsidiaries (~19%)',
    keyIndicators: [
      { label: 'Sample P/E Ratio', value: '18.8x', context: 'Illustrative bank earnings ratio', isSample: true },
      { label: 'Sample ROE', value: '18.5%', context: 'Consistent RoA/RoE trajectory', isSample: true },
      { label: 'Sample P/B (Est.)', value: '3.1x', context: 'Premium private franchise multiple', isSample: true },
      { label: 'Sample Beta (vs Nifty)', value: '0.98', context: 'Close to market beta', isSample: true },
    ],
    priceSeries: {
      '1M': buildSeries(1272, 1298.3, 8, LABELS_1M, 17, 1580, 17),
      '6M': buildSeries(1190, 1298.3, 6, LABELS_6M, 35, 1620, 18),
      '1Y': buildSeries(1040, 1298.3, 8, LABELS_1Y, 44, 1590, 19),
      '3Y': buildSeries(880, 1298.3, 6, LABELS_3Y, 70, 1480, 20),
    },
  },
  {
    ticker: 'BHARTIARTL',
    name: 'Bharti Airtel Ltd.',
    sector: 'Telecommunications',
    exchange: 'NSE/BSE',
    samplePriceInr: 1628.5,
    sampleChangePct: 1.45,
    marketCapTier: 'Large Cap',
    beta: 0.86,
    samplePe: 52.4,
    sampleRoePct: 14.9,
    sampleDebtToEquity: 1.48,
    sampleDividendYieldPct: 0.49,
    overview:
      'Integrated telecommunications operator across India and Africa offering 5G mobile, fiber broadband, enterprise connectivity, and digital payments services.',
    revenueMix: 'India Mobile (~58%), Airtel Africa (~24%), Enterprise & Home Broadband (~18%)',
    keyIndicators: [
      { label: 'Sample P/E Ratio', value: '52.4x', context: 'Reflects ARPU expansion phase', isSample: true },
      { label: 'Sample ROE', value: '14.9%', context: 'Improving operating leverage', isSample: true },
      { label: 'Sample Debt / Equity', value: '1.48x', context: 'Spectrum & 5G tower obligations', isSample: true },
      { label: 'Sample Beta (vs Nifty)', value: '0.86', context: 'Recurring subscription cashflow', isSample: true },
    ],
    priceSeries: {
      '1M': buildSeries(1582, 1628.5, 8, LABELS_1M, 24, 1320, 21),
      '6M': buildSeries(1440, 1628.5, 6, LABELS_6M, 45, 1390, 22),
      '1Y': buildSeries(1120, 1628.5, 8, LABELS_1Y, 62, 1350, 23),
      '3Y': buildSeries(780, 1628.5, 6, LABELS_3Y, 95, 1280, 24),
    },
  },
  {
    ticker: 'ITC',
    name: 'ITC Ltd.',
    sector: 'Consumer Staples & FMCG',
    exchange: 'NSE/BSE',
    samplePriceInr: 478.2,
    sampleChangePct: -0.18,
    marketCapTier: 'Large Cap',
    beta: 0.62,
    samplePe: 28.6,
    sampleRoePct: 28.4,
    sampleDebtToEquity: 0.01,
    sampleDividendYieldPct: 2.88,
    overview:
      'Diversified Indian conglomerate with strong cash generation in FMCG staples, cigarettes, paperboards, packaging, and agri-business.',
    revenueMix: 'FMCG Cigarettes (~43%), FMCG Others (~28%), Agri Business (~17%), Paperboards (~12%)',
    keyIndicators: [
      { label: 'Sample P/E Ratio', value: '28.6x', context: 'Defensive FMCG valuation', isSample: true },
      { label: 'Sample ROE', value: '28.4%', context: 'Strong return on net worth', isSample: true },
      { label: 'Sample Dividend Yield', value: '2.88%', context: 'High cash payout profile', isSample: true },
      { label: 'Sample Beta (vs Nifty)', value: '0.62', context: 'Defensive low-beta profile', isSample: true },
    ],
    priceSeries: {
      '1M': buildSeries(474, 478.2, 8, LABELS_1M, 6, 890, 25),
      '6M': buildSeries(452, 478.2, 6, LABELS_6M, 14, 920, 26),
      '1Y': buildSeries(438, 478.2, 8, LABELS_1Y, 18, 940, 27),
      '3Y': buildSeries(345, 478.2, 6, LABELS_3Y, 26, 880, 28),
    },
  },
  {
    ticker: 'TATAMOTORS',
    name: 'Tata Motors Ltd.',
    sector: 'Automobiles & EV',
    exchange: 'NSE/BSE',
    samplePriceInr: 794.5,
    sampleChangePct: -1.14,
    marketCapTier: 'Large Cap',
    beta: 1.38,
    samplePe: 11.4,
    sampleRoePct: 24.1,
    sampleDebtToEquity: 0.88,
    sampleDividendYieldPct: 0.75,
    overview:
      'Global automotive manufacturer spanning commercial vehicles, Indian passenger & electric vehicles (Tata EV), and luxury division Jaguar Land Rover (JLR).',
    revenueMix: 'Jaguar Land Rover (~68%), Commercial Vehicles (~18%), India PV & EV (~14%)',
    keyIndicators: [
      { label: 'Sample P/E Ratio', value: '11.4x', context: 'Cyclical auto sector multiple', isSample: true },
      { label: 'Sample ROE', value: '24.1%', context: 'Supported by JLR margin recovery', isSample: true },
      { label: 'Sample Debt / Equity', value: '0.88x', context: 'Ongoing deleveraging focus', isSample: true },
      { label: 'Sample Beta (vs Nifty)', value: '1.38', context: 'Higher cyclical volatility', isSample: true },
    ],
    priceSeries: {
      '1M': buildSeries(818, 794.5, 8, LABELS_1M, 16, 1420, 29),
      '6M': buildSeries(990, 794.5, 6, LABELS_6M, 42, 1560, 30),
      '1Y': buildSeries(760, 794.5, 8, LABELS_1Y, 85, 1490, 31),
      '3Y': buildSeries(450, 794.5, 6, LABELS_3Y, 110, 1380, 32),
    },
  },
  {
    ticker: 'SUNPHARMA',
    name: 'Sun Pharmaceutical Industries Ltd.',
    sector: 'Pharmaceuticals & Healthcare',
    exchange: 'NSE/BSE',
    samplePriceInr: 1812.0,
    sampleChangePct: 0.41,
    marketCapTier: 'Large Cap',
    beta: 0.68,
    samplePe: 41.2,
    sampleRoePct: 16.8,
    sampleDebtToEquity: 0.05,
    sampleDividendYieldPct: 0.74,
    overview:
      'India’s largest pharmaceutical company with a growing global specialty portfolio alongside domestic branded formulations and APIs.',
    revenueMix: 'India Formulations (~32%), US Specialty & Generics (~31%), Emerging & RoW (~37%)',
    keyIndicators: [
      { label: 'Sample P/E Ratio', value: '41.2x', context: 'Specialty pharma growth multiple', isSample: true },
      { label: 'Sample ROE', value: '16.8%', context: 'R&D-backed specialty margins', isSample: true },
      { label: 'Sample Debt / Equity', value: '0.05x', context: 'Strong net cash balance sheet', isSample: true },
      { label: 'Sample Beta (vs Nifty)', value: '0.68', context: 'Healthcare defensive cushion', isSample: true },
    ],
    priceSeries: {
      '1M': buildSeries(1785, 1812.0, 8, LABELS_1M, 22, 640, 33),
      '6M': buildSeries(1610, 1812.0, 6, LABELS_6M, 44, 680, 34),
      '1Y': buildSeries(1340, 1812.0, 8, LABELS_1Y, 58, 660, 35),
      '3Y': buildSeries(980, 1812.0, 6, LABELS_3Y, 80, 610, 36),
    },
  },
  {
    ticker: 'LT',
    name: 'Larsen & Toubro Ltd.',
    sector: 'Infrastructure & Engineering',
    exchange: 'NSE/BSE',
    samplePriceInr: 3648.9,
    sampleChangePct: 0.96,
    marketCapTier: 'Large Cap',
    beta: 1.14,
    samplePe: 37.5,
    sampleRoePct: 15.2,
    sampleDebtToEquity: 1.29,
    sampleDividendYieldPct: 0.77,
    overview:
      'Premier Indian EPC engineering, infrastructure, defense manufacturing, and technology services group riding domestic and Middle East capex cycles.',
    revenueMix: 'Infrastructure Projects (~49%), IT & Technology Services (~21%), Energy & Hi-Tech (~30%)',
    keyIndicators: [
      { label: 'Sample P/E Ratio', value: '37.5x', context: 'Order-book visibility premium', isSample: true },
      { label: 'Sample ROE', value: '15.2%', context: 'Working-capital intensity sensitive', isSample: true },
      { label: 'Sample Debt / Equity', value: '1.29x', context: 'Includes financial services arm', isSample: true },
      { label: 'Sample Beta (vs Nifty)', value: '1.14', context: 'Capex cycle sensitivity', isSample: true },
    ],
    priceSeries: {
      '1M': buildSeries(3540, 3648.9, 8, LABELS_1M, 45, 810, 37),
      '6M': buildSeries(3480, 3648.9, 6, LABELS_6M, 95, 850, 38),
      '1Y': buildSeries(3210, 3648.9, 8, LABELS_1Y, 125, 830, 39),
      '3Y': buildSeries(2180, 3648.9, 6, LABELS_3Y, 170, 790, 40),
    },
  },
];

export const DEFAULT_SIMULATED_PORTFOLIO = [
  {
    id: 'sim-tcs',
    ticker: 'TCS',
    companyName: 'Tata Consultancy Services Ltd.',
    sector: 'Information Technology',
    shares: 12,
    avgPriceInr: 4185.4,
    beta: 0.78,
  },
  {
    id: 'sim-hdfcbank',
    ticker: 'HDFCBANK',
    companyName: 'HDFC Bank Ltd.',
    sector: 'Banking & Financial Services',
    shares: 25,
    avgPriceInr: 1742.1,
    beta: 0.94,
  },
  {
    id: 'sim-reliance',
    ticker: 'RELIANCE',
    companyName: 'Reliance Industries Ltd.',
    sector: 'Energy, Telecom & Retail',
    shares: 30,
    avgPriceInr: 1312.75,
    beta: 1.09,
  },
  {
    id: 'sim-itc',
    ticker: 'ITC',
    companyName: 'ITC Ltd.',
    sector: 'Consumer Staples & FMCG',
    shares: 70,
    avgPriceInr: 478.2,
    beta: 0.62,
  },
];
