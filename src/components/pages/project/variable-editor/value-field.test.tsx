import { fireEvent, screen } from '@testing-library/react';
import { useState } from 'react';

import { render } from '@/test.utils';

import { ValueField } from './value-field.component';

let latest = '';
const record = (value: string) => {
  latest = value;
};

const Harness = (props: {
  initial: string;
  onValue: (value: string) => void;
}) => {
  const { initial, onValue } = props;
  const [value, setValue] = useState(initial);
  const change = (next: string) => {
    onValue(next);
    setValue(next);
  };
  return (
    <ValueField
      value={value}
      isFile
      isHiddenExisting={false}
      onChange={change}
    />
  );
};

describe('ValueField entries', () => {
  it('keeps untouched lines in place after a delete and an edit', () => {
    render(
      <Harness
        initial={"A=1\nB='x y'\n# about C\nC=3\nexport D=4"}
        onValue={record}
      />,
    );
    fireEvent.click(screen.getByLabelText('Remove A'));
    fireEvent.change(screen.getByLabelText('Value of D'), {
      target: { value: '5' },
    });
    expect(latest).toBe("B='x y'\n# about C\nC=3\nexport D=5");
  });

  it('stays in the entries view while a new entry is filled in', () => {
    latest = 'A=1';
    render(<Harness initial="A=1" onValue={record} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add entry' }));
    expect(
      screen.queryByText(/isn't in KEY=value form/),
    ).not.toBeInTheDocument();
    expect(latest).toBe('A=1');
    const keys = screen.getAllByLabelText('Entry key');
    fireEvent.change(keys[1], { target: { value: 'B' } });
    fireEvent.change(screen.getByLabelText('Value of B'), {
      target: { value: '2' },
    });
    expect(latest).toBe('A=1\nB=2');
  });
});
