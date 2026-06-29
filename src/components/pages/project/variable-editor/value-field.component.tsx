import { Alert, Input, Tabs, Textarea } from '@mantine/core';
import { useState } from 'react';

import { monoInput } from '@/theme';
import { parseDotenv } from '@/utils';

import { DotenvEditor } from '../dotenv-editor';

export type ValueFieldProps = {
  value: string;
  isFile: boolean;
  isHiddenExisting: boolean;
  onChange: (value: string) => void;
};

const RawValue = (props: ValueFieldProps & { label?: string }) => {
  const { value, isFile, isHiddenExisting, onChange, label } = props;
  return (
    <Textarea
      label={label}
      description={
        isHiddenExisting
          ? 'Hidden on GitLab. Type a new value to replace it, or leave empty to keep it.'
          : undefined
      }
      placeholder={isHiddenExisting ? '••••••••' : undefined}
      autosize
      minRows={isFile ? 8 : 2}
      maxRows={20}
      spellCheck={false}
      styles={monoInput}
      data-autofocus
      value={value}
      onChange={(e) => onChange(e.currentTarget.value)}
    />
  );
};

/** The value input; `.env`-shaped file variables also get a key/value Entries tab. */
export const ValueField = (props: ValueFieldProps) => {
  const { value, isFile, isHiddenExisting, onChange } = props;
  const canUseEntries = isFile && !isHiddenExisting;
  const [tab, setTab] = useState(() =>
    canUseEntries && parseDotenv(value)?.entries.length ? 'entries' : 'raw',
  );
  const [seed, setSeed] = useState(0);

  if (!canUseEntries) return <RawValue {...props} label="Value" />;

  const parsed = tab === 'entries' ? parseDotenv(value) : null;
  const switchTab = (next: string | null) => {
    if (next === 'entries') setSeed((s) => s + 1);
    setTab(next ?? 'raw');
  };

  return (
    <Input.Wrapper label="Value">
      <Tabs value={tab} onChange={switchTab} mt={4}>
        <Tabs.List>
          <Tabs.Tab value="entries">Entries</Tabs.Tab>
          <Tabs.Tab value="raw">Raw</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="entries" pt="sm">
          {parsed ? (
            <DotenvEditor key={seed} parsed={parsed} onChange={onChange} />
          ) : (
            <Alert color="yellow" variant="light">
              This value isn't in KEY=value form. Edit it in Raw.
            </Alert>
          )}
        </Tabs.Panel>
        <Tabs.Panel value="raw" pt="sm">
          <RawValue {...props} />
        </Tabs.Panel>
      </Tabs>
    </Input.Wrapper>
  );
};
