import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Grid, Card, CardContent, Typography, Box, Chip, CircularProgress } from '@mui/material';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from 'recharts';
import { fetchTrends, fetchRiskSummary, fetchSeverityDistribution, fetchEcosystemDistribution } from '../store/slices/analyticsSlice';
import { fetchVulnerabilities } from '../store/slices/vulnerabilitiesSlice';
import { RootState, AppDispatch } from '../store';

export default function Dashboard() {
  const dispatch = useDispatch<AppDispatch>();
  const { trends, riskSummary, severityDistribution, loading: analyticsLoading } = useSelector((state: RootState) => state.analytics);
  const { items: vulns, loading: vulnLoading } = useSelector((state: RootState) => state.vulnerabilities);

  useEffect(() => {
    dispatch(fetchTrends({ granularity: 'day' }));
    dispatch(fetchRiskSummary({}));
    dispatch(fetchSeverityDistribution({}));
    dispatch(fetchEcosystemDistribution({}));
    dispatch(fetchVulnerabilities({ perPage: 5 }));
  }, [dispatch]);

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical': return 'error';
      case 'high': return 'warning';
      case 'medium': return 'info';
      default: return 'success';
    }
  };

  if (analyticsLoading || vulnLoading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 400 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <Typography variant="h4" sx={{ mb: 3, fontWeight: 'bold' }}>
        Dashboard
      </Typography>

      <Grid container spacing={3}>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Typography color="text.secondary" gutterBottom>
                Total Active
              </Typography>
              <Typography variant="h3">{riskSummary?.totalActive || 0}</Typography>
              <Chip label="Vulnerabilities" size="small" sx={{ mt: 1 }} />
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Typography color="text.secondary" gutterBottom>
                Critical
              </Typography>
              <Typography variant="h3" sx={{ color: 'error.main' }}>
                {riskSummary?.criticalCount || 0}
              </Typography>
              <Chip label="Requires immediate" size="small" color="error" sx={{ mt: 1 }} />
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Typography color="text.secondary" gutterBottom>
                High Risk
              </Typography>
              <Typography variant="h3" sx={{ color: 'warning.main' }}>
                {riskSummary?.highRiskCount || 0}
              </Typography>
              <Chip label="Priority fix" size="small" color="warning" sx={{ mt: 1 }} />
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Typography color="text.secondary" gutterBottom>
                Avg Risk Score
              </Typography>
              <Typography variant="h3">
                {riskSummary?.avgRiskScore?.toFixed(1) || '0.0'}
              </Typography>
              <Chip label="Out of 10" size="small" sx={{ mt: 1 }} />
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={8}>
          <Card>
            <CardContent>
              <Typography variant="h6" sx={{ mb: 2 }}>
                Vulnerability Trends
              </Typography>
              <Box sx={{ height: 300 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                    <XAxis dataKey="date" stroke="#888" fontSize={12} />
                    <YAxis stroke="#888" fontSize={12} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: 8 }}
                      labelStyle={{ color: '#fff' }}
                    />
                    <Line type="monotone" dataKey="new" stroke="#6366f1" strokeWidth={2} name="New" />
                    <Line type="monotone" dataKey="resolved" stroke="#22c55e" strokeWidth={2} name="Resolved" />
                    <Line type="monotone" dataKey="critical" stroke="#ef4444" strokeWidth={2} name="Critical" />
                  </LineChart>
                </ResponsiveContainer>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              <Typography variant="h6" sx={{ mb: 2 }}>
                Severity Distribution
              </Typography>
              <Box sx={{ height: 300 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={severityDistribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                    <XAxis dataKey="severity" stroke="#888" fontSize={12} />
                    <YAxis stroke="#888" fontSize={12} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: 8 }}
                    />
                    <Bar dataKey="count" fill="#6366f1" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12}>
          <Card>
            <CardContent>
              <Typography variant="h6" sx={{ mb: 2 }}>
                Recent Vulnerabilities
              </Typography>
              <Box sx={{ overflow: 'auto' }}>
                {vulns.slice(0, 5).map((vuln) => (
                  <Box
                    key={vuln.id}
                    sx={{
                      p: 2,
                      borderBottom: '1px solid rgba(255,255,255,0.1)',
                      '&:last-child': { borderBottom: 'none' },
                    }}
                  >
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Box>
                        <Typography variant="subtitle1">{vuln.title}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {vuln.cveId || vuln.externalId} - {vuln.source} -{' '}
                          {new Date(vuln.publishedAt).toLocaleDateString()}
                        </Typography>
                      </Box>
                      <Chip
                        label={`CVSS ${vuln.severityNormalized.toFixed(1)}`}
                        size="small"
                        color={getSeverityColor(
                          vuln.severityNormalized >= 9 ? 'critical' : vuln.severityNormalized >= 7 ? 'high' : vuln.severityNormalized >= 4 ? 'medium' : 'low'
                        ) as any}
                      />
                    </Box>
                  </Box>
                ))}
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
}
