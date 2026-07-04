import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  IconButton,
  CircularProgress,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import { fetchWebhooks, createWebhook, deleteWebhook } from '../store/slices/webhooksSlice';
import { RootState, AppDispatch } from '../store';

export default function Webhooks() {
  const dispatch = useDispatch<AppDispatch>();
  const { items: webhooks, loading } = useSelector((state: RootState) => state.webhooks);
  const [open, setOpen] = useState(false);
  const [targetUrl, setTargetUrl] = useState('');
  const [severityMin, setSeverityMin] = useState('');
  const [ecosystem, setEcosystem] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    dispatch(fetchWebhooks());
  }, [dispatch]);

  const handleCreate = async () => {
    if (!targetUrl) return;

    setCreating(true);
    const filters: Record<string, unknown> = {};
    if (severityMin) {
      filters.severityMin = parseFloat(severityMin);
    }
    if (ecosystem) {
      filters.ecosystems = [ecosystem];
    }

    await dispatch(createWebhook({ targetUrl, filters }));
    setCreating(false);
    setOpen(false);
    setTargetUrl('');
    setSeverityMin('');
    setEcosystem('');
  };

  const handleDelete = async (id: string) => {
    await dispatch(deleteWebhook(id));
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" sx={{ fontWeight: 'bold' }}>
          Webhooks
        </Typography>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => setOpen(true)}>
          Create Webhook
        </Button>
      </Box>

      <Card>
        <TableContainer>
          {loading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
              <CircularProgress />
            </Box>
          ) : (
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Target URL</TableCell>
                  <TableCell>Filters</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Created</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {webhooks.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} sx={{ textAlign: 'center', py: 4 }}>
                      <Typography variant="body2" color="text.secondary">
                        No webhooks configured. Create one to receive vulnerability alerts.
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  webhooks.map((webhook) => (
                    <TableRow key={webhook.id}>
                      <TableCell>
                        <Typography variant="body2" sx={{ fontFamily: 'monospace', fontSize: '0.8rem' }}>
                          {webhook.targetUrl}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                          {webhook.filters.severityMin && (
                            <Chip label={`Min: ${webhook.filters.severityMin}`} size="small" />
                          )}
                          {webhook.filters.ecosystems?.map((e) => (
                            <Chip key={e} label={e} size="small" variant="outlined" />
                          ))}
                          {!webhook.filters.severityMin && !webhook.filters.ecosystems?.length && (
                            <Typography variant="caption" color="text.secondary">
                              All vulnerabilities
                            </Typography>
                          )}
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={webhook.isActive ? 'Active' : 'Inactive'}
                          size="small"
                          color={webhook.isActive ? 'success' : 'default'}
                        />
                      </TableCell>
                      <TableCell>
                        <Typography variant="caption">
                          {new Date(webhook.createdAt).toLocaleDateString()}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">
                        <IconButton size="small" onClick={() => handleDelete(webhook.id)}>
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </TableContainer>
      </Card>

      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Create Webhook Subscription</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
            <TextField
              label="Target URL"
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              placeholder="https://hooks.example.com/vuln-alert"
              fullWidth
              required
              helperText="Must be HTTPS"
            />

            <FormControl fullWidth>
              <InputLabel>Minimum Severity</InputLabel>
              <Select
                value={severityMin}
                label="Minimum Severity"
                onChange={(e) => setSeverityMin(e.target.value)}
              >
                <MenuItem value="">Any severity</MenuItem>
                <MenuItem value="5">Medium (5.0+)</MenuItem>
                <MenuItem value="7">High (7.0+)</MenuItem>
                <MenuItem value="9">Critical (9.0+)</MenuItem>
              </Select>
            </FormControl>

            <FormControl fullWidth>
              <InputLabel>Ecosystem</InputLabel>
              <Select
                value={ecosystem}
                label="Ecosystem"
                onChange={(e) => setEcosystem(e.target.value)}
              >
                <MenuItem value="">All ecosystems</MenuItem>
                <MenuItem value="npm">npm</MenuItem>
                <MenuItem value="pypi">PyPI</MenuItem>
                <MenuItem value="github">GitHub</MenuItem>
                <MenuItem value="nvd">NVD</MenuItem>
              </Select>
            </FormControl>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={handleCreate} disabled={creating || !targetUrl}>
            {creating ? <CircularProgress size={20} /> : 'Create'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
