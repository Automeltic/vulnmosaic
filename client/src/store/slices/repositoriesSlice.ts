import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { repositoriesApi, Repository } from '../../api/client';

interface RepositoriesState {
  items: Repository[];
  selectedItem: Repository | null;
  vulnCount: Record<string, number>;
  loading: boolean;
  error: string | null;
  pagination: {
    page: number;
    perPage: number;
    total: number;
  };
}

const initialState: RepositoriesState = {
  items: [],
  selectedItem: null,
  vulnCount: {},
  loading: false,
  error: null,
  pagination: {
    page: 1,
    perPage: 20,
    total: 0,
  },
};

export const fetchRepositories = createAsyncThunk(
  'repositories/fetchRepositories',
  async (params: Record<string, unknown> = {}, { rejectWithValue }) => {
    try {
      const response = await repositoriesApi.list(params);
      return response.data;
    } catch (error: unknown) {
      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('Failed to fetch repositories');
    }
  }
);

export const fetchRepositoryByName = createAsyncThunk(
  'repositories/fetchRepositoryByName',
  async (name: string, { rejectWithValue }) => {
    try {
      const response = await repositoriesApi.getByName(name);
      return response.data;
    } catch (error: unknown) {
      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('Failed to fetch repository');
    }
  }
);

const repositoriesSlice = createSlice({
  name: 'repositories',
  initialState,
  reducers: {
    setSelectedItem: (state, action: PayloadAction<Repository | null>) => {
      state.selectedItem = action.payload;
    },
    setPage: (state, action: PayloadAction<number>) => {
      state.pagination.page = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchRepositories.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchRepositories.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload.data;
        state.pagination = action.payload.meta;
      })
      .addCase(fetchRepositories.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      .addCase(fetchRepositoryByName.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchRepositoryByName.fulfilled, (state, action) => {
        state.loading = false;
        state.selectedItem = action.payload;
        state.vulnCount = (action.payload as any).vulnerabilityCount || {};
      })
      .addCase(fetchRepositoryByName.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      });
  },
});

export const { setSelectedItem, setPage } = repositoriesSlice.actions;
export default repositoriesSlice.reducer;
