import { Alert, Button, Container, Paper, PasswordInput, Stack, TextInput, Title } from '@mantine/core';
import { IconAlertCircle } from '@tabler/icons-react';
import bcrypt from 'bcryptjs';
import { sql } from 'kysely';
import { useTranslation } from 'react-i18next';
import { Form, Link, redirect, useActionData, useNavigation } from 'react-router';
import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router';
import { db } from '~/db.server';
import { createUserSession, hasUserSession } from '~/session.server';

export async function loader({ request }: LoaderFunctionArgs) {
  if (await hasUserSession(request)) {
    return redirect('/dashboard');
  }
  return null;
}

function isUniqueConstraintViolation(error: unknown) {
  return error instanceof Error && 'code' in error && error.code === 'SQLITE_CONSTRAINT_UNIQUE';
}

export async function action({ request }: ActionFunctionArgs) {
  const formData = await request.formData();
  const email = String(formData.get('email') || '').trim().toLowerCase();
  const password = String(formData.get('password') || '');

  if (!email || !password) {
    return { error: 'signup.errors.required' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: 'signup.errors.invalidEmail' };
  }
  if (password.length < 8) {
    return { error: 'signup.errors.passwordLength' };
  }

  const schools = await db
    .selectFrom('schools')
    .select('id')
    .where(sql<boolean>`LOWER(admin_email) = ${email}`)
    .orderBy('id', 'asc')
    .limit(2)
    .execute();
  if (schools.length === 0) {
    return { error: 'signup.errors.emailNotAllowed' };
  }
  if (schools.length > 1) {
    return { error: 'signup.errors.ambiguousSchoolEmail' };
  }

  const existingUser = await db
    .selectFrom('users')
    .select('id')
    .where(sql<boolean>`LOWER(username) = ${email}`)
    .executeTakeFirst();
  if (existingUser) {
    return { error: 'signup.errors.duplicate' };
  }

  const passwordHash = await bcrypt.hash(password, 10);
  try {
    const user = await db
      .insertInto('users')
      .values({
        username: email,
        password_hash: passwordHash,
        role: 'manager',
        status: 'active',
        school_id: schools[0].id,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    return createUserSession(
      { id: user.id, role: 'manager', school_id: schools[0].id },
      '/dashboard',
    );
  } catch (error) {
    if (isUniqueConstraintViolation(error)) {
      return { error: 'signup.errors.duplicate' };
    }
    throw error;
  }
}

export default function SignupPage() {
  const { t } = useTranslation();
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === 'submitting';

  return (
    <Container size="xs">
      <Paper shadow="md" p="xl" radius="md" withBorder w="100%" mt="xl">
        <Title order={2} ta="center" mb="lg">
          {t('signup.title')}
        </Title>
        {actionData?.error && (
          <Alert icon={<IconAlertCircle size={16} />} color="red" mb="md">
            {t(actionData.error)}
          </Alert>
        )}
        <Form method="post">
          <Stack gap="md">
            <TextInput name="email" label={t('signup.email')} type="email" required autoFocus />
            <PasswordInput
              name="password"
              label={t('signup.password')}
              minLength={8}
              required
            />
            <Button type="submit" fullWidth mt="sm" loading={isSubmitting}>
              {t('signup.submit')}
            </Button>
            <Button component={Link} to="/login" variant="subtle" fullWidth>
              {t('signup.login')}
            </Button>
          </Stack>
        </Form>
      </Paper>
    </Container>
  );
}
