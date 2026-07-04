import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { analyticsApi, TrendData, RiskSummary } from '../../api/client';

interface AnalyticsState {
  trends: TrendData[];
  topAffected: Array<{ repository: string; count: number; critical: number }>;
  riskSummary: RiskSummary | null;
  severityDistribution: Array<{ severity: string; count: number }>;
  ecosystemDistribution: Array<{ ecosystem: string; count: number }>;
  loading: boolean;
  error: string | null;
}

const initialState: AnalyticsState = {
  trends: [],
  topAffected: [],
  riskSummary: null,
  severityDistribution: [],
  ecosystemDistribution: [],
  loading: false,
  error: null,
};

export const fetchTrends = createAsyncThunk(
  'analytics/fetchTrends',
  async (params: { from?: string; to?: string; granularity?: string } = {}, { rejectWithValue }) => {
    try {
      const response = await analyticsApi.getTrends(params);
      return response.data.data;
    } catch (error: unknown) {
      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('Failed to fetch trends');
    }
  }
);

export const fetchTopAffected = createAsyncThunk(
  'analytics/fetchTopAffected',
  async (params: { limit?: number; from?: string; to?: string } = {}, { rejectWithValue }) => {
    try {
      const response = await analyticsApi.getTopAffected(params);
      return response.data.data;
    } catch (error: unknown) {
      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('Failed to fetch top affected');
    }
  }
);

export const fetchRiskSummary = createAsyncThunk(
  'analytics/fetchRiskSummary',
  async (params: { from?: string; to?: string } = {}, { rejectWithValue }) => {
    try {
      const response = await analyticsApi.getRiskSummary(params);
      return response.data;
    } catch (error: unknown) {
      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('Failed to fetch risk summary');
    }
  }
);

export const fetchSeverityDistribution = createAsyncThunk(
  'analytics/fetchSeverityDistribution',
  async (params: { from?: string; to?: string } = {}, { rejectWithValue }) => {
    try {
      const response = await analyticsApi.getSeverityDistribution(params);
      return response.data.data;
    } catch (error: unknown) {
      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('Failed to fetch severity distribution');
    }
  }
);

export const fetchEcosystemDistribution = createAsyncThunk(
  'analytics/fetchEcosystemDistribution',
  async (params: { from?: string; to?: string } = {}, { rejectWithValue }) => {
    try {
      const response = await analyticsApi.getEcosystemDistribution(params);
      return response.data.data;
    } catch (error: unknown) {
      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('Failed to fetch ecosystem distribution');
    }
  }
);

const analyticsSlice = createSlice({
  name: 'analytics',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchTrends.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchTrends.fulfilled, (state, action) => {
        state.loading = false;
        state.trends = action.payload;
      })
      .addCase(fetchTrends.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      .addCase(fetchTopAffected.fulfilled, (state, action) => {
        state.topAffected = action.payload;
      })
      .addCase(fetchRiskSummary.fulfilled, (state, action) => {
        state.riskSummary = action.payload;
      })
      .addCase(fetchSeverityDistribution.fulfilled, (state, action) => {
        state.severityDistribution = action.payload;
      })
      .addCase(fetchEcosystemDistribution.fulfilled, (state, action) => {
        state.ecosystemDistribution = action.payload;
      });
  },
});

export default analyticsSlice.reducer;
