import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Chip,
  Grid,
  CircularProgress,
  Button,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { fetchRepositoryByName } from '../store/slices/repositoriesSlice';
import { RootState, AppDispatch } from '../store';

export default function RepositoryDetail() {
  const { name } = useParams<{ name: string }>();
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const { selectedItem: repo, vulnCount, loading } = useSelector((state: RootState) => state.repositories);

  useEffect(() => {
    if (name) {
      dispatch(fetchRepositoryByName(name));
    }
  }, [dispatch, name]);

  if (loading || !repo) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 400 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <Button startIcon={<ArrowBackIcon />} onClick={() => navigate('/repositories')} sx={{ mb: 2 }}>
        Back to Repositories
      </Button>

      <Typography variant="h4" sx={{ mb: 3, fontWeight: 'bold' }}>
        Repository Details
      </Typography>

      <Grid container spacing={3}>
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h5" sx={{ mb: 2 }}>
                {repo.name}
              </Typography>
              <Box sx={{ display: 'flex', gap: 1, mb: 2 }}>
                <Chip label={repo.platform} size="small" />
                {repo.language && <Chip label={repo.language} size="small" variant="outlined" />}
              </Box>
              <Typography variant="body2" color="text.secondary">
                Added on {new Date(repo.createdAt).toLocaleDateString()}
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" sx={{ mb: 2 }}>
                Vulnerability Summary
              </Typography>
              <Grid container spacing={2}>
                {[
                  { label: 'Critical', count: vulnCount.critical, color: 'error' },
                  { label: 'High', count: vulnCount.high, color: 'warning' },
                  { label: 'Medium', count: vulnCount.medium, color: 'info' },
                  { label: 'Low', count: vulnCount.low, color: 'success' },
                  { label: 'Resolved', count: vulnCount.resolved, color: 'default' },
                  { label: 'Total', count: vulnCount.total, color: 'primary' },
                ].map((item) => (
                  <Grid item xs={4} key={item.label}>
                    <Box sx={{ textAlign: 'center', p: 2, backgroundColor: 'background.default', borderRadius: 2 }}>
                      <Typography variant="h4" sx={{ color: `${item.color}.main` }}>
                        {item.count}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {item.label}
                      </Typography>
                    </Box>
                  </Grid>
                ))}
              </Grid>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
}
