import { type FormEvent, useState } from 'react';

import { useAddConnection } from '@/api';
import { ErrorMessage } from '@/components/error-message';

import styles from './connection-form.module.scss';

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
    <form className={styles['connection-form']} onSubmit={submit}>
      <h2 className={styles['connection-form__title']}>
        Add a GitLab instance
      </h2>
      <label className={styles['connection-form__field']}>
        Name
        <input
          required
          value={form.name}
          onChange={(e) => update('name')(e.target.value)}
        />
      </label>
      <label className={styles['connection-form__field']}>
        URL
        <input
          required
          type="url"
          value={form.baseUrl}
          onChange={(e) => update('baseUrl')(e.target.value)}
        />
      </label>
      <label className={styles['connection-form__field']}>
        Personal access token (api scope)
        <input
          required
          type="password"
          autoComplete="off"
          value={form.token}
          onChange={(e) => update('token')(e.target.value)}
        />
      </label>
      <label className={styles['connection-form__field']}>
        CA certificate (PEM, optional)
        <textarea
          rows={3}
          value={form.caPem}
          onChange={(e) => update('caPem')(e.target.value)}
        />
      </label>
      {addConnection.isError && <ErrorMessage error={addConnection.error} />}
      <button type="submit" disabled={addConnection.isPending}>
        {addConnection.isPending ? 'Checking…' : 'Add'}
      </button>
    </form>
  );
};
