import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { webhooksApi, WebhookSubscription } from '../../api/client';

interface WebhooksState {
  items: WebhookSubscription[];
  loading: boolean;
  error: string | null;
}

const initialState: WebhooksState = {
  items: [],
  loading: false,
  error: null,
};

export const fetchWebhooks = createAsyncThunk(
  'webhooks/fetchWebhooks',
  async (_, { rejectWithValue }) => {
    try {
      const response = await webhooksApi.list();
      return response.data;
    } catch (error: unknown) {
      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('Failed to fetch webhooks');
    }
  }
);

export const createWebhook = createAsyncThunk(
  'webhooks/createWebhook',
  async (data: { targetUrl: string; filters?: Record<string, unknown> }, { rejectWithValue }) => {
    try {
      const response = await webhooksApi.create(data);
      return response.data;
    } catch (error: unknown) {
      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('Failed to create webhook');
    }
  }
);

export const updateWebhook = createAsyncThunk(
  'webhooks/updateWebhook',
  async ({ id, data }: { id: string; data: Partial<WebhookSubscription> }, { rejectWithValue }) => {
    try {
      const response = await webhooksApi.update(id, data);
      return response.data;
    } catch (error: unknown) {
      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('Failed to update webhook');
    }
  }
);

export const deleteWebhook = createAsyncThunk(
  'webhooks/deleteWebhook',
  async (id: string, { rejectWithValue }) => {
    try {
      await webhooksApi.delete(id);
      return id;
    } catch (error: unknown) {
      if (error instanceof Error) {
        return rejectWithValue(error.message);
      }
      return rejectWithValue('Failed to delete webhook');
    }
  }
);

const webhooksSlice = createSlice({
  name: 'webhooks',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchWebhooks.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchWebhooks.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload;
      })
      .addCase(fetchWebhooks.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      .addCase(createWebhook.fulfilled, (state, action) => {
        state.items.push(action.payload);
      })
      .addCase(updateWebhook.fulfilled, (state, action) => {
        const index = state.items.findIndex((item) => item.id === action.payload.id);
        if (index !== -1) {
          state.items[index] = action.payload;
        }
      })
      .addCase(deleteWebhook.fulfilled, (state, action) => {
        state.items = state.items.filter((item) => item.id !== action.payload);
      });
  },
});

export default webhooksSlice.reducer;
