import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { vulnerabilitiesApi, Vulnerability } from '../../api/client';

interface VulnerabilitiesState {
  items: Vulnerability[];
  selectedItem: Vulnerability | null;
  loading: boolean;
  error: string | null;
  filters: {
    source?: string;
    severityMin?: number;
    severityMax?: number;
    status?: string;
    q?: string;
    ecosystem?: string;
    package?: string;
    repo?: string;
    sort?: string;
    order?: string;
  };
  pagination: {
    page: number;
    perPage: number;
    total: number;
    totalPages: number;
  };
}

const initialState: VulnerabilitiesState = {
  items: [],
  selectedItem: null,
  loading: false,
  error: null,
  filters: {},
  pagination: {
    page: 1,
    perPage: 20,
    total: 0,
    totalPages: 0,
  },
};

export const fetchVulnerabilities = createAsyncThunk(
  'vulnerabilities/fetchVulnerabilities',
  async (params?: Record<string, unknown>, { rejectWithValue }) => {
    try {
      const response = await vulnerabilitiesApi.list(params);
      return response.data;
    } catch (error: unknown) {
      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('Failed to fetch vulnerabilities');
    }
  }
);

export const fetchVulnerabilityById = createAsyncThunk(
  'vulnerabilities/fetchVulnerabilityById',
  async (id: string, { rejectWithValue }) => {
    try {
      const response = await vulnerabilitiesApi.getById(id);
      return response.data;
    } catch (error: unknown) {
      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('Failed to fetch vulnerability');
    }
  }
);

export const searchVulnerabilities = createAsyncThunk(
  'vulnerabilities/searchVulnerabilities',
  async (body: Record<string, unknown>, { rejectWithValue }) => {
    try {
      const response = await vulnerabilitiesApi.search(body);
      return response.data;
    } catch (error: unknown) {
      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('Failed to search vulnerabilities');
    }
  }
);

const vulnerabilitiesSlice = createSlice({
  name: 'vulnerabilities',
  initialState,
  reducers: {
    setFilters: (state, action: PayloadAction<VulnerabilitiesState['filters']>) => {
      state.filters = action.payload;
    },
    clearFilters: (state) => {
      state.filters = {};
    },
    setSelectedItem: (state, action: PayloadAction<Vulnerability | null>) => {
      state.selectedItem = action.payload;
    },
    setPage: (state, action: PayloadAction<number>) => {
      state.pagination.page = action.payload;
    },
    setPerPage: (state, action: PayloadAction<number>) => {
      state.pagination.perPage = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchVulnerabilities.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchVulnerabilities.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload.data;
        state.pagination = action.payload.meta;
      })
      .addCase(fetchVulnerabilities.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      .addCase(fetchVulnerabilityById.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchVulnerabilityById.fulfilled, (state, action) => {
        state.loading = false;
        state.selectedItem = action.payload;
      })
      .addCase(fetchVulnerabilityById.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      .addCase(searchVulnerabilities.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(searchVulnerabilities.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload.data;
        state.pagination = action.payload.meta;
      })
      .addCase(searchVulnerabilities.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      });
  },
});

export const { setFilters, clearFilters, setSelectedItem, setPage, setPerPage } = vulnerabilitiesSlice.actions;
export default vulnerabilitiesSlice.reducer;
