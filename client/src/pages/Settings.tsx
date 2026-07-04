import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  Box,
  Card,
  CardContent,
  Typography,
  TextField,
  Button,
  CircularProgress,
  Alert,
  List,
  ListItem,
  ListItemText,
  IconButton,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
} from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DeleteIcon from '@mui/icons-material/Delete';
import { createApiKey, deleteApiKey, logout } from '../store/slices/authSlice';
import { RootState, AppDispatch } from '../store';

export default function Settings() {
  const dispatch = useDispatch<AppDispatch>();
  const { apiKey, apiKeyInfo, loading, error } = useSelector((state: RootState) => state.auth);
  const [label, setLabel] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [newKey, setNewKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleCreate = async () => {
    if (!label.trim()) return;
    const result = await dispatch(createApiKey(label));
    if (createApiKey.fulfilled.match(result)) {
      setNewKey(result.payload.key);
      setLabel('');
    }
  };

  const handleCopy = () => {
    if (newKey) {
      navigator.clipboard.writeText(newKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDelete = async (id: string) => {
    await dispatch(deleteApiKey(id));
  };

  const handleLogout = () => {
    dispatch(logout());
  };

  return (
    <Box>
      <Typography variant="h4" sx={{ mb: 3, fontWeight: 'bold' }}>
        Settings
      </Typography>

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        <Card>
          <CardContent>
            <Typography variant="h6" sx={{ mb: 2 }}>
              API Key Management
            </Typography>

            {error && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {error}
              </Alert>
            )}

            {newKey && (
              <Alert severity="success" sx={{ mb: 2 }}>
                <Typography variant="body2" sx={{ mb: 1 }}>
                  New API key created. Copy it now - you won't be able to see it again!
                </Typography>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <TextField
                    size="small"
                    value={newKey}
                    readOnly
                    sx={{ flexGrow: 1 }}
                    InputProps={{
                      readOnly: true,
                    }}
                  />
                  <Button startIcon={<ContentCopyIcon />} onClick={handleCopy} variant="outlined">
                    {copied ? 'Copied!' : 'Copy'}
                  </Button>
                </Box>
              </Alert>
            )}

            <Box sx={{ display: 'flex', gap: 2, mb: 3 }}>
              <TextField
                size="small"
                label="Key Label"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g., Production API Key"
                sx={{ flexGrow: 1 }}
              />
              <Button
                variant="contained"
                onClick={handleCreate}
                disabled={loading || !label.trim()}
              >
                {loading ? <CircularProgress size={20} /> : 'Generate New Key'}
              </Button>
            </Box>

            <Typography variant="subtitle2" sx={{ mb: 1 }}>
              Current API Key
            </Typography>
            {apiKey ? (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Chip
                  label={apiKeyInfo?.label || 'Unnamed Key'}
                  size="small"
                  sx={{ mr: 1 }}
                />
                <Typography variant="body2" color="text.secondary" sx={{ fontFamily: 'monospace' }}>
                  {showKey ? apiKey : `${apiKey.substring(0, 8)}...${apiKey.substring(apiKey.length - 4)}`}
                </Typography>
                <Button size="small" onClick={() => setShowKey(!showKey)}>
                  {showKey ? 'Hide' : 'Show'}
                </Button>
              </Box>
            ) : (
              <Typography variant="body2" color="text.secondary">
                No API key configured
              </Typography>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <Typography variant="h6" sx={{ mb: 2 }}>
              Quick Reference
            </Typography>
            <Typography variant="body2" sx={{ mb: 2 }}>
              Use your API key in requests by including it in the X-API-Key header:
            </Typography>
            <Box
              sx={{
                backgroundColor: 'background.default',
                p: 2,
                borderRadius: 1,
                fontFamily: 'monospace',
                fontSize: '0.875rem',
              }}
            >
              curl -H "X-API-Key: your_api_key_here" https://api.vulnmosaic.io/v1/vulnerabilities
            </Box>
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <Typography variant="h6" sx={{ mb: 2 }}>
              API Endpoints
            </Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              {[
                { method: 'GET', path: '/v1/vulnerabilities', desc: 'List vulnerabilities' },
                { method: 'GET', path: '/v1/vulnerabilities/:id', desc: 'Get vulnerability by ID' },
                { method: 'GET', path: '/v1/vulnerabilities/cve/:cveId', desc: 'Get vulnerability by CVE' },
                { method: 'POST', path: '/v1/vulnerabilities/search', desc: 'Search vulnerabilities' },
                { method: 'GET', path: '/v1/repositories', desc: 'List repositories' },
                { method: 'GET', path: '/v1/repositories/:name', desc: 'Get repository details' },
                { method: 'GET', path: '/v1/analytics/trends', desc: 'Get vulnerability trends' },
                { method: 'GET', path: '/v1/analytics/risk-summary', desc: 'Get risk summary' },
                { method: 'GET', path: '/v1/predict/vulnerability/:id', desc: 'Get risk prediction' },
                { method: 'GET', path: '/v1/predict/trending', desc: 'Get trending vulnerabilities' },
              ].map((endpoint) => (
                <Box
                  key={endpoint.path}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 2,
                    p: 1,
                    backgroundColor: 'background.default',
                    borderRadius: 1,
                  }}
                >
                  <Chip
                    label={endpoint.method}
                    size="small"
                    color={endpoint.method === 'GET' ? 'primary' : 'secondary'}
                    sx={{ minWidth: 60 }}
                  />
                  <Typography variant="body2" sx={{ fontFamily: 'monospace', flexGrow: 1 }}>
                    {endpoint.path}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {endpoint.desc}
                  </Typography>
                </Box>
              ))}
            </Box>
          </CardContent>
        </Card>
      </Box>
    </Box>
  );
}
