import { Form, redirect, useActionData, useNavigation } from 'react-router';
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
import { db } from '../db.server';
import { createUserSession, getUserSession } from '../session.server';

export async function loader({ request }: LoaderFunctionArgs) {
  const session = await getUserSession(request);
  if (session.has('userId')) {
    return redirect('/dashboard');
  }
  return null;
}

export async function action({ request }: ActionFunctionArgs) {
  const formData = await request.formData();
  const login = String(formData.get('username') || '').trim();
  const password = String(formData.get('password') || '');

  if (!login || !password) {
    return { error: 'يرجى إدخال اسم المستخدم وكلمة المرور' };
  }

  const user = await db
    .selectFrom('users')
    .select(['id', 'password_hash'])
    .where((eb) => eb.or([eb('username', '=', login), eb('email', '=', login.toLowerCase())]))
    .executeTakeFirst();

  if (!user || !user.password_hash || !(await bcrypt.compare(password, user.password_hash))) {
    return { error: 'اسم المستخدم أو كلمة المرور غير صحيحة' };
  }

  return createUserSession(user.id, '/dashboard');
}

export default function LoginPage() {
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === 'submitting';

  return (
    <Container size="xs">
      <Center mih="100vh">
        <Paper shadow="md" p="xl" radius="md" withBorder w="100%">
          <Title order={2} ta="center" mb="lg">
            تسجيل الدخول
          </Title>

          {actionData?.error && (
            <Alert icon={<IconAlertCircle size={16} />} color="red" mb="md">
              {actionData.error}
            </Alert>
          )}

          <Form method="post">
            <Stack gap="md">
              <TextInput
                name="username"
                label="اسم المستخدم"
                required
                autoFocus
              />
              <PasswordInput
                name="password"
                label="كلمة المرور"
                required
              />
              <Button type="submit" fullWidth mt="sm" loading={isSubmitting}>
                دخول
              </Button>
            </Stack>
          </Form>
        </Paper>
      </Center>
    </Container>
  );
}
