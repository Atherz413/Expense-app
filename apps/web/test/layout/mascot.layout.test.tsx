import '@/app/globals.css';
import { render, waitFor } from '@testing-library/react';
import { expect, test } from 'vitest';
import { Mascot } from '@/components/home/mascot';

test.each(['happy', 'worried', 'shocked', 'dazed', 'error'] as const)(
  'the %s picture loads and fills 92 px',
  async (mood) => {
    const { container } = render(<Mascot mood={mood} />);
    const picture = container.querySelector('img')!;
    await waitFor(() => expect(picture.naturalWidth).toBe(288));
    expect(picture.naturalHeight).toBe(288);
    const { width, height } = picture.getBoundingClientRect();
    expect([width, height]).toEqual([92, 92]);
  },
);
