import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import {
  PortfolioMetrics,
  CardPerformance,
  Card,
  PaginatedResponse,
} from '../../types/common';
import { PortfolioCalculationEngine } from '../../services/portfolio/calculationEngine';

interface PortfolioState {
  metrics: PortfolioMetrics | null;
  topPerformers: CardPerformance[];
  topLosers: CardPerformance[];
  diversificationAnalysis: {
    byManufacturer: { [key: string]: { value: number; count: number; percent: number } };
    byYear: { [key: string]: { value: number; count: number; percent: number } };
    byGrade: { [key: string]: { value: number; count: number; percent: number } };
  } | null;
  projections: {
    conservative: number;
    baseCase: number;
    optimistic: number;
  } | null;
  recommendations: Array<{
    type: string;
    priority: 'HIGH' | 'MEDIUM' | 'LOW';
    action: string;
    expectedImpact: string;
  }>;
  timeframePerformance: { [key: string]: number };
  benchmarkComparison: Array<{
    index: string;
    performance: number;
    outperformance: number;
  }>;
  isLoading: boolean;
  error: string | null;
  lastUpdated: Date | null;
}

const initialState: PortfolioState = {
  metrics: null,
  topPerformers: [],
  topLosers: [],
  diversificationAnalysis: null,
  projections: null,
  recommendations: [],
  timeframePerformance: {},
  benchmarkComparison: [],
  isLoading: false,
  error: null,
  lastUpdated: null,
};

// Async thunks
export const calculatePortfolioMetrics = createAsyncThunk(
  'portfolio/calculateMetrics',
  async ({ cards, targetAllocation }: { cards: Card[]; targetAllocation?: any }, { rejectWithValue }) => {
    try {
      const metrics = PortfolioCalculationEngine.calculateMetrics({
        cards,
        targetAllocation,
      });

      const diversificationAnalysis = {
        byManufacturer: PortfolioCalculationEngine.analyzeByManufacturer(cards),
        byYear: PortfolioCalculationEngine.analyzeByYear(cards),
        byGrade: PortfolioCalculationEngine.analyzeByGrade(cards),
      };

      const topPerformers = PortfolioCalculationEngine.identifyTopPerformers(cards, {});
      const topLosers = PortfolioCalculationEngine.identifyTopPerformers(cards, {})
        .sort((a, b) => a.roi - b.roi)
        .slice(0, 10);

      const projections = PortfolioCalculationEngine.projectFutureValue(
        metrics.currentValue || 0,
        metrics.roi || 0,
        12
      );

      return {
        metrics,
        diversificationAnalysis,
        topPerformers,
        topLosers,
        projections,
      };
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const fetchPortfolioMetrics = createAsyncThunk(
  'portfolio/fetchMetrics',
  async (_, { rejectWithValue }) => {
    try {
      // This would call backend API
      // For now, return empty state
      return {};
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const generateRecommendations = createAsyncThunk(
  'portfolio/generateRecommendations',
  async ({ cards, targetAllocation }: { cards: Card[]; targetAllocation: any }, { rejectWithValue }) => {
    try {
      const diversificationRecs = PortfolioCalculationEngine.generateDiversificationRecommendations(
        cards,
        targetAllocation
      );

      const recommendations = diversificationRecs.map((rec) => ({
        type: 'REBALANCE',
        priority: 'HIGH' as const,
        action: `${rec.action} in ${rec.category}`,
        expectedImpact: 'Improved diversification and reduced risk',
      }));

      // Add other recommendation types
      // - Grading opportunities
      // - Sell recommendations
      // - Buy opportunities
      // - Market timing

      return recommendations;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

// Slice
const portfolioSlice = createSlice({
  name: 'portfolio',
  initialState,
  reducers: {
    clearMetrics: (state) => {
      state.metrics = null;
      state.error = null;
    },
    setTimeframePerformance: (state, action: PayloadAction<{ [key: string]: number }>) => {
      state.timeframePerformance = action.payload;
    },
    setBenchmarkComparison: (
      state,
      action: PayloadAction<
        Array<{
          index: string;
          performance: number;
          outperformance: number;
        }>
      >
    ) => {
      state.benchmarkComparison = action.payload;
    },
  },
  extraReducers: (builder) => {
    // Calculate Metrics
    builder
      .addCase(calculatePortfolioMetrics.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(calculatePortfolioMetrics.fulfilled, (state, action) => {
        state.isLoading = false;
        state.metrics = action.payload.metrics as any;
        state.diversificationAnalysis = action.payload.diversificationAnalysis;
        state.topPerformers = action.payload.topPerformers;
        state.topLosers = action.payload.topLosers;
        state.projections = action.payload.projections;
        state.lastUpdated = new Date();
      })
      .addCase(calculatePortfolioMetrics.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    // Fetch Metrics
    builder
      .addCase(fetchPortfolioMetrics.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchPortfolioMetrics.fulfilled, (state) => {
        state.isLoading = false;
      })
      .addCase(fetchPortfolioMetrics.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    // Generate Recommendations
    builder
      .addCase(generateRecommendations.pending, (state) => {
        state.isLoading = true;
      })
      .addCase(generateRecommendations.fulfilled, (state, action) => {
        state.isLoading = false;
        state.recommendations = action.payload;
      })
      .addCase(generateRecommendations.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });
  },
});

export const { clearMetrics, setTimeframePerformance, setBenchmarkComparison } = portfolioSlice.actions;
export default portfolioSlice.reducer;
