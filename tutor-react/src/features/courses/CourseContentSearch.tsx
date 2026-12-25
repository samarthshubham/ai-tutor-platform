import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { contentApi } from '../../api/content-api';
import { asApiError } from '../../api/errors';
import { queryKeys } from '../../api/query-keys';
import { EmptyState } from '../../ui/EmptyState';
import { ErrorBanner } from '../../ui/ErrorBanner';
import { Loading } from '../../ui/Loading';

const SEARCH_PARAM = 'search';
const scoreFormat = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 3,
});

export function CourseContentSearch({ courseId }: { courseId: string }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.get(SEARCH_PARAM) ?? '';
  const [draft, setDraft] = useState(query);
  const results = useQuery({
    queryKey: queryKeys.contentSearch(courseId, query),
    queryFn: () => contentApi.search({ courseId, query }),
    enabled: query !== '',
  });

  const search = () => {
    const next = draft.trim();
    if (!next || results.isFetching) {
      return;
    }
    if (next === query) {
      void results.refetch();
      return;
    }
    setSearchParams(
      (params) => {
        params.set(SEARCH_PARAM, next);
        return params;
      },
      { replace: true },
    );
  };

  return (
    <Box
      component="section"
      aria-labelledby="course-content-search-title"
      sx={{ my: 6 }}
    >
      <Typography variant="h2" id="course-content-search-title" sx={{ mb: 4 }}>
        Try a search
      </Typography>
      <Box
        component="form"
        onSubmit={(event) => {
          event.preventDefault();
          search();
        }}
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 3,
          alignItems: 'center',
          mb: 4,
        }}
      >
        <TextField
          label="Search published lessons"
          required
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          sx={{ flex: '1 1 240px' }}
        />
        <Button
          type="submit"
          variant="contained"
          disabled={!draft.trim() || results.isFetching}
        >
          Search
        </Button>
      </Box>
      {results.isFetching ? (
        <Loading label="Searching published lessons…" />
      ) : results.isError ? (
        <ErrorBanner
          error={asApiError(results.error)}
          onRetry={() => void results.refetch()}
        />
      ) : results.data?.length === 0 ? (
        <EmptyState
          title="No matching passages"
          message="Try a different search."
        />
      ) : (
        <Box sx={{ display: 'grid', gap: 3 }}>
          {results.data?.map((result) => (
            <Card key={result.chunkId}>
              <CardContent>
                <Typography variant="h2" component="h3" sx={{ mb: 2 }}>
                  {result.lessonTitle}
                </Typography>
                <Typography>
                  Score {scoreFormat.format(result.score)}
                </Typography>
                <Typography
                  sx={{
                    mt: 2,
                    whiteSpace: 'pre-wrap',
                    overflowWrap: 'anywhere',
                  }}
                >
                  {result.text}
                </Typography>
              </CardContent>
            </Card>
          ))}
        </Box>
      )}
    </Box>
  );
}
