import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Icon from '@mui/material/Icon';
import Typography from '@mui/material/Typography';
import { Link } from 'react-router';
import { PageHeader } from '../../ui/PageHeader';

export function ForbiddenPage() {
  return (
    <Card sx={{ maxWidth: 560, p: 6 }}>
      <Icon aria-hidden="true" color="error" sx={{ mb: 3 }}>
        lock_outline
      </Icon>
      <PageHeader title="You don't have access" />
      <Typography sx={{ mb: 4 }}>
        This page is for another role. If you think you should see it, ask your
        school admin.
      </Typography>
      <Button variant="contained" component={Link} to="/">
        Go to your home page
      </Button>
    </Card>
  );
}
