import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
  Chip,
  TextField,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  InputAdornment,
  CircularProgress,
  Button,
  Grid,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { fetchVulnerabilities, setFilters, setPage, setPerPage } from '../store/slices/vulnerabilitiesSlice';
import { RootState, AppDispatch } from '../store';

export default function Vulnerabilities() {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const { items, loading, filters, pagination } = useSelector((state: RootState) => state.vulnerabilities);
  const [search, setSearch] = useState(filters.q || '');
  const [source, setSource] = useState(filters.source || '');
  const [status, setStatus] = useState(filters.status || '');

  useEffect(() => {
    dispatch(fetchVulnerabilities({ ...filters, page: pagination.page, perPage: pagination.perPage }));
  }, [dispatch, filters, pagination.page, pagination.perPage]);

  const handleSearch = () => {
    dispatch(setFilters({ ...filters, q: search, source, status }));
    dispatch(setPage(1));
  };

  const handleChangePage = (_: unknown, newPage: number) => {
    dispatch(setPage(newPage + 1));
  };

  const handleChangeRowsPerPage = (event: React.ChangeEvent<HTMLInputElement>) => {
    dispatch(setPerPage(parseInt(event.target.value, 10)));
    dispatch(setPage(1));
  };

  const getSeverityColor = (score: number) => {
    if (score >= 9) return 'error';
    if (score >= 7) return 'warning';
    if (score >= 4) return 'info';
    return 'success';
  };

  const getSeverityLabel = (score: number) => {
    if (score >= 9) return 'Critical';
    if (score >= 7) return 'High';
    if (score >= 4) return 'Medium';
    return 'Low';
  };

  return (
    <Box>
      <Typography variant="h4" sx={{ mb: 3, fontWeight: 'bold' }}>
        Vulnerabilities
      </Typography>

      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
            <TextField
              size="small"
              placeholder="Search vulnerabilities..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon />
                  </InputAdornment>
                ),
              }}
              sx={{ minWidth: 300 }}
            />

            <FormControl size="small" sx={{ minWidth: 150 }}>
              <InputLabel>Source</InputLabel>
              <Select value={source} label="Source" onChange={(e) => setSource(e.target.value)}>
                <MenuItem value="">All</MenuItem>
                <MenuItem value="npm">npm</MenuItem>
                <MenuItem value="pypi">PyPI</MenuItem>
                <MenuItem value="github">GitHub</MenuItem>
                <MenuItem value="nvd">NVD</MenuItem>
              </Select>
            </FormControl>

            <FormControl size="small" sx={{ minWidth: 150 }}>
              <InputLabel>Status</InputLabel>
              <Select value={status} label="Status" onChange={(e) => setStatus(e.target.value)}>
                <MenuItem value="">All</MenuItem>
                <MenuItem value="active">Active</MenuItem>
                <MenuItem value="resolved">Resolved</MenuItem>
                <MenuItem value="disputed">Disputed</MenuItem>
              </Select>
            </FormControl>

            <Button variant="contained" onClick={handleSearch}>
              Search
            </Button>
          </Box>
        </CardContent>
      </Card>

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
                  <TableCell>Title</TableCell>
                  <TableCell>ID</TableCell>
                  <TableCell>Source</TableCell>
                  <TableCell>Severity</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Published</TableCell>
                  <TableCell>Risk Score</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {items.map((vuln) => (
                  <TableRow
                    key={vuln.id}
                    hover
                    onClick={() => navigate(`/vulnerabilities/${vuln.id}`)}
                    sx={{ cursor: 'pointer' }}
                  >
                    <TableCell>
                      <Typography variant="body2" sx={{ fontWeight: 500 }}>
                        {vuln.title.length > 80 ? `${vuln.title.substring(0, 80)}...` : vuln.title}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="caption" color="text.secondary">
                        {vuln.cveId || vuln.externalId}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Chip label={vuln.source} size="small" />
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={`${getSeverityLabel(vuln.severityNormalized)} (${vuln.severityNormalized.toFixed(1)})`}
                        size="small"
                        color={getSeverityColor(vuln.severityNormalized) as any}
                      />
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={vuln.status}
                        size="small"
                        color={vuln.status === 'active' ? 'primary' : vuln.status === 'resolved' ? 'success' : 'default'}
                      />
                    </TableCell>
                    <TableCell>
                      <Typography variant="caption">
                        {new Date(vuln.publishedAt).toLocaleDateString()}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      {vuln.riskScore !== null ? (
                        <Chip
                          label={vuln.riskScore.toFixed(2)}
                          size="small"
                          color={getSeverityColor(vuln.riskScore) as any}
                        />
                      ) : (
                        <Typography variant="caption" color="text.secondary">
                          N/A
                        </Typography>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </TableContainer>
        <TablePagination
          component="div"
          count={pagination.total}
          page={pagination.page - 1}
          rowsPerPage={pagination.perPage}
          onPageChange={handleChangePage}
          onRowsPerPageChange={handleChangeRowsPerPage}
          rowsPerPageOptions={[10, 20, 50, 100]}
        />
      </Card>
    </Box>
  );
}
