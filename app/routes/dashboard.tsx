import { useState, useEffect } from 'react';
import { Form, useLoaderData, useActionData, useSubmit } from 'react-router';
import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router';
import {
  AppBar,
  Toolbar,
  Typography,
  IconButton,
  Menu,
  MenuItem,
  Container,
  Paper,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Button,
  Alert,
  Box,
} from '@mui/material';
import AccountCircle from '@mui/icons-material/AccountCircle';
import bcrypt from 'bcryptjs';
import { db } from '../db.server';
import { requireUserId, logout } from '../session.server';

export async function loader({ request }: LoaderFunctionArgs) {
  const userId = await requireUserId(request);
  const user = await db
    .selectFrom('users')
    .select(['id', 'username'])
    .where('id', '=', userId)
    .executeTakeFirstOrThrow();

  return { user };
}

export async function action({ request }: ActionFunctionArgs) {
  const userId = await requireUserId(request);
  const formData = await request.formData();
  const intent = formData.get('intent');

  if (intent === 'logout') {
    return logout(request);
  }

  if (intent === 'changePassword') {
    const currentPassword = String(formData.get('currentPassword') || '');
    const newPassword = String(formData.get('newPassword') || '');

    if (newPassword.length < 6) {
      return { error: 'يجب أن تكون كلمة المرور الجديدة 6 أحرف على الأقل' };
    }

    const user = await db
      .selectFrom('users')
      .select(['password_hash'])
      .where('id', '=', userId)
      .executeTakeFirstOrThrow();

    const isValid = await bcrypt.compare(currentPassword, user.password_hash);
    if (!isValid) {
      return { error: 'كلمة المرور الحالية غير صحيحة' };
    }

    const newHash = await bcrypt.hash(newPassword, 10);
    await db
      .updateTable('users')
      .set({ password_hash: newHash })
      .where('id', '=', userId)
      .execute();

    return { success: 'تم تغيير كلمة المرور بنجاح' };
  }

  return null;
}

export default function DashboardPage() {
  const { user } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const submit = useSubmit();

  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false);

  // Close dialog automatically on successful password change
  useEffect(() => {
    if (actionData?.success) {
      setPasswordDialogOpen(false);
    }
  }, [actionData]);

  const handleMenuOpen = (event: React.MouseEvent<HTMLElement>) => {
    setAnchorEl(event.currentTarget);
  };

  const handleMenuClose = () => {
    setAnchorEl(null);
  };

  const handleOpenPasswordDialog = () => {
    handleMenuClose();
    setPasswordDialogOpen(true);
  };

  const handleLogout = () => {
    handleMenuClose();
    submit({ intent: 'logout' }, { method: 'post' });
  };

  return (
    <Box sx={{ flexGrow: 1 }}>
      {/* Top App Bar */}
      <AppBar position="static">
        <Toolbar>
          <Typography variant="h6" component="div" sx={{ flexGrow: 1 }}>
            اسم التطبيق
          </Typography>

          <Typography variant="body2" sx={{ mx: 1 }}>
            {user.username}
          </Typography>

          <IconButton
            size="large"
            color="inherit"
            onClick={handleMenuOpen}
            aria-label="حساب المستخدم"
          >
            <AccountCircle />
          </IconButton>

          <Menu
            anchorEl={anchorEl}
            open={Boolean(anchorEl)}
            onClose={handleMenuClose}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
            transformOrigin={{ vertical: 'top', horizontal: 'left' }}
          >
            <MenuItem onClick={handleOpenPasswordDialog}>تغيير كلمة المرور</MenuItem>
            <MenuItem onClick={handleLogout}>تسجيل الخروج</MenuItem>
          </Menu>
        </Toolbar>
      </AppBar>

      {/* Main Content */}
      <Container maxWidth="md" sx={{ mt: 4 }}>
        {actionData?.success && (
          <Alert severity="success" sx={{ mb: 2 }}>
            {actionData.success}
          </Alert>
        )}

        <Paper sx={{ p: 4 }}>
          <Typography variant="h5" gutterBottom>
            لوحة التحكم
          </Typography>
          <Typography variant="body1">
            مرحباً بكم، {user.username}!... تم تسجيل دخولك بنجاح.
          </Typography>
        </Paper>
      </Container>

      {/* Change Password Dialog */}
      <Dialog
        open={passwordDialogOpen}
        onClose={() => setPasswordDialogOpen(false)}
        fullWidth
        maxWidth="xs"
      >
        <Form method="post">
          <input type="hidden" name="intent" value="changePassword" />
          <DialogTitle>تغيير كلمة المرور</DialogTitle>
          <DialogContent>
            {actionData?.error && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {actionData.error}
              </Alert>
            )}
            <TextField
              name="currentPassword"
              label="كلمة المرور الحالية"
              type="password"
              fullWidth
              margin="normal"
              required
            />
            <TextField
              name="newPassword"
              label="كلمة المرور الجديدة"
              type="password"
              fullWidth
              margin="normal"
              required
            />
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setPasswordDialogOpen(false)}>إلغاء</Button>
            <Button type="submit" variant="contained">
              حفظ
            </Button>
          </DialogActions>
        </Form>
      </Dialog>
    </Box>
  );
}
