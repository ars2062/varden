import {
  Button,
  Paper,
  PasswordInput,
  Stack,
  Textarea,
  TextInput,
  Title,
} from '@mantine/core';
import { type FormEvent, useState } from 'react';

import { useAddConnection } from '@/api';
import { ErrorMessage } from '@/components/error-message';
import { monoInput } from '@/theme';

const empty = { name: '', baseUrl: 'https://', token: '', caPem: '' };

export const ConnectionForm = () => {
  const [form, setForm] = useState(empty);
  const addConnection = useAddConnection();

  const update = (field: keyof typeof empty) => (value: string) =>
    setForm((current) => ({ ...current, [field]: value }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    addConnection.mutate(form, { onSuccess: () => setForm(empty) });
  };

  return (
    <Paper withBorder p="lg" maw={480} component="form" onSubmit={submit}>
      <Stack>
        <Title order={4}>Add a GitLab instance</Title>
        <TextInput
          label="Name"
          placeholder="Work GitLab"
          required
          value={form.name}
          onChange={(e) => update('name')(e.currentTarget.value)}
        />
        <TextInput
          label="URL"
          required
          type="url"
          value={form.baseUrl}
          onChange={(e) => update('baseUrl')(e.currentTarget.value)}
        />
        <PasswordInput
          label="Personal access token"
          description="Needs the api scope and Maintainer role on the projects you manage. Stored in the system keychain."
          required
          autoComplete="off"
          value={form.token}
          onChange={(e) => update('token')(e.currentTarget.value)}
        />
        <Textarea
          label="CA certificate"
          description="Only for instances with a private certificate authority (PEM)."
          autosize
          minRows={2}
          maxRows={6}
          styles={monoInput}
          value={form.caPem}
          onChange={(e) => update('caPem')(e.currentTarget.value)}
        />
        {addConnection.isError && <ErrorMessage error={addConnection.error} />}
        <Button type="submit" loading={addConnection.isPending}>
          Check and add
        </Button>
      </Stack>
    </Paper>
  );
};
