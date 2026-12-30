import { Form, Link, redirect, useActionData, useNavigation } from 'react-router';
import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router';
import {
  Container,
  Paper,
  Title,
  TextInput,
  PasswordInput,
  Button,
  Alert,
  Stack,
  Center,
} from '@mantine/core';
import { IconAlertCircle } from '@tabler/icons-react';
import bcrypt from 'bcryptjs';
import { useTranslation } from 'react-i18next';
import { db } from '../db.server';
import { createUserSession, hasUserSession } from '../session.server';

export async function loader({ request }: LoaderFunctionArgs) {
  if (await hasUserSession(request)) {
    return redirect('/dashboard');
  }
  return null;
}

export async function action({ request }: ActionFunctionArgs) {
  const formData = await request.formData();
  const login = String(formData.get('username') || '').trim();
  const password = String(formData.get('password') || '');

  if (!login || !password) {
    return { error: 'login.error.required' };
  }

  const user = await db
    .selectFrom('users')
    .select(['id', 'password_hash', 'role', 'school_id'])
    .where('username', '=', login)
    .executeTakeFirst();

  if (!user || !user.password_hash || !(await bcrypt.compare(password, user.password_hash))) {
    return { error: 'login.error.invalid' };
  }

  return createUserSession(user, '/dashboard');
}

export default function LoginPage() {
  const { t } = useTranslation();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === 'submitting';

  return (
    <Container size="xs">
      <Center mih="100vh">
        <Paper shadow="md" p="xl" radius="md" withBorder w="100%">
          <Title order={2} ta="center" mb="lg">
            {t('login.title')}
          </Title>

          {actionData?.error && (
            <Alert icon={<IconAlertCircle size={16} />} color="red" mb="md">
              {t(actionData.error)}
            </Alert>
          )}

          <Form method="post">
            <Stack gap="md">
              <TextInput
                name="username"
                label={t('login.username')}
                required
                autoFocus
              />
              <PasswordInput
                name="password"
                label={t('login.password')}
                required
              />
              <Button type="submit" fullWidth mt="sm" loading={isSubmitting}>
                {t('login.submit')}
              </Button>
              <Button component={Link} to="/signup" variant="subtle" fullWidth>
                {t('signup.link')}
              </Button>
            </Stack>
          </Form>
        </Paper>
      </Center>
    </Container>
  );
}
