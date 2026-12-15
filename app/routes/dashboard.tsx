import { useState, useEffect } from 'react';
import { Form, useLoaderData, useActionData, useSubmit } from 'react-router';
import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router';
import {
  AppShell,
  Group,
  Title,
  Text,
  ActionIcon,
  Menu,
  Container,
  Paper,
  Modal,
  PasswordInput,
  Button,
  Alert,
  Stack,
} from '@mantine/core';
import {
  IconUserCircle,
  IconKey,
  IconLogout,
  IconAlertCircle,
  IconCheck,
} from '@tabler/icons-react';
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

  const [passwordModalOpen, setPasswordModalOpen] = useState(false);

  useEffect(() => {
    if (actionData?.success) {
      setPasswordModalOpen(false);
    }
  }, [actionData]);

  const handleLogout = () => {
    submit({ intent: 'logout' }, { method: 'post' });
  };

  return (
    <AppShell header={{ height: 60 }} padding="md">
      {/* Top App Bar */}
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between">
          <Title order={4}>اسم التطبيق</Title>

          <Group gap="xs">
            <Text size="sm">{user.username}</Text>

            <Menu shadow="md" width={200} position="bottom-end">
              <Menu.Target>
                <ActionIcon variant="subtle" size="lg" aria-label="حساب المستخدم">
                  <IconUserCircle size={26} />
                </ActionIcon>
              </Menu.Target>

              <Menu.Dropdown>
                <Menu.Item
                  leftSection={<IconKey size={16} />}
                  onClick={() => setPasswordModalOpen(true)}
                >
                  تغيير كلمة المرور
                </Menu.Item>
                <Menu.Item
                  color="red"
                  leftSection={<IconLogout size={16} />}
                  onClick={handleLogout}
                >
                  تسجيل الخروج
                </Menu.Item>
              </Menu.Dropdown>
            </Menu>
          </Group>
        </Group>
      </AppShell.Header>

      {/* Main Content */}
      <AppShell.Main>
        <Container size="md" mt="md">
          {actionData?.success && (
            <Alert icon={<IconCheck size={16} />} color="green" mb="md">
              {actionData.success}
            </Alert>
          )}

          <Paper shadow="xs" p="xl" withBorder>
            <Title order={3} mb="sm">
              لوحة التحكم
            </Title>
            <Text>
              مرحباً بك، {user.username}! تم تسجيل دخولك بنجاح.
            </Text>
          </Paper>
        </Container>
      </AppShell.Main>

      {/* Change Password Modal */}
      <Modal
        opened={passwordModalOpen}
        onClose={() => setPasswordModalOpen(false)}
        title="تغيير كلمة المرور"
        centered
      >
        <Form method="post">
          <input type="hidden" name="intent" value="changePassword" />
          <Stack gap="md">
            {actionData?.error && (
              <Alert icon={<IconAlertCircle size={16} />} color="red">
                {actionData.error}
              </Alert>
            )}
            <PasswordInput
              name="currentPassword"
              label="كلمة المرور الحالية"
              required
            />
            <PasswordInput
              name="newPassword"
              label="كلمة المرور الجديدة"
              required
            />
            <Group justify="flex-end" mt="sm">
              <Button variant="default" onClick={() => setPasswordModalOpen(false)}>
                إلغاء
              </Button>
              <Button type="submit">حفظ</Button>
            </Group>
          </Stack>
        </Form>
      </Modal>
    </AppShell>
  );
}
